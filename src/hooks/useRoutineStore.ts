"use client";

import { useMemo, useState, useEffect, useCallback } from 'react';
import { useProfile } from './useProfile';
import { useAuth } from './useAuth';
import { usePresetTasks } from './useFirestore';
import {
  wrapRoutineWithMOVERS,
  categoryConfig,
  computeCategoryTimeRanges,
  computeActiveCategory,
} from '@/lib/routines';
import type { Preset, UserPresetTask } from '@/types';
import type {
  CustomRoutineProfile,
  DMRoutineFileFormat,
  DMRoutineTaskBlock,
} from '@/types/routineTuner';
import { db } from '@/lib/firebase';
import {
  collection,
  doc,
  setDoc,
  deleteDoc,
  onSnapshot,
  updateDoc,
} from 'firebase/firestore';
import {
  enqueueOfflineMutation,
  flushOfflineOutbox,
  getOutboxMutations,
} from '@/lib/offlineSyncQueue';

const LOCAL_STORAGE_CUSTOM_ROUTINES_KEY = 'slake_custom_routines_v1';
const LOCAL_STORAGE_ACTIVE_PROFILE_KEY = 'slake_active_routine_profile_id';

/**
 * Converts a CustomRoutineProfile's task blocks into DeadlinesMet's categorized Preset structure.
 */
function convertCustomProfileToPreset(profile: CustomRoutineProfile): Preset {
  const newPreset: Preset = {};

  (profile.tasks || []).forEach((task, index) => {
    const category = task.category || 'Tuned Routine';
    if (!newPreset[category]) {
      newPreset[category] = {
        color:
          categoryConfig[category]?.color ||
          categoryConfig['Default']?.color ||
          'bg-slate-800 text-white',
        tasks: [],
      };
    }

    const presetTask: UserPresetTask = {
      id: task.id || `custom_${index}`,
      name: task.title,
      duration: task.durationMinutes,
      icon: task.icon || 'Sparkles',
      category: category,
      order: index,
      profession: profile.name,
      isVerifiedForCoins: true,
      startTime: task.startTime,
    };

    newPreset[category].tasks.push(presetTask);
  });

  // Helper to extract first task's start time in minutes from midnight
  const getCatStartMins = (catName: string): number => {
    const cat = newPreset[catName];
    if (cat && cat.tasks && cat.tasks.length > 0) {
      const firstTask = cat.tasks.find((t) => t.startTime);
      if (firstTask && firstTask.startTime) {
        const [h, m] = firstTask.startTime.split(':').map((v) => parseInt(v, 10));
        return (h || 0) * 60 + (m || 0);
      }
    }
    return (categoryConfig[catName]?.order ?? 99) * 10;
  };

// Sort categories strictly by chronological order, breaking ties by task start time
  const sortedPreset: Preset = {};
  Object.keys(newPreset)
    .sort((a, b) => {
      const orderA = categoryConfig[a]?.order ?? 99;
      const orderB = categoryConfig[b]?.order ?? 99;
      if (orderA !== orderB) return orderA - orderB;
      return getCatStartMins(a) - getCatStartMins(b);
    })
    .forEach((key) => {
      sortedPreset[key] = newPreset[key];
    });

  return sortedPreset;
}

/**
 * Sorts task blocks according to the category order
 */
export function sortCustomProfileTasks(tasks: DMRoutineTaskBlock[]): DMRoutineTaskBlock[] {
  return [...tasks].sort((a, b) => {
    const orderA = categoryConfig[a.category]?.order ?? 99;
    const orderB = categoryConfig[b.category]?.order ?? 99;
    return orderA - orderB;
  });
}

/**
 * Recomputes contiguous, non-overlapping start times across all tasks
 */
export function recomputeTaskStartTimes(tasks: DMRoutineTaskBlock[]): DMRoutineTaskBlock[] {
  if (!tasks || tasks.length === 0) return [];

  let currentMins = 6 * 60; // default 06:00
  if (tasks[0]?.startTime && tasks[0].startTime.includes(':')) {
    const [h, m] = tasks[0].startTime.split(':').map((v) => parseInt(v, 10));
    if (!isNaN(h) && !isNaN(m)) {
      currentMins = h * 60 + m;
    }
  }

  return tasks.map((task) => {
    const normalizedH = Math.floor(currentMins / 60) % 24;
    const normalizedM = currentMins % 60;
    const startStr = `${String(normalizedH).padStart(2, '0')}:${String(normalizedM).padStart(2, '0')}`;
    const duration = Math.max(1, Number(task.durationMinutes) || 15);
    currentMins += duration;
    return {
      ...task,
      startTime: startStr,
    };
  });
}

