"use client";

import { useState, useEffect } from 'react';
import {
  doc,
  setDoc,
  updateDoc,
  deleteDoc,
  collection,
  query,
  where,
  getDocs,
  writeBatch,
  runTransaction,
  increment,
  Timestamp,
  type Firestore,
} from 'firebase/firestore';
import { encryptText } from '@/lib/crypto';
import type { Task, UserPresetTask, ProfileType } from '@/types';
import type { CustomRoutineProfile } from '@/types/routineTuner';

const OUTBOX_KEY_PREFIX = 'slake_offline_outbox_v1_';
const COIN_DELTA_KEY_PREFIX = 'slake_offline_coin_delta_v1_';
export const SYNC_STATUS_EVENT = 'slake-sync-status-changed';

export type OfflineMutation =
  | { id: string; type: 'PROFILE_PATCH'; createdAtMillis: number; data: Record<string, any> }
  | { id: string; type: 'TASK_UPDATE'; createdAtMillis: number; taskId: string; updates: Partial<Task> }
  | { id: string; type: 'TASK_TOGGLE'; createdAtMillis: number; taskId: string; completed: boolean }
  | { id: string; type: 'TASK_CLEAR'; createdAtMillis: number }
  | {
      id: string;
      type: 'PRESET_UPDATE';
      createdAtMillis: number;
      taskId: string;
      taskData: Partial<Omit<UserPresetTask, 'id' | 'order'>> & { category: string };
    }
  | { id: string; type: 'PRESET_DELETE'; createdAtMillis: number; taskId: string }
  | {
      id: string;
      type: 'PRESET_REPLACE';
      createdAtMillis: number;
      profession: ProfileType;
      tasks: (Omit<UserPresetTask, 'id' | 'order'> & { category: string })[];
    }
  | { id: string; type: 'EVENT_DELETE'; createdAtMillis: number; eventId: string }
  | { id: string; type: 'CUSTOM_ROUTINE_SAVE'; createdAtMillis: number; profile: CustomRoutineProfile }
  | { id: string; type: 'CUSTOM_ROUTINE_RENAME'; createdAtMillis: number; profileId: string; newName: string; updatedAt: string }
  | { id: string; type: 'CUSTOM_ROUTINE_DELETE'; createdAtMillis: number; profileId: string }
  | { id: string; type: 'ACTIVE_ROUTINE_SET'; createdAtMillis: number; profileId: string | null };

export interface OfflineSyncStatus {
  isOnline: boolean;
  isSyncing: boolean;
  pendingCount: number;
  pendingCoins: number;
  lastSyncedAt: number | null;
}

const activeFlushes = new Map<string, Promise<void>>();
let syncState: { isSyncing: boolean; lastSyncedAt: number | null } = {
  isSyncing: false,
  lastSyncedAt: null,
};

