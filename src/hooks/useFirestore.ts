"use client";

import { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import {
  collection,
  addDoc,
  query,
  where,
  orderBy,
  onSnapshot,
  Timestamp,
  writeBatch,
  doc,
  deleteDoc,
  updateDoc,
  getDocs,
  runTransaction,
} from 'firebase/firestore';
import { getDay } from 'date-fns';
import { db } from '@/lib/firebase';
import { encryptText, decryptText } from '@/lib/crypto';
import { useAuth } from './useAuth';
import { useProfile } from './useProfile';
import type { Task, UserPresetTask, Preset, ProfileType, UserEvent } from '@/types';
import {
  defaultRoutines,
  ROUTINE_TEMPLATE_VERSION,
  profileToRoutineMap,
  categoryConfig,
  commonEveningWindDown,
  commonBedtimeRoutine,
  computeCategoryTimeRanges,
  computeActiveCategory,
  getAvailableCategories as getCats,
  getAvailableIcons as getIcons,
} from '@/lib/routines';
import { getLocalDateString } from '@/lib/dailyCoins';
import { enqueueOfflineMutation, flushOfflineOutbox } from '@/lib/offlineSyncQueue';
import { computeTaskStats } from '@/lib/userMetrics';

export const getAvailableCategories = getCats;
export const getAvailableIcons = getIcons;

const isClientOffline = (isOffline: boolean) =>
  isOffline || (typeof navigator !== 'undefined' && !navigator.onLine);

function readLocalCache<T>(key: string): T | null {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : null;
  } catch {
    return null;
  }
}

function writeLocalCache(key: string, value: unknown) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {}
}

function sortPresetByOrder(preset: Preset): Preset {
  const sorted: Preset = {};
  Object.keys(preset)
    .sort((a, b) => (categoryConfig[a]?.order || 99) - (categoryConfig[b]?.order || 99))
    .forEach((key) => {
      sorted[key] = preset[key];
    });
  return sorted;
}

function ensureDefaultEveningBlocks(preset: Preset, profession: ProfileType): Preset {
  if (!preset['Evening Wind-down'] || preset['Evening Wind-down'].tasks.length === 0) {
    preset['Evening Wind-down'] = {
      color: categoryConfig['Evening Wind-down']?.color || 'bg-indigo-800 text-white',
      tasks: [
        ...commonEveningWindDown.map((t, idx) => ({
          ...t,
          id: `local_def_ewd_${idx}`,
          order: 900 + idx,
          profession,
        })),
        {
          name: 'Drink a glass of water',
          duration: 1,
          icon: 'Droplets',
          category: 'Evening Wind-down',
          id: 'local_def_ewd_water',
          order: 905,
          profession,
        },
      ] as UserPresetTask[],
    };
  }
  if (!preset['Bedtime Routine'] || preset['Bedtime Routine'].tasks.length === 0) {
    preset['Bedtime Routine'] = {
      color: categoryConfig['Bedtime Routine']?.color || 'bg-slate-800 text-white',
      tasks: commonBedtimeRoutine.map((t, idx) => ({
        ...t,
        id: `local_def_btr_${idx}`,
        order: 950 + idx,
        profession,
      })) as UserPresetTask[],
    };
  }
  return sortPresetByOrder(preset);
}

function flattenPresetTasks(preset: Preset): (Omit<UserPresetTask, 'id' | 'order'> & { category: string })[] {
  const flat: (Omit<UserPresetTask, 'id' | 'order'> & { category: string })[] = [];
  for (const cat in preset) {
    for (const t of preset[cat].tasks) {
      flat.push({ name: t.name, duration: t.duration, icon: t.icon, category: cat });
    }
  }
  return flat;
}

function normalizeLegacyPresetTask(
  task: UserPresetTask,
  onPersist?: (patch: Partial<UserPresetTask>) => void
) {
  if (task.name.startsWith('Drink a glass of water') && (task.duration !== 1 || task.name !== 'Drink a glass of water')) {
    task.duration = 1;
    task.name = 'Drink a glass of water';
    onPersist?.({ duration: 1, name: 'Drink a glass of water' });
  }
  if (task.name === 'Eye strain exercise' && task.duration !== 2) {
    task.duration = 2;
    onPersist?.({ duration: 2 });
  }
  const n = task.name.toLowerCase();
  if ((n.includes('breath') || n.includes('oxygen')) && task.duration !== 3) {
    task.duration = 3;
    onPersist?.({ duration: 3 });
  }
}

