"use client";

import { encryptText, decryptText } from '@/lib/crypto';

import React, { createContext, useContext, useState, useEffect, useCallback, ReactNode, useRef } from 'react';
import { useAuth } from './useAuth';
import { db } from '@/lib/firebase';
import { doc, onSnapshot, setDoc, deleteDoc, serverTimestamp } from 'firebase/firestore';

interface ActiveTimer {
    taskName: string;
    expectedEndTime: number;
    initialDuration: number;
    category?: string;
    color?: string;
    isPaused: boolean;
    timeLeftWhenPaused?: number;
    coOpSessionId?: string;
    taskId?: string;
    updatedAtMillis?: number;
    offlineDirty?: boolean;
}

interface TimerContextType {
    activeTimer: ActiveTimer | null;
    isInitialized: boolean;
    lastRemoteUpdateAt: number;
    focusInterval: number;
    setFocusInterval: (interval: number) => void;
    startTimer: (timer: Omit<ActiveTimer, 'expectedEndTime' | 'isPaused'> & { expectedEndTime?: number; coOpSessionId?: string; taskId?: string }) => void;
    clearTimer: () => void;
    updateTimer: (updates: Partial<ActiveTimer>, remainingSeconds?: number) => void;
}

const TimerContext = createContext<TimerContextType | undefined>(undefined);

const STORAGE_KEY = 'deadlinesmet_active_timer';
const DEVICE_ID_KEY = 'deadlinesmet_device_id';