export function useRoutineStore() {
  const { user } = useAuth();
  const { profileData, reformerPreference } = useProfile();
  const presetTasksData = usePresetTasks();
  const { presetTasks, loading: baseTasksLoading } = presetTasksData;

  const [customProfiles, setCustomProfiles] = useState<CustomRoutineProfile[]>([]);
  const [activeProfileId, setActiveProfileId] = useState<string | null>(null);
  const [profilesLoading, setProfilesLoading] = useState<boolean>(true);

  const [clockTick, setClockTick] = useState(0);
  useEffect(() => {
    const timer = setInterval(() => {
      setClockTick((t) => t + 1);
    }, 30000);
    return () => clearInterval(timer);
  }, []);

  // 1. Load custom profiles from localStorage initially
  useEffect(() => {
    try {
      const cached = localStorage.getItem(LOCAL_STORAGE_CUSTOM_ROUTINES_KEY);
      if (cached) {
        const parsed = JSON.parse(cached);
        if (Array.isArray(parsed)) {
          setCustomProfiles(parsed);
        }
      }
      const activeCached = localStorage.getItem(LOCAL_STORAGE_ACTIVE_PROFILE_KEY);
      if (activeCached && activeCached !== 'default') {
        setActiveProfileId(activeCached);
      }
    } catch (e) {
      console.warn('[useRoutineStore] Failed reading localStorage profiles:', e);
    }
  }, []);

  // 2. Synchronize with Firestore (users/{userId}/customRoutines)
  useEffect(() => {
    if (!user || !db) {
      setProfilesLoading(false);
      return;
    }

    const routinesColRef = collection(db, 'users', user.uid, 'customRoutines');
    const unsub = onSnapshot(
      routinesColRef,
      (snapshot) => {
        const hasPendingRoutineMuts = getOutboxMutations(user.uid).some((m) =>
          m.type.startsWith('CUSTOM_ROUTINE_')
        );
        if (!snapshot.empty && !hasPendingRoutineMuts) {
          const loaded: CustomRoutineProfile[] = [];
          snapshot.forEach((docSnap) => {
            loaded.push(docSnap.data() as CustomRoutineProfile);
          });
          // Sort by updatedAt descending
          loaded.sort(
            (a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime()
          );
          setCustomProfiles(loaded);

          // Update localStorage backup
          try {
            localStorage.setItem(LOCAL_STORAGE_CUSTOM_ROUTINES_KEY, JSON.stringify(loaded));
          } catch (e) {}
        }
        setProfilesLoading(false);
      },
      (err) => {
        console.warn('[useRoutineStore] Firestore custom routines sync warning:', err);
        setProfilesLoading(false);
      }
    );

    const handleReconnect = () => {
      if (user && db) {
        flushOfflineOutbox(user.uid, db).catch(() => {});
      }
    };
    window.addEventListener('app-online-sync', handleReconnect);
    return () => {
      unsub();
      window.removeEventListener('app-online-sync', handleReconnect);
    };
  }, [user]);

  // Save / Overwrite a custom profile
  const saveCustomProfile = useCallback(
    async (profile: CustomRoutineProfile) => {
      setCustomProfiles((prev) => {
        const exists = prev.some((p) => p.id === profile.id);
        const updated = exists
          ? prev.map((p) => (p.id === profile.id ? profile : p))
          : [profile, ...prev];

        try {
          localStorage.setItem(LOCAL_STORAGE_CUSTOM_ROUTINES_KEY, JSON.stringify(updated));
        } catch (e) {}
        return updated;
      });

      // Activate immediately
      setActiveProfileId(profile.id);
      try {
        localStorage.setItem(LOCAL_STORAGE_ACTIVE_PROFILE_KEY, profile.id);
      } catch (e) {}

      // Sync to Firestore or queue for offline sync
      if (user && db) {
        if (typeof navigator !== 'undefined' && !navigator.onLine) {
          enqueueOfflineMutation(user.uid, { type: 'CUSTOM_ROUTINE_SAVE', profile });
          return;
        }
        try {
          const docRef = doc(db, 'users', user.uid, 'customRoutines', profile.id);
          await setDoc(docRef, profile, { merge: true });

          // Also update active profile & lifestyle vector in Firestore
          await setDoc(doc(db, 'users', user.uid), {
            activeRoutineProfileId: profile.id,
            ...(profile.routineVector && profile.routineVector.length > 0 ? { lifestyleVector: profile.routineVector } : {})
          }, { merge: true });
        } catch (err) {
          console.warn('[useRoutineStore] Queued custom routine save for offline sync:', err);
          enqueueOfflineMutation(user.uid, { type: 'CUSTOM_ROUTINE_SAVE', profile });
        }
      }
    },
    [user]
  );

  // Set active routine profile ('default' or custom profile ID)
  const setActiveProfile = useCallback((profileId: string | null) => {
    setActiveProfileId(profileId);
    try {
      if (!profileId || profileId === 'default') {
        localStorage.setItem(LOCAL_STORAGE_ACTIVE_PROFILE_KEY, 'default');
      } else {
        localStorage.setItem(LOCAL_STORAGE_ACTIVE_PROFILE_KEY, profileId);
      }
    } catch (e) {}

    if (user && db) {
      if (typeof navigator !== 'undefined' && !navigator.onLine) {
        enqueueOfflineMutation(user.uid, { type: 'ACTIVE_ROUTINE_SET', profileId });
        return;
      }
      setDoc(doc(db, 'users', user.uid), {
        activeRoutineProfileId: profileId || 'default'
      }, { merge: true }).catch(() => {
        enqueueOfflineMutation(user.uid, { type: 'ACTIVE_ROUTINE_SET', profileId });
      });
    }
  }, [user]);

  // Rename an existing profile
  const renameCustomProfile = useCallback(
    async (profileId: string, newName: string) => {
      const cleanName = newName.trim();
      if (!cleanName) return;
      const updatedAt = new Date().toISOString();

      setCustomProfiles((prev) => {
        const updated = prev.map((p) =>
          p.id === profileId
            ? { ...p, name: cleanName, updatedAt }
            : p
        );
        try {
          localStorage.setItem(LOCAL_STORAGE_CUSTOM_ROUTINES_KEY, JSON.stringify(updated));
        } catch (e) {}
        return updated;
      });

      if (user && db) {
        if (typeof navigator !== 'undefined' && !navigator.onLine) {
          enqueueOfflineMutation(user.uid, {
            type: 'CUSTOM_ROUTINE_RENAME',
            profileId,
            newName: cleanName,
            updatedAt,
          });
          return;
        }
        try {
          const docRef = doc(db, 'users', user.uid, 'customRoutines', profileId);
          await updateDoc(docRef, { name: cleanName, updatedAt });
        } catch (e) {
          console.warn('[useRoutineStore] Queued custom routine rename for offline sync:', e);
          enqueueOfflineMutation(user.uid, {
            type: 'CUSTOM_ROUTINE_RENAME',
            profileId,
            newName: cleanName,
            updatedAt,
          });
        }
      }
    },
    [user]
  );

  // Duplicate an existing profile
  const duplicateCustomProfile = useCallback(
    async (profileId: string) => {
      const target = customProfiles.find((p) => p.id === profileId);
      if (!target) return;

      const newId = `profile_dup_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`;
      const duplicated: CustomRoutineProfile = {
        ...target,
        id: newId,
        name: `${target.name} (Copy)`,
        updatedAt: new Date().toISOString(),
        tasks: target.tasks.map((t) => ({
          ...t,
          id: `${t.id}_dup_${Math.random().toString(36).substring(2, 5)}`,
        })),
      };

      await saveCustomProfile(duplicated);
    },
    [customProfiles, saveCustomProfile]
  );

  // Delete a custom profile
  const deleteCustomProfile = useCallback(
    async (profileId: string) => {
      setCustomProfiles((prev) => {
        const updated = prev.filter((p) => p.id !== profileId);
        try {
          localStorage.setItem(LOCAL_STORAGE_CUSTOM_ROUTINES_KEY, JSON.stringify(updated));
        } catch (e) {}
        return updated;
      });

      if (activeProfileId === profileId) {
        setActiveProfile(null);
      }

      if (user && db) {
        if (typeof navigator !== 'undefined' && !navigator.onLine) {
          enqueueOfflineMutation(user.uid, { type: 'CUSTOM_ROUTINE_DELETE', profileId });
          return;
        }
        try {
          const docRef = doc(db, 'users', user.uid, 'customRoutines', profileId);
          await deleteDoc(docRef);
        } catch (e) {
          console.warn('[useRoutineStore] Queued custom routine delete for offline sync:', e);
          enqueueOfflineMutation(user.uid, { type: 'CUSTOM_ROUTINE_DELETE', profileId });
        }
      }
    },
    [activeProfileId, setActiveProfile, user]
  );

  // Import a portable DMRoutineFileFormat container into saved custom routines
  const importDMProfile = useCallback(
    async (dmContainer: DMRoutineFileFormat): Promise<CustomRoutineProfile> => {
      const newId = `dm_imp_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`;
      const newProfile: CustomRoutineProfile = {
        id: newId,
        name: dmContainer.profileName,
        updatedAt: new Date().toISOString(),
        tuningAnswers: dmContainer.tuningParameters,
        tasks: dmContainer.tasks,
        routineVector: dmContainer.routineVector,
        sustainabilityScore: 95,
        optimizationSummary: `Imported routine by ${dmContainer.author.displayName || 'Reformer'}`,
      };

      await saveCustomProfile(newProfile);
      return newProfile;
    },
    [saveCustomProfile]
  );

  // 3. Compute the active custom profile
  const activeCustomProfile = useMemo(() => {
    if (!activeProfileId || activeProfileId === 'default') return null;
    return customProfiles.find((p) => p.id === activeProfileId) || null;
  }, [activeProfileId, customProfiles]);

  // 4. Compute default wrapped preset tasks (Standard Profession Routine)
  const defaultWrappedPresetTasks = useMemo(() => {
    if (!profileData?.isReformersEnrolled || baseTasksLoading || !presetTasks) {
      return presetTasks || {};
    }

    try {
      const allTasks: any[] = [];
      Object.keys(presetTasks || {}).forEach((cat) => {
        const catObj = presetTasks[cat];
        if (catObj && Array.isArray(catObj.tasks)) {
          catObj.tasks.forEach((task) => {
            allTasks.push({ ...task, category: cat });
          });
        }
      });

      if (allTasks.length === 0) {
        return presetTasks;
      }

      allTasks.sort((a, b) => (a.order || 0) - (b.order || 0));

      const wrappedTasks = wrapRoutineWithMOVERS(
        allTasks,
        profileData.profile,
        reformerPreference
      );

      const newPreset: Preset = {};
      (wrappedTasks || []).forEach((task, index) => {
        const category = task.category || 'Default';
        if (!newPreset[category]) {
          newPreset[category] = {
            color:
              categoryConfig[category]?.color ||
              categoryConfig['Default']?.color ||
              'bg-slate-800 text-white',
            tasks: [],
          };
        }
        const taskWithId = {
          ...task,
          id: (task as any).id || `movers-${task.name}-${index}`,
          order: index,
        } as UserPresetTask;

        newPreset[category].tasks.push(taskWithId);
      });

      const sortedPreset: Preset = {};
      Object.keys(newPreset)
        .sort((a, b) => (categoryConfig[a]?.order || 99) - (categoryConfig[b]?.order || 99))
        .forEach((key) => {
          sortedPreset[key] = newPreset[key];
        });

      return sortedPreset;
    } catch (err) {
      console.warn('Failed to wrap routine with MOVERS, falling back to original tasks:', err);
      return presetTasks;
    }
  }, [presetTasks, profileData, reformerPreference, baseTasksLoading]);

  // 5. Effective Preset Tasks (custom profile if active, else default)
  const effectivePresetTasks = useMemo(() => {
    if (activeCustomProfile) {
      return convertCustomProfileToPreset(activeCustomProfile);
    }
    return defaultWrappedPresetTasks;
  }, [activeCustomProfile, defaultWrappedPresetTasks]);

  const categoryTimeRanges = useMemo(() => {
    void clockTick;
    return computeCategoryTimeRanges(effectivePresetTasks, new Date());
  }, [effectivePresetTasks, clockTick]);

  const activeCategory = useMemo(() => {
    void clockTick;
    return computeActiveCategory(effectivePresetTasks, categoryTimeRanges, undefined, new Date());
  }, [effectivePresetTasks, categoryTimeRanges, clockTick]);

  // Update a preset task (supports active custom profile & fallback to base preset tasks)
  const updatePresetTask = useCallback(
    async (
      taskId: string,
      taskData: Partial<Omit<UserPresetTask, 'id' | 'order'>> & { category: string }
    ) => {
      if (activeCustomProfile) {
        let targetIndex = activeCustomProfile.tasks.findIndex((t) => t.id === taskId);

        if (targetIndex === -1 && taskId.startsWith('custom_')) {
          const parsed = parseInt(taskId.replace('custom_', ''), 10);
          if (!isNaN(parsed) && parsed >= 0 && parsed < activeCustomProfile.tasks.length) {
            targetIndex = parsed;
          }
        }

        if (targetIndex === -1) {
          targetIndex = activeCustomProfile.tasks.findIndex(
            (t) => t.id && (taskId.includes(t.id) || t.id.includes(taskId))
          );
        }

        if (targetIndex !== -1) {
          const targetTask = activeCustomProfile.tasks[targetIndex];
          const categoryChanged = taskData.category && taskData.category !== targetTask.category;

          const updatedTask: DMRoutineTaskBlock = {
            ...targetTask,
            id: targetTask.id || taskId || `task_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
            title:
              taskData.name !== undefined && taskData.name.trim() !== ''
                ? taskData.name.trim()
                : targetTask.title,
            durationMinutes:
              taskData.duration !== undefined
                ? Math.max(1, Number(taskData.duration))
                : targetTask.durationMinutes,
            icon: taskData.icon || targetTask.icon || 'Sparkles',
            category: taskData.category || targetTask.category,
          };

          const newTasks = [...activeCustomProfile.tasks];
          newTasks[targetIndex] = updatedTask;

          const finalTasks = categoryChanged ? sortCustomProfileTasks(newTasks) : newTasks;
          const recomputed = recomputeTaskStartTimes(finalTasks);

          const updatedProfile: CustomRoutineProfile = {
            ...activeCustomProfile,
            tasks: recomputed,
            updatedAt: new Date().toISOString(),
          };

          await saveCustomProfile(updatedProfile);
          return;
        }
      }

      await presetTasksData.updatePresetTask(taskId, taskData);
    },
    [activeCustomProfile, saveCustomProfile, presetTasksData]
  );

  // Add a preset task (supports active custom profile & fallback to base preset tasks)
  const addPresetTask = useCallback(
    async (
      taskData: Omit<UserPresetTask, 'id' | 'order'> & { category: string },
      profession?: string
    ) => {
      if (activeCustomProfile) {
        const newTask: DMRoutineTaskBlock = {
          id: `task_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
          title: taskData.name,
          startTime: '',
          durationMinutes: Math.max(1, Number(taskData.duration) || 15),
          category: taskData.category || 'Deep Focus: Morning Sprint',
          isMoversPillar: false,
          coinsReward: 10,
          icon: taskData.icon || 'Sparkles',
        };

        const newTasks = [...activeCustomProfile.tasks, newTask];
        const sorted = sortCustomProfileTasks(newTasks);
        const recomputed = recomputeTaskStartTimes(sorted);

        const updatedProfile: CustomRoutineProfile = {
          ...activeCustomProfile,
          tasks: recomputed,
          updatedAt: new Date().toISOString(),
        };

        await saveCustomProfile(updatedProfile);
        return;
      }

      const effectiveProf = (profession || profileData?.profile || 'General') as any;
      await presetTasksData.addPresetTask(taskData, effectiveProf);
    },
    [activeCustomProfile, saveCustomProfile, presetTasksData]
  );

  // Delete a preset task (supports active custom profile & fallback to base preset tasks)
  const deletePresetTask = useCallback(
    async (taskId: string) => {
      if (activeCustomProfile) {
        let taskFound = false;
        const remainingTasks = activeCustomProfile.tasks.filter((task, index) => {
          const isMatch =
            task.id === taskId ||
            taskId === `custom_${index}` ||
            (task.id && taskId.endsWith(task.id)) ||
            (taskId.startsWith('custom_') && parseInt(taskId.replace('custom_', ''), 10) === index);
          if (isMatch) {
            taskFound = true;
            return false;
          }
          return true;
        });

        if (taskFound) {
          const recomputed = recomputeTaskStartTimes(remainingTasks);
          const updatedProfile: CustomRoutineProfile = {
            ...activeCustomProfile,
            tasks: recomputed,
            updatedAt: new Date().toISOString(),
          };

          await saveCustomProfile(updatedProfile);
          return;
        }
      }

      await presetTasksData.deletePresetTask(taskId);
    },
    [activeCustomProfile, saveCustomProfile, presetTasksData]
  );

  // Custom profile tasks are always editable & deletable by the user
  const isDefaultTask = useCallback(
    (task: UserPresetTask) => {
      if (activeCustomProfile) {
        return false;
      }
      return presetTasksData.isDefaultTask(task);
    },
    [activeCustomProfile, presetTasksData]
  );

  return {
    ...presetTasksData,
    presetTasks: effectivePresetTasks,
    categoryTimeRanges,
    activeCategory,
    updatePresetTask,
    addPresetTask,
    deletePresetTask,
    isDefaultTask,
    // Multi-profile state and methods
    customProfiles,
    activeProfileId,
    activeCustomProfile,
    profilesLoading,
    saveCustomProfile,
    setActiveProfile,
    renameCustomProfile,
    duplicateCustomProfile,
    deleteCustomProfile,
    importDMProfile,
  };
}