function makeMutationId(): string {
  return `mut_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
}

export function getOutboxMutations(uid: string): OfflineMutation[] {
  if (typeof window === 'undefined' || !uid) return [];
  try {
    const raw = localStorage.getItem(`${OUTBOX_KEY_PREFIX}${uid}`);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function saveOutboxMutations(uid: string, mutations: OfflineMutation[]) {
  if (typeof window === 'undefined' || !uid) return;
  try {
    if (mutations.length === 0) {
      localStorage.removeItem(`${OUTBOX_KEY_PREFIX}${uid}`);
    } else {
      localStorage.setItem(`${OUTBOX_KEY_PREFIX}${uid}`, JSON.stringify(mutations));
    }
  } catch (e) {
    console.warn('[offlineSyncQueue] Failed to persist outbox:', e);
  }
  emitSyncStatus(uid);
}

export function getPendingCoinDelta(uid: string): number {
  if (typeof window === 'undefined' || !uid) return 0;
  try {
    const val = Number(localStorage.getItem(`${COIN_DELTA_KEY_PREFIX}${uid}`) || 0);
    return Number.isFinite(val) && val > 0 ? val : 0;
  } catch {
    return 0;
  }
}

export function addPendingCoinDelta(uid: string, amount: number): number {
  if (typeof window === 'undefined' || !uid || amount <= 0) return 0;
  const next = getPendingCoinDelta(uid) + amount;
  try {
    localStorage.setItem(`${COIN_DELTA_KEY_PREFIX}${uid}`, String(next));
  } catch {}
  emitSyncStatus(uid);
  return next;
}

export function setPendingCoinDelta(uid: string, amount: number) {
  if (typeof window === 'undefined' || !uid) return;
  try {
    if (amount <= 0) {
      localStorage.removeItem(`${COIN_DELTA_KEY_PREFIX}${uid}`);
    } else {
      localStorage.setItem(`${COIN_DELTA_KEY_PREFIX}${uid}`, String(amount));
    }
  } catch {}
  emitSyncStatus(uid);
}

export function getPendingSyncCount(uid: string): number {
  if (!uid) return 0;
  const outboxLen = getOutboxMutations(uid).length;
  const coinPending = getPendingCoinDelta(uid) > 0 ? 1 : 0;
  return outboxLen + coinPending;
}

export function emitSyncStatus(uid?: string) {
  if (typeof window === 'undefined') return;
  const pendingCount = uid ? getPendingSyncCount(uid) : 0;
  const pendingCoins = uid ? getPendingCoinDelta(uid) : 0;
  window.dispatchEvent(
    new CustomEvent<OfflineSyncStatus>(SYNC_STATUS_EVENT, {
      detail: {
        isOnline: typeof navigator !== 'undefined' ? navigator.onLine : true,
        isSyncing: syncState.isSyncing,
        pendingCount,
        pendingCoins,
        lastSyncedAt: syncState.lastSyncedAt,
      },
    })
  );
}

type MutationInput =
  | { type: 'PROFILE_PATCH'; data: Record<string, any> }
  | { type: 'TASK_UPDATE'; taskId: string; updates: Partial<Task> }
  | { type: 'TASK_TOGGLE'; taskId: string; completed: boolean }
  | { type: 'TASK_CLEAR' }
  | {
      type: 'PRESET_UPDATE';
      taskId: string;
      taskData: Partial<Omit<UserPresetTask, 'id' | 'order'>> & { category: string };
    }
  | { type: 'PRESET_DELETE'; taskId: string }
  | {
      type: 'PRESET_REPLACE';
      profession: ProfileType;
      tasks: (Omit<UserPresetTask, 'id' | 'order'> & { category: string })[];
    }
  | { type: 'EVENT_DELETE'; eventId: string }
  | { type: 'CUSTOM_ROUTINE_SAVE'; profile: CustomRoutineProfile }
  | { type: 'CUSTOM_ROUTINE_RENAME'; profileId: string; newName: string; updatedAt: string }
  | { type: 'CUSTOM_ROUTINE_DELETE'; profileId: string }
  | { type: 'ACTIVE_ROUTINE_SET'; profileId: string | null };

export function enqueueOfflineMutation(uid: string, input: MutationInput): void {
  if (!uid || typeof window === 'undefined') return;
  const current = getOutboxMutations(uid);
  const createdAtMillis = Date.now();
  const entry: OfflineMutation = { ...(input as any), id: makeMutationId(), createdAtMillis };

  // Coalesce idempotent mutations for the same entity
  let next = [...current];
  if (entry.type === 'PROFILE_PATCH') {
    const idx = next.findIndex((m) => m.type === 'PROFILE_PATCH');
    if (idx !== -1 && next[idx].type === 'PROFILE_PATCH') {
      next[idx] = {
        ...entry,
        data: { ...next[idx].data, ...entry.data },
      };
    } else {
      next.push(entry);
    }
  } else if (entry.type === 'ACTIVE_ROUTINE_SET') {
    next = next.filter((m) => m.type !== 'ACTIVE_ROUTINE_SET');
    next.push(entry);
  } else if (entry.type === 'TASK_CLEAR') {
    next = next.filter(
      (m) => m.type !== 'TASK_UPDATE' && m.type !== 'TASK_TOGGLE' && m.type !== 'TASK_CLEAR'
    );
    next.push(entry);
  } else if (entry.type === 'CUSTOM_ROUTINE_SAVE') {
    next = next.filter(
      (m) => !(m.type === 'CUSTOM_ROUTINE_SAVE' && m.profile.id === entry.profile.id)
    );
    next.push(entry);
  } else if (entry.type === 'CUSTOM_ROUTINE_DELETE') {
    next = next.filter(
      (m) =>
        !(
          (m.type === 'CUSTOM_ROUTINE_SAVE' && m.profile.id === entry.profileId) ||
          (m.type === 'CUSTOM_ROUTINE_RENAME' && m.profileId === entry.profileId) ||
          (m.type === 'CUSTOM_ROUTINE_DELETE' && m.profileId === entry.profileId)
        )
    );
    next.push(entry);
  } else {
    next.push(entry);
  }

  saveOutboxMutations(uid, next);
}

/**
 * Applies any queued PROFILE_PATCH mutations onto a server snapshot so stale cloud reads
 * never overwrite pending local profile edits.
 */
export function mergePendingProfilePatches<T extends Record<string, any>>(uid: string, base: T): T {
  const mutations = getOutboxMutations(uid);
  let merged = { ...base };
  for (const m of mutations) {
    if (m.type === 'PROFILE_PATCH') {
      merged = { ...merged, ...m.data };
    } else if (m.type === 'ACTIVE_ROUTINE_SET') {
      merged = { ...merged, activeRoutineProfileId: m.profileId || 'default' };
    }
  }
  const coinDelta = getPendingCoinDelta(uid);
  if (coinDelta > 0) {
    const cur = Math.max(
      Number(merged.slakeCoins) || 0,
      Number(merged.slakeCredits) || 0,
      Number(merged.slakeBalance) || 0,
      Number(merged.coins) || 0
    );
    const nextCoins = cur + coinDelta;
    merged = {
      ...merged,
      slakeCoins: nextCoins,
      slakeCredits: nextCoins,
      slakeBalance: nextCoins,
      coins: nextCoins,
    };
  }
  return merged;
}

async function replaySingleMutation(uid: string, db: Firestore, m: OfflineMutation): Promise<void> {
  switch (m.type) {
    case 'PROFILE_PATCH': {
      await setDoc(doc(db, 'users', uid), m.data, { merge: true });
      return;
    }
    case 'TASK_CLEAR': {
      const batch = writeBatch(db);
      const q = query(collection(db, 'users', uid, 'tasks'));
      const snap = await getDocs(q);
      snap.forEach((d) => batch.delete(d.ref));
      await batch.commit();
      return;
    }
    case 'TASK_UPDATE': {
      if (m.taskId.startsWith('local_')) return;
      const payload: Record<string, any> = { ...m.updates, updatedAt: Timestamp.now() };
      if (m.updates.name) {
        payload.name = await encryptText(m.updates.name, uid);
      }
      if (m.updates.completed) {
        payload.completedAt = Timestamp.now();
      }
      await updateDoc(doc(db, 'users', uid, 'tasks', m.taskId), payload);
      return;
    }
    case 'TASK_TOGGLE': {
      if (m.taskId.startsWith('local_')) return;
      await updateDoc(doc(db, 'users', uid, 'tasks', m.taskId), {
        completed: m.completed,
        completedAt: m.completed ? Timestamp.now() : null,
      });
      return;
    }
    case 'PRESET_UPDATE': {
      if (m.taskId.startsWith('local_') || m.taskId.startsWith('movers-')) return;
      const payload: Record<string, any> = { ...m.taskData };
      if (payload.name) {
        payload.name = await encryptText(payload.name, uid);
      }
      await updateDoc(doc(db, 'users', uid, 'userPresetTasks', m.taskId), payload);
      return;
    }
    case 'PRESET_DELETE': {
      if (m.taskId.startsWith('local_') || m.taskId.startsWith('movers-')) return;
      await deleteDoc(doc(db, 'users', uid, 'userPresetTasks', m.taskId));
      return;
    }
    case 'PRESET_REPLACE': {
      const tasksColRef = collection(db, 'users', uid, 'userPresetTasks');
      await runTransaction(db, async (transaction) => {
        const currentQuery = query(tasksColRef, where('profession', '==', m.profession));
        const currentSnap = await getDocs(currentQuery);
        currentSnap.forEach((d) => transaction.delete(d.ref));

        let order = 0;
        for (const t of m.tasks) {
          const { category, ...rest } = t;
          const newRef = doc(tasksColRef);
          transaction.set(newRef, {
            ...rest,
            category,
            profession: m.profession,
            order: order++,
          });
        }
      });
      return;
    }
    case 'EVENT_DELETE': {
      if (m.eventId.startsWith('local_')) return;
      await deleteDoc(doc(db, 'users', uid, 'events', m.eventId));
      return;
    }
    case 'CUSTOM_ROUTINE_SAVE': {
      await setDoc(doc(db, 'users', uid, 'customRoutines', m.profile.id), m.profile, { merge: true });
      await setDoc(
        doc(db, 'users', uid),
        {
          activeRoutineProfileId: m.profile.id,
          ...(m.profile.routineVector && m.profile.routineVector.length > 0
            ? { lifestyleVector: m.profile.routineVector }
            : {}),
        },
        { merge: true }
      );
      return;
    }
    case 'CUSTOM_ROUTINE_RENAME': {
      await updateDoc(doc(db, 'users', uid, 'customRoutines', m.profileId), {
        name: m.newName,
        updatedAt: m.updatedAt,
      });
      return;
    }
    case 'CUSTOM_ROUTINE_DELETE': {
      await deleteDoc(doc(db, 'users', uid, 'customRoutines', m.profileId));
      return;
    }
    case 'ACTIVE_ROUTINE_SET': {
      await setDoc(
        doc(db, 'users', uid),
        { activeRoutineProfileId: m.profileId || 'default' },
        { merge: true }
      );
      return;
    }
  }
}

/**
 * Flushes all pending coin increments and queued Firestore mutations in chronological order.
 * Deduplicated per uid so concurrent reconnect listeners never double-apply coin deltas.
 */
export async function flushOfflineOutbox(uid: string, db: Firestore): Promise<void> {
  if (!uid || typeof window === 'undefined' || !navigator.onLine) return;
  if (sessionStorage.getItem('SIGNOUT_IN_PROGRESS')) return;

  const existing = activeFlushes.get(uid);
  if (existing) return existing;

  const run = (async () => {
    const coinDelta = getPendingCoinDelta(uid);
    const mutations = getOutboxMutations(uid);
    if (coinDelta === 0 && mutations.length === 0) return;

    syncState.isSyncing = true;
    emitSyncStatus(uid);

    try {
      // 1. Flush pending coin increments atomically
      if (coinDelta > 0) {
        await setDoc(
          doc(db, 'users', uid),
          {
            slakeCoins: increment(coinDelta),
            slakeCredits: increment(coinDelta),
            slakeBalance: increment(coinDelta),
            coins: increment(coinDelta),
          },
          { merge: true }
        );
        setPendingCoinDelta(uid, 0);
      }

      // 2. Replay queued mutations in order, preserving any failed tail for retry
      const remaining: OfflineMutation[] = [...mutations];
      while (remaining.length > 0) {
        if (!navigator.onLine) break;
        const nextMut = remaining[0];
        try {
          await replaySingleMutation(uid, db, nextMut);
          remaining.shift();
          saveOutboxMutations(uid, remaining);
        } catch (err) {
          console.warn('[offlineSyncQueue] Mutation replay paused for retry:', nextMut.type, err);
          break;
        }
      }

      if (getPendingSyncCount(uid) === 0) {
        syncState.lastSyncedAt = Date.now();
      }
    } finally {
      syncState.isSyncing = false;
      emitSyncStatus(uid);
    }
  })();

  activeFlushes.set(uid, run);
  try {
    await run;
  } finally {
    activeFlushes.delete(uid);
  }
}

export function useOfflineSyncStatus(uid?: string): OfflineSyncStatus {
  const [status, setStatus] = useState<OfflineSyncStatus>(() => ({
    isOnline: typeof navigator !== 'undefined' ? navigator.onLine : true,
    isSyncing: syncState.isSyncing,
    pendingCount: uid ? getPendingSyncCount(uid) : 0,
    pendingCoins: uid ? getPendingCoinDelta(uid) : 0,
    lastSyncedAt: syncState.lastSyncedAt,
  }));

  useEffect(() => {
    const update = () => {
      setStatus({
        isOnline: typeof navigator !== 'undefined' ? navigator.onLine : true,
        isSyncing: syncState.isSyncing,
        pendingCount: uid ? getPendingSyncCount(uid) : 0,
        pendingCoins: uid ? getPendingCoinDelta(uid) : 0,
        lastSyncedAt: syncState.lastSyncedAt,
      });
    };

    update();
    const onStatusEvent = (e: Event) => {
      const detail = (e as CustomEvent<OfflineSyncStatus>).detail;
      if (detail) setStatus(detail);
      else update();
    };

    window.addEventListener(SYNC_STATUS_EVENT, onStatusEvent);
    window.addEventListener('online', update);
    window.addEventListener('offline', update);
    return () => {
      window.removeEventListener(SYNC_STATUS_EVENT, onStatusEvent);
      window.removeEventListener('online', update);
      window.removeEventListener('offline', update);
    };
  }, [uid]);

  return status;
}