function getDeviceId(): string {
    if (typeof window === 'undefined') return 'server';
    try {
        let id = sessionStorage.getItem(DEVICE_ID_KEY);
        if (!id) {
            id = `dev_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
            sessionStorage.setItem(DEVICE_ID_KEY, id);
        }
        return id;
    } catch {
        return `dev_mem_${Math.random().toString(36).slice(2, 10)}`;
    }
}

export const TimerProvider = ({ children }: { children: ReactNode }) => {
    const [activeTimer, setActiveTimer] = useState<ActiveTimer | null>(null);
    const [lastRemoteUpdateAt, setLastRemoteUpdateAt] = useState<number>(0);
    const [focusInterval, setFocusIntervalState] = useState<number>(10);
    const [isInitialized, setIsInitialized] = useState(false);
    const { user } = useAuth();
    const deviceIdRef = useRef<string>('init');

    useEffect(() => {
        deviceIdRef.current = getDeviceId();
    }, []);

    const setFocusInterval = useCallback((interval: number) => {
        setFocusIntervalState(interval);
        if (typeof window !== 'undefined') {
            window.dispatchEvent(new CustomEvent('slake-focus-interval-changed', { detail: { interval } }));
        }
    }, []);

    // Use a ref to track the last synced Firestore state to avoid loops
    const lastSyncedFirestore = useRef<string | null>(null);
    const clearTimeoutRef = useRef<NodeJS.Timeout | null>(null);
    const localWriteTimestampRef = useRef<number>(0);
    const hasConfirmedServerSessionRef = useRef<boolean>(false);

    const buildActiveSessionPayload = useCallback((encryptedName: string, timer: ActiveTimer, now: number) => {
        const durationMillis = timer.initialDuration * 60 * 1000;
        const startedAtMillis = timer.isPaused
            ? now - (durationMillis - (timer.timeLeftWhenPaused || 0) * 1000)
            : timer.expectedEndTime - durationMillis;

        return {
            currentTaskId: encryptedName,
            status: timer.isPaused ? 'paused' : 'running',
            startedAt: new Date(startedAtMillis),
            durationMillis,
            expectedEndTime: timer.expectedEndTime,
            notified: false,
            pausedAtMillis: timer.isPaused ? now : null,
            timeLeftWhenPaused: timer.isPaused ? (timer.timeLeftWhenPaused ?? 0) : null,
            updatedByDeviceId: deviceIdRef.current,
            updatedAtMillis: now,
            category: timer.category || null,
            color: timer.color || null,
            coOpSessionId: timer.coOpSessionId || null,
            taskId: timer.taskId || null,
        };
    }, []);

    const syncTimerToFirestore = useCallback((timer: ActiveTimer) => {
        if (!user) return;
        if (typeof navigator !== 'undefined' && !navigator.onLine) return;
        const now = Date.now();
        localWriteTimestampRef.current = now;
        encryptText(timer.taskName, user.uid).then(encryptedName => {
            const payload = buildActiveSessionPayload(encryptedName, timer, now);
            return setDoc(doc(db, 'active_sessions', user.uid), payload);
        }).then(() => {
            hasConfirmedServerSessionRef.current = true;
            if (activeTimerRef.current?.offlineDirty) {
                const cleaned: ActiveTimer = { ...activeTimerRef.current, offlineDirty: false };
                activeTimerRef.current = cleaned;
                setActiveTimer(cleaned);
                try {
                    localStorage.setItem(STORAGE_KEY, JSON.stringify(cleaned));
                } catch {}
            }
        }).catch(console.error);
    }, [user, buildActiveSessionPayload]);

    // Initial load from storage (as fallback/immediate load)
    useEffect(() => {
        const stored = localStorage.getItem(STORAGE_KEY);
        if (stored && stored !== 'undefined' && stored !== 'null') {
            try {
                const parsed = JSON.parse(stored);
                if (parsed && (parsed.isPaused || parsed.expectedEndTime > Date.now())) {
                    setActiveTimer(parsed);
                } else {
                    localStorage.removeItem(STORAGE_KEY);
                }
            } catch (e) {
                console.error("Failed to parse stored timer", e);
                localStorage.removeItem(STORAGE_KEY);
            }
        }
        setIsInitialized(true);
    }, []);

    const activeTimerRef = useRef(activeTimer);
    useEffect(() => {
        activeTimerRef.current = activeTimer;
    }, [activeTimer]);

    // Sync from Firestore (for other devices)
    useEffect(() => {
        if (!user) return;

        const unsubscribe = onSnapshot(doc(db, 'active_sessions', user.uid), (docSnap) => {
            if (clearTimeoutRef.current) {
                clearTimeout(clearTimeoutRef.current);
                clearTimeoutRef.current = null;
            }

            // Ignore incoming snapshots that echo our own recent write from this tab/device
            const rawData = docSnap.exists() ? docSnap.data() : null;
            if (rawData && rawData.status !== 'finished' && !docSnap.metadata.fromCache) {
                hasConfirmedServerSessionRef.current = true;
            }
            if (rawData?.updatedByDeviceId && rawData.updatedByDeviceId === deviceIdRef.current) {
                return;
            }
            if (Date.now() - localWriteTimestampRef.current < 1500) {
                return;
            }

            if (!docSnap.exists() || rawData?.status === 'finished') {
                // Ignore empty cache snapshots while reconnecting/loading; wait for server confirmation.
                if (docSnap.metadata.fromCache && !docSnap.exists()) {
                    return;
                }

                const cur = activeTimerRef.current;
                if (cur && isInitialized) {
                    if (cur.offlineDirty) {
                        return;
                    }
                    const isLocalStillValid = cur.isPaused || cur.expectedEndTime > Date.now();
                    // If the doc simply doesn't exist on the server AND we never confirmed this session on the server
                    // (e.g., app was locked/reloaded before setDoc completed), preserve the local timer and push it to Firestore.
                    if (!docSnap.exists() && !hasConfirmedServerSessionRef.current && isLocalStillValid) {
                        syncTimerToFirestore(cur);
                        return;
                    }

                    const wasConfirmedOnServer = hasConfirmedServerSessionRef.current;
                    clearTimeoutRef.current = setTimeout(() => {
                        if (Date.now() - localWriteTimestampRef.current >= 2500 && !activeTimerRef.current?.offlineDirty) {
                            lastSyncedFirestore.current = null;
                            hasConfirmedServerSessionRef.current = false;
                            setActiveTimer(null);
                            if (wasConfirmedOnServer) {
                                setLastRemoteUpdateAt(Date.now());
                            }
                            localStorage.removeItem(STORAGE_KEY);
                        }
                    }, 800);
                } else {
                    hasConfirmedServerSessionRef.current = false;
                }
                return;
            }

            const data = rawData!;
            const localUpdatedAt = activeTimerRef.current?.updatedAtMillis || 0;
            const remoteUpdatedAt = typeof data.updatedAtMillis === 'number' ? data.updatedAtMillis : 0;
            if (activeTimerRef.current?.offlineDirty && localUpdatedAt > remoteUpdatedAt) {
                return;
            }
            const sessionString = JSON.stringify(data);

            if (sessionString !== lastSyncedFirestore.current) {
                lastSyncedFirestore.current = sessionString;

                // Client-side timers must calculate remaining time dynamically against the synchronized server timestamps
                const now = Date.now();
                const startedAt = data.startedAt?.toMillis ? data.startedAt.toMillis() : (data.startedAt ? new Date(data.startedAt).getTime() : now);
                const status = data.status || 'running';
                const durationMillis = data.durationMillis || 25 * 60 * 1000;
                const pausedAtMillis = data.pausedAtMillis || null;
                const isPaused = status === 'paused';

                let expectedEndTime = typeof data.expectedEndTime === 'number'
                    ? data.expectedEndTime
                    : (startedAt + durationMillis);
                let timeLeftWhenPaused: number | undefined = undefined;

                if (isPaused) {
                    if (typeof data.timeLeftWhenPaused === 'number' && data.timeLeftWhenPaused >= 0) {
                        timeLeftWhenPaused = data.timeLeftWhenPaused;
                    } else if (pausedAtMillis) {
                        timeLeftWhenPaused = Math.max(0, Math.round((expectedEndTime - pausedAtMillis) / 1000));
                    } else {
                        timeLeftWhenPaused = Math.max(0, Math.round((expectedEndTime - now) / 1000));
                    }
                    expectedEndTime = now + (timeLeftWhenPaused * 1000);
                }

                // Do not restore an already-expired remote session
                if (!isPaused && expectedEndTime <= now) {
                    const localExpired = activeTimerRef.current && !activeTimerRef.current.isPaused && activeTimerRef.current.expectedEndTime <= now;
                    if (activeTimerRef.current) {
                        setActiveTimer(null);
                        if (!localExpired) {
                            setLastRemoteUpdateAt(Date.now());
                        }
                        localStorage.removeItem(STORAGE_KEY);
                    }
                    return;
                }

                decryptText(data.currentTaskId, user.uid).then(decryptedName => {
                    if (Date.now() - localWriteTimestampRef.current < 1500) return;

                    const newTimer: ActiveTimer = {
                        taskName: decryptedName || 'Untitled Task',
                        expectedEndTime: expectedEndTime,
                        initialDuration: Math.max(0.5, durationMillis / 60000),
                        category: data.category,
                        color: data.color,
                        isPaused: isPaused,
                        coOpSessionId: data.coOpSessionId,
                        timeLeftWhenPaused: timeLeftWhenPaused,
                        taskId: data.taskId || undefined
                    };

                    if (!docSnap.metadata.fromCache) {
                        hasConfirmedServerSessionRef.current = true;
                    }
                    setActiveTimer(newTimer);
                    setLastRemoteUpdateAt(Date.now());
                    localStorage.setItem(STORAGE_KEY, JSON.stringify(newTimer));
                }).catch(() => {});
            }
        }, (error) => {
            console.warn('active_sessions snapshot error:', error);
        });

        return () => {
            if (clearTimeoutRef.current) {
                clearTimeout(clearTimeoutRef.current);
            }
            unsubscribe();
        };
    }, [user, isInitialized, syncTimerToFirestore]);

    const saveTimer = useCallback((timer: ActiveTimer | null) => {
        localWriteTimestampRef.current = Date.now();
        if (clearTimeoutRef.current) {
            clearTimeout(clearTimeoutRef.current);
            clearTimeoutRef.current = null;
        }
        const isOnlineNow = typeof navigator === 'undefined' || navigator.onLine;
        const enrichedTimer = timer
            ? { ...timer, updatedAtMillis: Date.now(), offlineDirty: !isOnlineNow }
            : null;
        activeTimerRef.current = enrichedTimer;
        setActiveTimer(enrichedTimer);
        if (enrichedTimer) {
            hasConfirmedServerSessionRef.current = false;
            try {
                localStorage.setItem(STORAGE_KEY, JSON.stringify(enrichedTimer));
            } catch (e) {
                console.warn("Failed to save timer to localStorage", e);
            }

            // Sync to Firestore immediately when online
            if (user && isOnlineNow) {
                syncTimerToFirestore(enrichedTimer);
            }
        } else {
            hasConfirmedServerSessionRef.current = false;
            lastSyncedFirestore.current = null;
            localStorage.removeItem(STORAGE_KEY);
            if (user) {
                deleteDoc(doc(db, 'active_sessions', user.uid)).catch(console.error);
            }
        }
    }, [user, syncTimerToFirestore]);

    // Auto-persist changes to localStorage
    useEffect(() => {
        if (isInitialized) {
            if (activeTimer) {
                try {
                    localStorage.setItem(STORAGE_KEY, JSON.stringify(activeTimer));
                } catch (e) {
                    console.warn("Failed to sync timer to localStorage", e);
                }
            } else {
                localStorage.removeItem(STORAGE_KEY);
            }
        }
    }, [activeTimer, isInitialized]);

    const startTimer = useCallback((timerData: Omit<ActiveTimer, 'expectedEndTime' | 'isPaused'> & { expectedEndTime?: number; coOpSessionId?: string; taskId?: string }) => {
        const expectedEndTime = timerData.expectedEndTime || Date.now() + (timerData.initialDuration * 60 * 1000);
        const newTimer = { ...timerData, expectedEndTime, isPaused: false };
        saveTimer(newTimer);
    }, [saveTimer]);

    const clearTimer = useCallback(() => {
        saveTimer(null);
    }, [saveTimer]);

    const updateTimer = useCallback((updates: Partial<ActiveTimer>, remainingSeconds?: number) => {
        const prev = activeTimerRef.current;
        if (!prev) return;

        localWriteTimestampRef.current = Date.now();
        const isOnlineNow = typeof navigator === 'undefined' || navigator.onLine;

        const updated: ActiveTimer = {
            ...prev,
            ...updates,
            updatedAtMillis: Date.now(),
            offlineDirty: !isOnlineNow,
        };
        if (updates.isPaused === true && !prev.isPaused) {
            updated.timeLeftWhenPaused = remainingSeconds;
        } else if (updates.isPaused === false && prev.isPaused) {
            const remaining = updated.timeLeftWhenPaused || 0;
            updated.expectedEndTime = Date.now() + (remaining * 1000);
        }

        activeTimerRef.current = updated;
        setActiveTimer(updated);

        try {
            localStorage.setItem(STORAGE_KEY, JSON.stringify(updated));
        } catch (e) {
            console.warn("Failed to sync timer to localStorage", e);
        }

        // Sync to Firestore immediately outside React state updater
        if (user && isOnlineNow) {
            syncTimerToFirestore(updated);
        }
    }, [user, syncTimerToFirestore]);

    // Sync offline-modified or unconfirmed timer state back to Firestore when internet returns or tab becomes visible
    useEffect(() => {
        const syncActiveTimerOnReconnect = () => {
            const cur = activeTimerRef.current;
            if (!user || !cur) return;
            if (!cur.offlineDirty && hasConfirmedServerSessionRef.current) return;
            if (typeof navigator !== 'undefined' && !navigator.onLine) return;
            if (!cur.isPaused && cur.expectedEndTime <= Date.now()) return;

            syncTimerToFirestore(cur);
        };

        const handleVisibility = () => {
            if (document.visibilityState === 'visible') {
                syncActiveTimerOnReconnect();
            }
        };

        window.addEventListener('app-online-sync', syncActiveTimerOnReconnect);
        document.addEventListener('visibilitychange', handleVisibility);
        return () => {
            window.removeEventListener('app-online-sync', syncActiveTimerOnReconnect);
            document.removeEventListener('visibilitychange', handleVisibility);
        };
    }, [user, syncTimerToFirestore]);

    return (
        <TimerContext.Provider value={{ activeTimer, isInitialized, lastRemoteUpdateAt, focusInterval, setFocusInterval, startTimer, clearTimer, updateTimer }}>
            {children}
        </TimerContext.Provider>
    );
};

export const useActiveTimer = () => {
    const context = useContext(TimerContext);
    if (context === undefined) {
        throw new Error('useActiveTimer must be used within a TimerProvider');
    }
    return context;
};