function groupDefaultTasksIntoPreset(effectiveProfile: ProfileType): Preset {
  const routineKey = profileToRoutineMap[effectiveProfile];
  const defaultTasks = routineKey ? defaultRoutines.routines[routineKey] || [] : [];
  const preset = defaultTasks.reduce((acc: Preset, task) => {
    const category = task.category || 'Default';
    if (!acc[category]) {
      acc[category] = { color: categoryConfig[category]?.color || categoryConfig['Default'].color, tasks: [] };
    }
    acc[category].tasks.push({
      ...task,
      id: `local_def_${Math.random().toString(36).substr(2, 9)}`,
    } as UserPresetTask);
    return acc;
  }, {});
  return sortPresetByOrder(preset);
}

function toIsoString(value: any): string {
  if (value && typeof value.toDate === 'function') return value.toDate().toISOString();
  if (typeof value === 'string') return value;
  if (value instanceof Date) return value.toISOString();
  return new Date().toISOString();
}

export function useTasks() {
  const { user, isOffline, isSyncEnabled } = useAuth();
  const { profileData, updateUserProfileData, incrementUserCoins } = useProfile();
  const [tasks, setTasks] = useState<Task[]>([]);
  const [loading, setLoading] = useState(true);
  const TASKS_CACHE_KEY = 'user_tasks';

  const profileDataRef = useRef(profileData);
  useEffect(() => {
    profileDataRef.current = profileData;
  }, [profileData]);

  useEffect(() => {
    if (!user || sessionStorage.getItem('SIGNOUT_IN_PROGRESS')) {
      setLoading(false);
      return;
    }

    const cacheKey = `${TASKS_CACHE_KEY}_${user.uid}`;
    const cachedTasks = readLocalCache<Task[]>(cacheKey);
    if (cachedTasks) {
      setTasks(cachedTasks);
      setLoading(false);
    }

    if (isOffline || !isSyncEnabled) {
      setLoading(false);
      return;
    }

    setLoading(true);
    const q = query(collection(db, 'users', user.uid, 'tasks'), orderBy('createdAt', 'desc'));
    const unsubscribe = onSnapshot(
      q,
      async (querySnapshot) => {
        try {
          const userTasks = await Promise.all(
            querySnapshot.docs.map(async (docSnapshot) => {
              const data = docSnapshot.data();
              const decryptedName = await decryptText(data.name, user.uid);
              return {
                id: docSnapshot.id,
                ...data,
                name: decryptedName,
                createdAt: toIsoString(data.createdAt),
              } as Task;
            })
          );
          setTasks(userTasks);

          const stats = computeTaskStats(userTasks);
          const profile = profileDataRef.current;
          const pStreak = profile?.streak;
          if (
            profile &&
            (pStreak?.currentStreak !== stats.currentStreak ||
              pStreak?.highestStreak !== stats.highestStreak ||
              (profile as any)?.totalTasks !== stats.totalTasks ||
              (profile as any)?.totalWaterGlasses !== stats.totalWaterGlasses ||
              (profile as any)?.appAge !== stats.appAge)
          ) {
            updateUserProfileData({
              streak: {
                ...(pStreak || {}),
                currentStreak: stats.currentStreak,
                highestStreak: stats.highestStreak,
                lastActiveDate: stats.today,
                dailyHistory: pStreak?.dailyHistory || [],
              },
              totalTasks: stats.totalTasks,
              totalWaterGlasses: stats.totalWaterGlasses,
              appAge: stats.appAge,
            } as any);
          }

          try {
            const localTodayStr = getLocalDateString();
            const dbDailyCoins = userTasks
              .filter((t) => t.completed && t.earnedCoins && t.createdAt)
              .reduce((sum, t) => {
                try {
                  return getLocalDateString(new Date(t.createdAt)) === localTodayStr ? sum + (t.earnedCoins || 0) : sum;
                } catch {
                  return sum;
                }
              }, 0);
            const storedCoins = parseInt(localStorage.getItem('slake_daily_coins_amount') || '0', 10) || 0;
            if (localStorage.getItem('slake_daily_coins_date') !== localTodayStr || dbDailyCoins > storedCoins) {
              localStorage.setItem('slake_daily_coins_amount', String(dbDailyCoins));
              localStorage.setItem('slake_daily_coins_date', localTodayStr);
              window.dispatchEvent(new Event('slake-daily-coins-updated'));
            }
          } catch (e) {
            console.warn('Failed to sync daily coins in snapshot', e);
          }

          writeLocalCache(cacheKey, userTasks);
        } catch (err) {
          console.error('Critical error in onSnapshot processing:', err);
        }
        setLoading(false);
      },
      (error) => {
        console.error('Error fetching tasks: ', error);
        setLoading(false);
      }
    );

    return () => unsubscribe();
  }, [user, isOffline, isSyncEnabled, updateUserProfileData]);

  const addTask = useCallback(
    async (task: Omit<Task, 'id' | 'createdAt' | 'userId'>): Promise<string | undefined> => {
      if (!user) return undefined;
      const earned = task.isVerifiedForCoins !== false ? Number(task.earnedCoins) || 0 : 0;
      if (task.completed && earned > 0) await incrementUserCoins(earned);

      const cacheKey = `${TASKS_CACHE_KEY}_${user.uid}`;
      const saveLocalTask = () => {
        const localId = `local_${Date.now()}_${Math.random().toString(36).substr(2, 5)}`;
        setTasks((prev) => {
          const updated = [{ ...task, createdAt: new Date().toISOString(), id: localId, userId: user.uid }, ...prev];
          writeLocalCache(cacheKey, updated);
          return updated;
        });
        return localId;
      };

      if (isClientOffline(isOffline) || !isSyncEnabled) return saveLocalTask();

      try {
        const encryptedName = await encryptText(task.name, user.uid);
        const docRef = await addDoc(collection(db, 'users', user.uid, 'tasks'), {
          ...task,
          name: encryptedName,
          createdAt: Timestamp.now(),
        });
        return docRef.id;
      } catch (err) {
        console.warn('Add task offline fallback triggered:', err);
        return saveLocalTask();
      }
    },
    [user, isOffline, isSyncEnabled, incrementUserCoins]
  );

  const patchLocalTask = useCallback(
    (taskId: string, patch: Partial<Task>) => {
      if (!user) return;
      const cacheKey = `${TASKS_CACHE_KEY}_${user.uid}`;
      setTasks((prev) => {
        const updated = prev.map((t) => (t.id === taskId ? { ...t, ...patch } : t));
        writeLocalCache(cacheKey, updated);
        return updated;
      });
    },
    [user]
  );

  const updateTask = useCallback(
    async (taskId: string, updates: Partial<Task>): Promise<void> => {
      if (!user || !taskId) return;
      const earned = updates.isVerifiedForCoins !== false ? Number(updates.earnedCoins) || 0 : 0;
      if (updates.completed && earned > 0) await incrementUserCoins(earned);

      patchLocalTask(taskId, { ...updates, updatedAt: new Date().toISOString() });

      if (isClientOffline(isOffline) || !isSyncEnabled) {
        if (isSyncEnabled && !taskId.startsWith('local_')) {
          enqueueOfflineMutation(user.uid, { type: 'TASK_UPDATE', taskId, updates });
        }
        return;
      }
      if (taskId.startsWith('local_')) return;

      try {
        const firestoreUpdates: Record<string, any> = { ...updates, updatedAt: Timestamp.now() };
        if (updates.name) firestoreUpdates.name = await encryptText(updates.name, user.uid);
        if (updates.completed !== undefined) {
          firestoreUpdates.completed = updates.completed;
          if (updates.completed) firestoreUpdates.completedAt = Timestamp.now();
        }
        await updateDoc(doc(db, 'users', user.uid, 'tasks', taskId), firestoreUpdates);
      } catch (err) {
        console.warn('Failed to update task in Firestore, queued for sync:', err);
        enqueueOfflineMutation(user.uid, { type: 'TASK_UPDATE', taskId, updates });
      }
    },
    [user, isOffline, isSyncEnabled, incrementUserCoins, patchLocalTask]
  );

  const clearTasks = async () => {
    if (!user || sessionStorage.getItem('SIGNOUT_IN_PROGRESS')) return;
    setTasks([]);
    try {
      localStorage.removeItem(`${TASKS_CACHE_KEY}_${user.uid}`);
    } catch {}

    if (isClientOffline(isOffline) || !isSyncEnabled) {
      if (isSyncEnabled) enqueueOfflineMutation(user.uid, { type: 'TASK_CLEAR' });
      return;
    }

    const batch = writeBatch(db);
    const snapshot = await getDocs(query(collection(db, 'users', user.uid, 'tasks')));
    snapshot.forEach((d) => batch.delete(d.ref));
    await batch.commit();
  };

  useEffect(() => {
    const syncOfflineTasks = async () => {
      if (!user || sessionStorage.getItem('SIGNOUT_IN_PROGRESS') || !isSyncEnabled || isClientOffline(isOffline)) return;
      const cacheKey = `${TASKS_CACHE_KEY}_${user.uid}`;
      try {
        const cachedTasks = readLocalCache<Task[]>(cacheKey);
        const tasksToSync = cachedTasks?.filter((t) => t.id.startsWith('local_')) || [];
        if (cachedTasks && tasksToSync.length > 0) {
          const batch = writeBatch(db);
          const ref = collection(db, 'users', user.uid, 'tasks');
          for (const task of tasksToSync) {
            const { id: _id, createdAt: _createdAt, ...data } = task as any;
            const encryptedName = await encryptText(data.name, user.uid);
            batch.set(doc(ref), { ...data, name: encryptedName, createdAt: Timestamp.now() });
          }
          await batch.commit();
          writeLocalCache(cacheKey, cachedTasks.filter((t) => !t.id.startsWith('local_')));
        }
        await flushOfflineOutbox(user.uid, db);
      } catch (e) {
        console.warn('Failed to sync offline tasks', e);
      }
    };
    window.addEventListener('app-online-sync', syncOfflineTasks);
    if (!isOffline) syncOfflineTasks();
    return () => window.removeEventListener('app-online-sync', syncOfflineTasks);
  }, [user, isOffline, isSyncEnabled]);

  const toggleTaskCompletion = useCallback(
    async (taskId: string) => {
      if (!user) return;
      const targetTask = tasks.find((t) => t.id === taskId);
      if (!targetTask) return;
      const newCompleted = !targetTask.completed;
      patchLocalTask(taskId, {
        completed: newCompleted,
        completedAt: newCompleted ? new Date().toISOString() : undefined,
      });

      if (isClientOffline(isOffline) || !isSyncEnabled) {
        if (isSyncEnabled && !taskId.startsWith('local_')) {
          enqueueOfflineMutation(user.uid, { type: 'TASK_TOGGLE', taskId, completed: newCompleted });
        }
        return;
      }
      if (taskId.startsWith('local_')) return;

      try {
        await updateDoc(doc(db, 'users', user.uid, 'tasks', taskId), {
          completed: newCompleted,
          completedAt: newCompleted ? Timestamp.now() : null,
        });
      } catch (err) {
        console.warn('Failed to update task completion in Firestore, queued for sync:', err);
        enqueueOfflineMutation(user.uid, { type: 'TASK_TOGGLE', taskId, completed: newCompleted });
      }
    },
    [user, tasks, isOffline, isSyncEnabled, patchLocalTask]
  );

  return { tasks, loading, addTask, updateTask, clearTasks, toggleTaskCompletion };
}

const DAY_MAP: Record<string, number> = {
  Sunday: 0, Monday: 1, Tuesday: 2, Wednesday: 3, Thursday: 4, Friday: 5, Saturday: 6,
};

export function usePresetTasks() {
  const { user, isOffline, isSyncEnabled } = useAuth();
  const { profile, loading: profileLoading, daysOff } = useProfile();
  const [presetTasks, setPresetTasks] = useState<Preset>({});
  const [loading, setLoading] = useState(true);

  const getPresetCacheKey = useCallback(
    (profileName: string) => `preset_tasks_${user?.uid}_${profileName}_v${ROUTINE_TEMPLATE_VERSION}`,
    [user]
  );

  const effectiveProfile = useMemo(() => {
    const today = getDay(new Date());
    if (daysOff.some((d) => DAY_MAP[d] === today)) {
      if (profile === 'Analyst') return 'Day Off - Analyst';
      if (profile === 'Healthcare Professional') return 'Day Off - Healthcare';
      return 'Day Off';
    }
    if (['Sales', 'Medical Representative', 'Delivery Agent'].includes(profile) && today === 3) {
      return 'Admin Day - On The Go';
    }
    return profile;
  }, [profile, daysOff]);

  const isDefaultTask = (task: UserPresetTask) => !task.id || task.id.startsWith('local_def_');

  useEffect(() => {
    if (profileLoading || !user || sessionStorage.getItem('SIGNOUT_IN_PROGRESS')) {
      setLoading(false);
      return;
    }

    const cacheKey = getPresetCacheKey(effectiveProfile);
    if (isOffline || !isSyncEnabled) {
      const parsedData = readLocalCache<Preset>(cacheKey);
      if (parsedData) {
        for (const cat in parsedData) {
          const uniqueTasks: UserPresetTask[] = [];
          const seenIds = new Set<string>();
          for (const task of parsedData[cat].tasks) {
            normalizeLegacyPresetTask(task);
            if (task.id && !seenIds.has(task.id)) {
              uniqueTasks.push(task);
              seenIds.add(task.id);
            } else if (!task.id) {
              uniqueTasks.push({ ...task, id: `local_gen_${Math.random().toString(36).substr(2, 5)}` });
            }
          }
          parsedData[cat].tasks = uniqueTasks;
        }
        setPresetTasks(ensureDefaultEveningBlocks(parsedData, effectiveProfile));
      } else {
        const defaultPreset = groupDefaultTasksIntoPreset(effectiveProfile);
        setPresetTasks(defaultPreset);
        writeLocalCache(cacheKey, defaultPreset);
      }
      setLoading(false);
      return;
    }

    setLoading(true);
    const q = query(
      collection(db, 'users', user.uid, 'userPresetTasks'),
      where('profession', '==', effectiveProfile),
      orderBy('order', 'asc')
    );

    const unsubscribe = onSnapshot(
      q,
      async (snapshot) => {
        if (snapshot.empty) {
          setPresetTasks(groupDefaultTasksIntoPreset(effectiveProfile));
        } else {
          const decryptedDocs = await Promise.all(
            snapshot.docs.map(async (docSnapshot) => {
              const task = { id: docSnapshot.id, ...docSnapshot.data() } as UserPresetTask;
              task.name = await decryptText(task.name, user.uid);
              return task;
            })
          );
          const newPreset = decryptedDocs.reduce((acc: Preset, task) => {
            const category = task.category || 'Default';
            if (!acc[category]) {
              acc[category] = { color: categoryConfig[category]?.color || categoryConfig['Default'].color, tasks: [] };
            }
            normalizeLegacyPresetTask(task, (patch) => {
              updateDoc(doc(db, 'users', user.uid, 'userPresetTasks', task.id!), patch).catch(console.error);
            });
            acc[category].tasks.push(task);
            return acc;
          }, {});
          const sortedPreset = ensureDefaultEveningBlocks(newPreset, effectiveProfile);
          setPresetTasks(sortedPreset);
          writeLocalCache(cacheKey, sortedPreset);
        }
        setLoading(false);
      },
      (error) => {
        console.error('Error fetching preset tasks: ', error);
        setLoading(false);
      }
    );

    return () => unsubscribe();
  }, [user, effectiveProfile, isOffline, profileLoading, isSyncEnabled, getPresetCacheKey]);

  const clearAndSetPresetTasks = async (
    currentProfile: ProfileType,
    tasksList: (Omit<UserPresetTask, 'id' | 'order'> & { category: string })[]
  ) => {
    if (!user) return;
    if (isClientOffline(isOffline) || !isSyncEnabled) {
      const grouped = tasksList.reduce((acc: Preset, task, index) => {
        const category = task.category || 'Default';
        if (!acc[category]) {
          acc[category] = { color: categoryConfig[category]?.color || categoryConfig['Default'].color, tasks: [] };
        }
        acc[category].tasks.push({
          ...task,
          id: `local_${Date.now()}_${index}_${Math.random().toString(36).substr(2, 4)}`,
          order: index,
          profession: currentProfile,
        } as UserPresetTask);
        return acc;
      }, {});
      const sorted = sortPresetByOrder(grouped);
      setPresetTasks(sorted);
      writeLocalCache(getPresetCacheKey(effectiveProfile), sorted);
      if (isSyncEnabled) {
        enqueueOfflineMutation(user.uid, { type: 'PRESET_REPLACE', profession: currentProfile, tasks: tasksList });
      }
      return;
    }

    const tasksCollectionRef = collection(db, 'users', user.uid, 'userPresetTasks');
    await runTransaction(db, async (transaction) => {
      const snap = await getDocs(query(tasksCollectionRef, where('profession', '==', currentProfile)));
      snap.forEach((d) => transaction.delete(d.ref));
      tasksList.forEach((task, order) => {
        transaction.set(doc(tasksCollectionRef), { ...task, profession: currentProfile, order });
      });
    });
  };

  const addPresetTask = async (
    taskData: Omit<UserPresetTask, 'id' | 'order'> & { category: string },
    _currentProfile: ProfileType
  ) => {
    if (!user) return;
    const { category, ...rest } = taskData;
    let maxOrder = -1;
    for (const cat in presetTasks) {
      for (const t of presetTasks[cat].tasks || []) {
        if (t.order > maxOrder) maxOrder = t.order;
      }
    }
    const newTask: any = {
      ...rest,
      category,
      profession: effectiveProfile,
      order: maxOrder + 1,
      id: `local_${Date.now()}_${Math.random().toString(36).substr(2, 5)}`,
    };

    setPresetTasks((prev) => {
      const next = { ...prev };
      next[category] = next[category]
        ? { ...next[category], tasks: [...next[category].tasks, newTask] }
        : { color: categoryConfig[category]?.color || categoryConfig['Default'].color, tasks: [newTask] };
      const sorted = sortPresetByOrder(next);
      writeLocalCache(getPresetCacheKey(effectiveProfile), sorted);
      return sorted;
    });

    if (isOffline || !isSyncEnabled) return;

    const allTasks = Object.values(presetTasks).flatMap((c) => c.tasks || []);
    if (allTasks.some((t) => t.id?.startsWith('local_def_'))) {
      const flat = [
        ...allTasks.map(({ id: _i, order: _o, profession: _p, ...r }: any) => r),
        { ...rest, category },
      ];
      await clearAndSetPresetTasks(effectiveProfile, flat);
      return;
    }

    const { id: _id, ...firebaseTask } = newTask;
    const encryptedName = await encryptText(firebaseTask.name, user.uid);
    await addDoc(collection(db, 'users', user.uid, 'userPresetTasks'), { ...firebaseTask, name: encryptedName });
  };

  const mutateLocalPresetTask = (
    taskId: string,
    taskData: (Partial<Omit<UserPresetTask, 'id' | 'order'>> & { category: string }) | null
  ): (Omit<UserPresetTask, 'id' | 'order'> & { category: string })[] | null => {
    let flatIfLocal: (Omit<UserPresetTask, 'id' | 'order'> & { category: string })[] | null = null;
    const isLocalTask = taskId.startsWith('local_') || taskId.startsWith('movers-');

    setPresetTasks((prev) => {
      const next = { ...prev };
      let found = false;
      for (const cat in next) {
        const idx = next[cat].tasks.findIndex((t) => t.id === taskId);
        if (idx === -1) continue;
        next[cat] = { ...next[cat], tasks: [...next[cat].tasks] };
        const existing = next[cat].tasks[idx];
        if (!taskData || (taskData.category && taskData.category !== cat)) {
          next[cat].tasks.splice(idx, 1);
          if (next[cat].tasks.length === 0) delete next[cat];
          if (taskData) {
            const newCat = taskData.category;
            const updated = { ...existing, ...taskData } as UserPresetTask;
            next[newCat] = next[newCat]
              ? { ...next[newCat], tasks: [...next[newCat].tasks, updated] }
              : { color: categoryConfig[newCat]?.color || categoryConfig['Default'].color, tasks: [updated] };
          }
        } else {
          next[cat].tasks[idx] = { ...existing, ...taskData } as UserPresetTask;
        }
        found = true;
        break;
      }
      if (!found) return prev;
      const sorted = sortPresetByOrder(next);
      writeLocalCache(getPresetCacheKey(effectiveProfile), sorted);
      if (isLocalTask) flatIfLocal = flattenPresetTasks(sorted);
      return sorted;
    });

    return flatIfLocal;
  };

  const persistPresetChange = async (
    taskId: string,
    isLocalTask: boolean,
    updatedFlatTasks: (Omit<UserPresetTask, 'id' | 'order'> & { category: string })[] | null,
    mutation: { type: 'PRESET_UPDATE'; taskId: string; taskData: any } | { type: 'PRESET_DELETE'; taskId: string },
    remoteAction: () => Promise<void>
  ) => {
    if (!user) return;
    const enqueue = () => {
      if (isLocalTask && updatedFlatTasks) {
        enqueueOfflineMutation(user.uid, {
          type: 'PRESET_REPLACE',
          profession: effectiveProfile,
          tasks: updatedFlatTasks,
        });
      } else {
        enqueueOfflineMutation(user.uid, mutation);
      }
    };

    if (isClientOffline(isOffline) || !isSyncEnabled) {
      if (isSyncEnabled) enqueue();
      return;
    }

    try {
      if (isLocalTask && updatedFlatTasks) {
        await clearAndSetPresetTasks(effectiveProfile, updatedFlatTasks);
      } else {
        await remoteAction();
      }
    } catch (e) {
      console.warn('[useFirestore] preset change queued for offline sync:', e);
      enqueue();
    }
  };

  const updatePresetTask = async (
    taskId: string,
    taskData: Partial<Omit<UserPresetTask, 'id' | 'order'>> & { category: string }
  ) => {
    if (!user) return;
    const isLocalTask = taskId.startsWith('local_') || taskId.startsWith('movers-');
    const updatedFlatTasks = mutateLocalPresetTask(taskId, taskData);
    await persistPresetChange(
      taskId,
      isLocalTask,
      updatedFlatTasks,
      { type: 'PRESET_UPDATE', taskId, taskData },
      async () => {
        const payload = { ...taskData };
        if (payload.name) payload.name = await encryptText(payload.name, user.uid);
        await updateDoc(doc(db, 'users', user.uid, 'userPresetTasks', taskId), payload);
      }
    );
  };

  const deletePresetTask = async (taskId: string) => {
    if (!user) return;
    const isLocalTask = taskId.startsWith('local_') || taskId.startsWith('movers-');
    const updatedFlatTasks = mutateLocalPresetTask(taskId, null);
    await persistPresetChange(
      taskId,
      isLocalTask,
      updatedFlatTasks,
      { type: 'PRESET_DELETE', taskId },
      async () => {
        await deleteDoc(doc(db, 'users', user.uid, 'userPresetTasks', taskId));
      }
    );
  };

  const findAndSyncPresetTask = async (_taskName: string, _actualDuration: number) => {};

  const [clockTick, setClockTick] = useState(0);
  useEffect(() => {
    const timer = setInterval(() => setClockTick((t) => t + 1), 30000);
    return () => clearInterval(timer);
  }, []);

  const categoryTimeRanges = useMemo(() => {
    void clockTick;
    return computeCategoryTimeRanges(presetTasks, new Date());
  }, [presetTasks, clockTick]);

  const activeCategory = useMemo(() => {
    void clockTick;
    return computeActiveCategory(presetTasks, categoryTimeRanges, undefined, new Date());
  }, [categoryTimeRanges, presetTasks, clockTick]);

  useEffect(() => {
    const syncOfflinePresets = async () => {
      if (!user || sessionStorage.getItem('SIGNOUT_IN_PROGRESS') || !isSyncEnabled || isOffline) return;
      try {
        const cacheKey = getPresetCacheKey(effectiveProfile);
        const parsedData = readLocalCache<Preset>(cacheKey);
        if (!parsedData) return;
        const tasksToSync: any[] = [];
        Object.keys(parsedData).forEach((cat) => {
          parsedData[cat].tasks.forEach((task) => {
            if (task.id?.startsWith('local_')) tasksToSync.push({ ...task, category: cat, profession: effectiveProfile });
          });
        });
        if (tasksToSync.length > 0) {
          const batch = writeBatch(db);
          const ref = collection(db, 'users', user.uid, 'userPresetTasks');
          tasksToSync.forEach(({ id: _id, ...data }) => batch.set(doc(ref), data));
          await batch.commit();
          const cleaned: Preset = { ...parsedData };
          Object.keys(cleaned).forEach((cat) => {
            cleaned[cat].tasks = cleaned[cat].tasks.filter((t) => !t.id?.startsWith('local_'));
            if (cleaned[cat].tasks.length === 0) delete cleaned[cat];
          });
          writeLocalCache(cacheKey, cleaned);
        }
      } catch (e) {
        console.warn('Failed to sync offline presets', e);
      }
    };
    window.addEventListener('app-online-sync', syncOfflinePresets);
    if (!isOffline) syncOfflinePresets();
    return () => window.removeEventListener('app-online-sync', syncOfflinePresets);
  }, [user, isOffline, isSyncEnabled, effectiveProfile, getPresetCacheKey]);

  return {
    presetTasks,
    loading,
    addPresetTask,
    updatePresetTask,
    deletePresetTask,
    clearAndSetPresetTasks,
    findAndSyncPresetTask,
    isDefaultTask,
    categoryTimeRanges,
    activeCategory,
  };
}

export function useCalendarEvents() {
  const { user, isOffline, isSyncEnabled } = useAuth();
  const [events, setEvents] = useState<UserEvent[]>([]);
  const [loading, setLoading] = useState(true);
  const EVENTS_CACHE_KEY = 'user_events';

  useEffect(() => {
    if (!user || sessionStorage.getItem('SIGNOUT_IN_PROGRESS')) {
      setLoading(false);
      return;
    }

    const cacheKey = `${EVENTS_CACHE_KEY}_${user.uid}`;
    const cachedEvents = readLocalCache<UserEvent[]>(cacheKey);
    if (cachedEvents) {
      setEvents(cachedEvents);
      setLoading(false);
    }

    if (isOffline || !isSyncEnabled) {
      setLoading(false);
      return;
    }

    setLoading(true);
    const q = query(collection(db, 'users', user.uid, 'userEvents'), orderBy('date', 'asc'));
    const unsubscribe = onSnapshot(
      q,
      async (snapshot) => {
        const userEvents = await Promise.all(
          snapshot.docs.map(async (d) => {
            const data = d.data();
            const decryptedName = await decryptText(data.name, user.uid);
            return { id: d.id, ...data, name: decryptedName, date: toIsoString(data.date) } as UserEvent;
          })
        );
        setEvents(userEvents);
        writeLocalCache(cacheKey, userEvents);
        setLoading(false);
      },
      (error) => {
        console.error('Error fetching events:', error);
        setLoading(false);
      }
    );
    return () => unsubscribe();
  }, [user, isOffline, isSyncEnabled]);

  const addEvent = async (eventData: Omit<UserEvent, 'id' | 'userId'>) => {
    if (!user) return;
    const newEventData = { ...eventData, userId: user.uid };
    const saveLocalEvent = () => {
      const updated = [...events, { ...newEventData, id: `local_ev_${Date.now()}_${Math.random().toString(36).substr(2, 5)}` }];
      setEvents(updated);
      writeLocalCache(`${EVENTS_CACHE_KEY}_${user.uid}`, updated);
    };

    if (isClientOffline(isOffline) || !isSyncEnabled) {
      saveLocalEvent();
      return;
    }

    try {
      const encryptedName = await encryptText(eventData.name, user.uid);
      await addDoc(collection(db, 'users', user.uid, 'userEvents'), { ...newEventData, name: encryptedName });
    } catch (err) {
      console.warn('Add event offline fallback triggered:', err);
      saveLocalEvent();
    }
  };

  const deleteEvent = async (eventId: string) => {
    if (!user) return;
    const updated = events.filter((e) => e.id !== eventId);
    setEvents(updated);
    writeLocalCache(`${EVENTS_CACHE_KEY}_${user.uid}`, updated);

    if (isClientOffline(isOffline) || !isSyncEnabled) {
      if (isSyncEnabled && !eventId.startsWith('local_')) {
        enqueueOfflineMutation(user.uid, { type: 'EVENT_DELETE', eventId });
      }
      return;
    }
    if (eventId.startsWith('local_')) return;

    try {
      await deleteDoc(doc(db, 'users', user.uid, 'userEvents', eventId));
    } catch (err) {
      console.warn('Event delete queued for offline sync:', err);
      enqueueOfflineMutation(user.uid, { type: 'EVENT_DELETE', eventId });
    }
  };

  useEffect(() => {
    const syncOfflineEvents = async () => {
      if (!user || sessionStorage.getItem('SIGNOUT_IN_PROGRESS') || !isSyncEnabled || isOffline) return;
      try {
        const cacheKey = `${EVENTS_CACHE_KEY}_${user.uid}`;
        const cachedEvents = readLocalCache<UserEvent[]>(cacheKey);
        const eventsToSync = cachedEvents?.filter((e) => e.id.startsWith('local_')) || [];
        if (cachedEvents && eventsToSync.length > 0) {
          const batch = writeBatch(db);
          const ref = collection(db, 'users', user.uid, 'userEvents');
          for (const ev of eventsToSync) {
            const { id: _id, ...data } = ev as any;
            const encryptedName = await encryptText(data.name, user.uid);
            batch.set(doc(ref), { ...data, name: encryptedName });
          }
          await batch.commit();
          writeLocalCache(cacheKey, cachedEvents.filter((e) => !e.id.startsWith('local_')));
        }
        await flushOfflineOutbox(user.uid, db);
      } catch (e) {
        console.warn('Failed to sync offline events', e);
      }
    };
    window.addEventListener('app-online-sync', syncOfflineEvents);
    if (!isOffline) syncOfflineEvents();
    return () => window.removeEventListener('app-online-sync', syncOfflineEvents);
  }, [user, isOffline, isSyncEnabled]);

  return { events, loading, addEvent, deleteEvent };
}
