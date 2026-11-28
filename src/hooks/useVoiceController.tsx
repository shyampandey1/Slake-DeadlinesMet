"use client";

import React, { createContext, useContext, useState, useRef, useCallback, useEffect } from 'react';
import { useRouter, usePathname } from 'next/navigation';
import { VoiceIntentPayload, VoiceCommandRequest, VoiceAgentState } from '@/types/voice';
import { useAgentAudio } from '@/hooks/useAgentAudio';
import { useTasks, usePresetTasks } from '@/hooks/useFirestore';
import { useProfile } from '@/hooks/useProfile';
import { defaultRoutines, profileToRoutineMap } from '@/lib/routines';
import type { ProfileType } from '@/types';
import { useAuth } from '@/hooks/useAuth';
import { useActiveTimer } from '@/hooks/useActiveTimer';
import { useToast } from '@/hooks/use-toast';
import { getLocalDateString, getCachedDailyCoins, setCachedDailyCoins } from '@/lib/dailyCoins';
import { evaluateVoiceInterceptors } from '@/lib/voiceInterceptors';
import {
  matchLocalVoiceCommand,
  sanitizeSpeechTranscript,
  normalizeVoiceSpeech,
  assembleSpeechRecognitionResults,
  extractSpeechAlternatives,
  scoreTaskMatch,
  extractVoiceDuration,
  extractTaskQueryFromSpeech,
} from '@/config/voiceCommandDictionary';
import {
  evaluateSemanticGate,
  ensureDomainAnchorsInitialized,
  ensureIntentEmbeddingsInitialized,
  ensureCatalogEmbeddingsInitialized,
  searchCommandsAndTasksWithEmbeddingGemma,
  warmupSemanticGate,
  SEMANTIC_GATE_THRESHOLD,
  SEMANTIC_INTENT_THRESHOLD,
} from '@/lib/semanticGate';
import {
  findCatalogTaskByTitleOrUtterance,
  matchDailyLifeCatalogFuzzy,
  findBestCatalogMatches,
  DailyLifeTaskSpec,
} from '@/config/dailyLifeCatalog';
import {
  preloadEmbedder,
  getEmbedderStatus,
  onEmbedderStatusChange,
  type ModelLoadingStatus,
} from '@/lib/clientEmbedder';
import { openLogVectorDB } from '@/lib/logVectorStore';

export interface VoiceContextValue {
  // Visibility / HUD toggle state
  isOpen: boolean;
  setIsOpen: (open: boolean) => void;
  openAgentDM: () => void;
  closeAgentDM: () => void;
  toggleAgentDM: () => void;

  // Agent State
  agentState: VoiceAgentState;
  isListening: boolean;
  isThinking: boolean;
  isExecuting: boolean;
  isSpeaking: boolean;
  isProcessing: boolean;
  modelStatus: ModelLoadingStatus;
  isModelWarming: boolean;
  isModelReady: boolean;
  transcript: string;
  detectedIntent: VoiceIntentPayload | null;
  error: string | null;
  waveformAmplitudes: number[];
  waveformFrequencies: number[];
  candidateTasks: Array<{ name: string; duration?: number; category?: string; id?: string }>;

  // Controller Actions
  startListening: () => void;
  stopListening: () => void;
  cancelListening: () => void;
  executeIntent: (intent: VoiceIntentPayload) => Promise<void>;
  processTextCommand: (text: string) => Promise<boolean>;
  speakFeedback: (text: string) => void;
}

const VoiceContext = createContext<VoiceContextValue | null>(null);

export interface VoiceProviderProps {
  children: React.ReactNode;
  onActionComplete?: () => void;
  onStateChange?: (state: VoiceAgentState) => void;
}

export function VoiceProvider({ children, onActionComplete, onStateChange }: VoiceProviderProps) {
  const router = useRouter();
  const pathname = usePathname();
  const { user } = useAuth();
  const { addTask, tasks, toggleTaskCompletion } = useTasks();
  const { profileData } = useProfile();
  const { presetTasks } = usePresetTasks();
  const { startTimer, updateTimer, clearTimer, activeTimer, setFocusInterval } = useActiveTimer();
  const { toast } = useToast();

  // Consolidate all existing candidate tasks: active daily tasks + routine preset tasks + default template tasks
  const candidateTasks = React.useMemo(() => {
    const list: Array<{ name: string; duration?: number; category?: string; id?: string }> = [];
    const seen = new Set<string>();

    // 1. Active daily tasks for today
    for (const t of tasks || []) {
      if (!t?.name) continue;
      const key = t.name.toLowerCase().trim();
      if (!seen.has(key)) {
        seen.add(key);
        list.push({
          name: t.name,
          duration: t.duration || t.initialDuration || 15,
          category: t.category,
          id: t.id,
        });
      }
    }

    // 2. Preset tasks from user routine presets
    if (presetTasks) {
      for (const [catName, catObj] of Object.entries(presetTasks)) {
        if (catObj && Array.isArray(catObj.tasks)) {
          for (const pt of catObj.tasks) {
            if (!pt?.name) continue;
            const key = pt.name.toLowerCase().trim();
            if (!seen.has(key)) {
              seen.add(key);
              list.push({
                name: pt.name,
                duration: pt.duration || 15,
                category: pt.category || catName,
                id: pt.id,
              });
            }
          }
        }
      }
    }

    // 3. Default routine template tasks for user profile
    const effectiveProfile = (profileData?.profile || 'Entrepreneur') as ProfileType;
    const routineKey = profileToRoutineMap[effectiveProfile] || 'entrepreneurRoutine';
    const defTasks = defaultRoutines.routines[routineKey] || [];
    for (const dt of defTasks) {
      if (!dt?.name) continue;
      const key = dt.name.toLowerCase().trim();
      if (!seen.has(key)) {
        seen.add(key);
        list.push({
          name: dt.name,
          duration: dt.duration || 15,
          category: dt.category,
        });
      }
    }

    return list;
  }, [tasks, presetTasks, profileData?.profile]);

  // Agent DM floating HUD state: CLOSED by default; appears only when user touches voice icon
  const [isOpen, setIsOpenState] = useState<boolean>(false);
  const isOpenRef = useRef(false);
  const setIsOpen = useCallback((open: boolean) => {
    isOpenRef.current = open;
    setIsOpenState(open);
  }, []);

  const [modelStatus, setModelStatus] = useState<ModelLoadingStatus>(() => {
    return typeof window !== 'undefined' ? getEmbedderStatus() : 'idle';
  });

  useEffect(() => {
    const unsub = onEmbedderStatusChange((newStatus) => {
      setModelStatus(newStatus);
    });

    // Proactively load Rust/WASM engine, Web Worker EmbeddingGemma (idle-priority so initial navigation stays instant), IndexedDB vector store, and core routes
    warmupSemanticGate();
    preloadEmbedder('low').catch(() => {});
    openLogVectorDB().catch(() => {});

    const coreRoutes = ['/timer', '/history', '/logbook', '/routine', '/reformers', '/settings'];
    coreRoutes.forEach((route) => {
      try {
        routerRef.current?.prefetch(route);
      } catch {}
    });

    return () => {
      unsub();
    };
  }, []);

  const [agentState, setAgentStateInternal] = useState<VoiceAgentState>('IDLE');
  const [transcript, setTranscript] = useState('');
  const [detectedIntent, setDetectedIntent] = useState<VoiceIntentPayload | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [isProcessing, setIsProcessing] = useState<boolean>(false);
  const [waveformAmplitudes] = useState<number[]>(() => new Array(16).fill(0.3));
  // Neural Voice Engine & Audio-reactive Waveform
  const {
    speak: neuralSpeak,
    stopPlayback: stopNeuralPlayback,
    waveformFrequencies,
    ensureAudioContextRunning,
    startMicVisualizer,
    stopMicVisualizer,
  } = useAgentAudio();
  const neuralSpeakRef = useRef(neuralSpeak);
  useEffect(() => { neuralSpeakRef.current = neuralSpeak; }, [neuralSpeak]);
  const stopNeuralPlaybackRef = useRef(stopNeuralPlayback);
  useEffect(() => { stopNeuralPlaybackRef.current = stopNeuralPlayback; }, [stopNeuralPlayback]);
  const startMicVisualizerRef = useRef(startMicVisualizer);
  useEffect(() => { startMicVisualizerRef.current = startMicVisualizer; }, [startMicVisualizer]);
  const stopMicVisualizerRef = useRef(stopMicVisualizer);
  useEffect(() => { stopMicVisualizerRef.current = stopMicVisualizer; }, [stopMicVisualizer]);


  const addTaskRef = useRef(addTask);
  useEffect(() => { addTaskRef.current = addTask; }, [addTask]);

  const tasksRef = useRef(tasks);
  useEffect(() => { tasksRef.current = tasks; }, [tasks]);

  const candidateTasksRef = useRef(candidateTasks);
  useEffect(() => { candidateTasksRef.current = candidateTasks; }, [candidateTasks]);

  const toggleTaskCompletionRef = useRef(toggleTaskCompletion);
  useEffect(() => { toggleTaskCompletionRef.current = toggleTaskCompletion; }, [toggleTaskCompletion]);

  const setFocusIntervalRef = useRef(setFocusInterval);
  useEffect(() => { setFocusIntervalRef.current = setFocusInterval; }, [setFocusInterval]);

  const activeTimerRef = useRef(activeTimer);
  useEffect(() => { activeTimerRef.current = activeTimer; }, [activeTimer]);

  const userRef = useRef(user);
  useEffect(() => { userRef.current = user; }, [user]);

  const toastRef = useRef(toast);
  useEffect(() => { toastRef.current = toast; }, [toast]);

  const routerRef = useRef(router);
  useEffect(() => { routerRef.current = router; }, [router]);

  const pathnameRef = useRef(pathname);
  useEffect(() => { pathnameRef.current = pathname; }, [pathname]);

  const startTimerRef = useRef(startTimer);
  useEffect(() => { startTimerRef.current = startTimer; }, [startTimer]);

  const updateTimerRef = useRef(updateTimer);
  useEffect(() => { updateTimerRef.current = updateTimer; }, [updateTimer]);

  const clearTimerRef = useRef(clearTimer);
  useEffect(() => { clearTimerRef.current = clearTimer; }, [clearTimer]);

  const onActionCompleteRef = useRef(onActionComplete);
  useEffect(() => { onActionCompleteRef.current = onActionComplete; }, [onActionComplete]);

  const onStateChangeRef = useRef(onStateChange);
  useEffect(() => { onStateChangeRef.current = onStateChange; }, [onStateChange]);

  const transcriptRef = useRef('');
  const setTranscriptState = useCallback((val: string) => {
    transcriptRef.current = val;
    setTranscript(val);
  }, []);

  // Haptic pulse helper
  const triggerHaptic = useCallback((pattern: number | number[]) => {
    if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
      try {
        navigator.vibrate(pattern);
      } catch (e) {}
    }
  }, []);

  const setAgentState = useCallback((newState: VoiceAgentState) => {
    setAgentStateInternal(newState);
    onStateChangeRef.current?.(newState);
    if (newState === 'LISTENING') {
      triggerHaptic([50]);
    } else if (newState === 'THINKING') {
      triggerHaptic([30, 50, 30]);
    } else if (newState === 'EXECUTING' || newState === 'SPEAKING') {
      triggerHaptic([80]);
    }
  }, [triggerHaptic]);

  // Speech Recognition lifecycle tracking refs
  const recognitionRef = useRef<any>(null);
  const isListeningRef = useRef(false);
  const isStartingRef = useRef(false);
  const isProcessingRef = useRef(false);
  const silenceTimerRef = useRef<NodeJS.Timeout | null>(null);
  const alternativesRef = useRef<string[]>([]);

  // Neural Text-To-Speech with state updates & haptics
  const speakFeedback = useCallback(async (text: string) => {
    if (!text || !text.trim()) {
      setAgentState('IDLE');
      return;
    }

    setAgentState('SPEAKING');
    triggerHaptic([80]);

    try {
      await neuralSpeakRef.current(text, {
        voiceProfile: 'assistant_female',
        speed: 1.05,
      });
    } catch (err) {
      console.warn('[Agent DM] Speech playback error:', err);
    } finally {
      setAgentState('IDLE');
    }
  }, [setAgentState, triggerHaptic]);

  // Dispatch intent action
  const executeIntent = useCallback(
    async (intent: VoiceIntentPayload) => {
      setAgentState('EXECUTING');
      triggerHaptic([80]);

      try {
        if (intent.speechFeedback) {
          speakFeedback(intent.speechFeedback);
        }

        switch (intent.action) {
          case 'NAVIGATE': {
            if (intent.targetRoute) {
              if (intent.targetRoute === 'WINDOW_BACK') {
                if (typeof window !== 'undefined') {
                  window.history.back();
                }
              } else {
                const route = intent.targetRoute === '/analytics' ? '/logbook' : intent.targetRoute;
                routerRef.current.push(route);
              }
              setIsOpen(false);
            }
            break;
          }
          case 'TIMER_START':
          case 'TASK_CREATE': {
            const durationMins = intent.durationMinutes || (intent.durationSeconds ? intent.durationSeconds / 60 : 15);
            const durationSecs = intent.durationSeconds || Math.round(durationMins * 60);
            const taskName = intent.taskName || 'Focus Session';
            const category = (intent.category as any) || 'Productivity';
            const expectedEndTime = Date.now() + (durationSecs * 1000);

            // 1. Add to routine in background if user is logged in and task is not already in today's tasks
            const curUser = userRef.current;
            if (curUser?.uid) {
              const existing = tasksRef.current?.find(
                (t) => t.name.toLowerCase().trim() === taskName.toLowerCase().trim()
              );
              if (!existing) {
                addTaskRef.current({
                  name: taskName,
                  duration: Math.max(1, Math.round(durationMins)),
                  initialDuration: Math.max(1, Math.round(durationMins)),
                  completed: false,
                  category: category,
                }).catch(() => {});
              }
            }

            // 2. Start active background timer
            startTimerRef.current({
              taskName,
              initialDuration: durationMins,
              category,
              expectedEndTime,
            });

            // 3. Immediately close the Agent DM HUD so fullscreen is unobstructed
            setIsOpen(false);

            // 4. Navigate directly to fullscreen timer
            const params = new URLSearchParams();
            params.set('task', taskName);
            params.set('duration', durationMins.toString());
            if (intent.durationSeconds) {
              params.set('seconds', intent.durationSeconds.toString());
            }
            params.set('category', category);
            params.set('expectedEndTime', expectedEndTime.toString());
            params.set('forceRestart', 'true');
            params.set('autoStart', 'true');

            if (typeof window !== 'undefined') {
              window.dispatchEvent(
                new CustomEvent('slake-timer-voice-action', {
                  detail: {
                    action: 'TIMER_START',
                    taskName,
                    durationMins,
                    durationSecs,
                    category,
                    expectedEndTime,
                  },
                })
              );
            }

            routerRef.current.push(`/timer?${params.toString()}`);

            const durDisplay = durationSecs < 60 ? `${durationSecs}s` : durationMins === 1 ? '1m' : `${durationMins}m`;
            toastRef.current({
              title: 'Focus Session Started ⏱️',
              description: `${taskName} (${durDisplay}) started.`,
            });
            break;
          }
          case 'TIMER_PAUSE': {
            updateTimerRef.current({ isPaused: true });
            if (typeof window !== 'undefined') {
              window.dispatchEvent(new CustomEvent('slake-timer-voice-action', { detail: { action: 'TIMER_PAUSE' } }));
            }
            break;
          }
          case 'TIMER_RESUME': {
            updateTimerRef.current({ isPaused: false });
            if (typeof window !== 'undefined') {
              window.dispatchEvent(new CustomEvent('slake-timer-voice-action', { detail: { action: 'TIMER_RESUME' } }));
            }
            break;
          }
          case 'TIMER_STOP': {
            clearTimerRef.current();
            if (typeof window !== 'undefined') {
              window.dispatchEvent(new CustomEvent('slake-timer-voice-action', { detail: { action: 'TIMER_STOP' } }));
            }
            if (intent.actionType === 'ABORT') {
              toastRef.current({
                title: 'Timer Reset ⏱️',
                description: 'Active countdown discarded.',
              });
            } else {
              toastRef.current({
                title: 'Task Conquered! 🎉',
                description: 'Focus session completed and logged.',
              });
            }
            break;
          }
          case 'TIMER_RESTART': {
            const curTimer = activeTimerRef.current;
            if (curTimer) {
              const expectedEndTime = Date.now() + (curTimer.initialDuration * 60 * 1000);
              updateTimerRef.current({ isPaused: false, expectedEndTime });
            }
            if (typeof window !== 'undefined') {
              window.dispatchEvent(new CustomEvent('slake-timer-voice-action', { detail: { action: 'TIMER_RESTART' } }));
            }
            toastRef.current({
              title: 'Timer Restarted ⏱️',
              description: 'Session reset to start.',
            });
            break;
          }
          case 'TIMER_EXTEND': {
            const extendMins = intent.additionalMinutes || intent.durationMinutes || intent.extendMinutes || 5;
            const curTimer = activeTimerRef.current;
            if (curTimer) {
              const newInitial = curTimer.initialDuration + extendMins;
              const newExpected = curTimer.expectedEndTime + (extendMins * 60 * 1000);
              updateTimerRef.current({ initialDuration: newInitial, expectedEndTime: newExpected });
              toastRef.current({
                title: 'Timer Extended ⏱️',
                description: `Added ${extendMins} minutes to active session.`,
              });
            }
            break;
          }
          case 'TIMER_MULTIPLY': {
            const factor = intent.factor || 2;
            const curTimer = activeTimerRef.current;
            if (curTimer) {
              const newInitial = (curTimer.initialDuration || 15) * factor;
              let newExpected = curTimer.expectedEndTime;
              if (!curTimer.isPaused && curTimer.expectedEndTime) {
                const remainingMs = Math.max(0, curTimer.expectedEndTime - Date.now());
                newExpected = Date.now() + (remainingMs * factor);
              }
              const newPausedLeft = curTimer.timeLeftWhenPaused ? curTimer.timeLeftWhenPaused * factor : undefined;
              updateTimerRef.current({
                initialDuration: newInitial,
                expectedEndTime: newExpected,
                timeLeftWhenPaused: newPausedLeft,
              });
              if (typeof window !== 'undefined') {
                window.dispatchEvent(
                  new CustomEvent('slake-timer-voice-action', {
                    detail: { action: 'TIMER_MULTIPLY', factor },
                  })
                );
              }
              toastRef.current({
                title: 'Timer Multiplied ⏱️',
                description: `Session duration multiplied by ${factor}x.`,
              });
            } else {
              toastRef.current({
                title: 'No Active Timer',
                description: 'Start a focus timer before multiplying duration.',
              });
            }
            break;
          }
          case 'TIMER_REDUCE': {
            const reduceMins = intent.durationMinutes || 5;
            const curTimer = activeTimerRef.current;
            if (curTimer) {
              const newInitial = Math.max(1, curTimer.initialDuration - reduceMins);
              const newExpected = Math.max(Date.now(), curTimer.expectedEndTime - (reduceMins * 60 * 1000));
              updateTimerRef.current({ initialDuration: newInitial, expectedEndTime: newExpected });
              toastRef.current({
                title: 'Timer Reduced ⏱️',
                description: `Reduced by ${reduceMins} minutes.`,
              });
            }
            break;
          }
          case 'TIMER_SET_INTERVAL': {
            const interval = intent.durationMinutes !== undefined ? intent.durationMinutes : (intent.intervalMinutes || 10);
            setFocusIntervalRef.current(interval);
            if (typeof window !== 'undefined') {
              window.dispatchEvent(
                new CustomEvent('slake-timer-voice-action', {
                  detail: {
                    action: 'TIMER_SET_INTERVAL',
                    intervalMinutes: interval,
                    durationMinutes: interval,
                  },
                })
              );
            }
            toastRef.current({
              title: 'Interval Alerts Configured 🔔',
              description: interval === 0 ? 'Interval reminders disabled.' : `Alert every ${interval} minutes.`,
            });
            break;
          }
          case 'TIMER_SKIP': {
            if (typeof window !== 'undefined') {
              window.dispatchEvent(new CustomEvent('slake-timer-voice-action', { detail: { action: 'TIMER_SKIP' } }));
            }
            toastRef.current({
              title: 'Skipping Task ⏭️',
              description: 'Moving to the next routine task.',
            });
            break;
          }
          case 'ROUTINE_CONTROL': {
            if (intent.actionType === 'OPEN_TUNER_WIZARD') {
              if (pathnameRef.current !== '/routine') {
                routerRef.current.push('/routine?tune=true');
              }
              if (typeof window !== 'undefined') {
                window.dispatchEvent(new CustomEvent('slake-open-routine-tuner'));
              }
            } else if (intent.actionType === 'EXPORT_DM_FILE') {
              if (pathnameRef.current !== '/routine') {
                routerRef.current.push('/routine');
              }
              if (typeof window !== 'undefined') {
                window.dispatchEvent(new CustomEvent('slake-export-dm-file'));
              }
            } else if (intent.actionType === 'IMPORT_DM_FILE') {
              if (pathnameRef.current !== '/routine') {
                routerRef.current.push('/routine');
              }
              if (typeof window !== 'undefined') {
                window.dispatchEvent(new CustomEvent('slake-import-dm-file'));
              }
            } else if (intent.actionType === 'SHARE_ROUTINE_COMMUNITY') {
              if (pathnameRef.current !== '/routine') {
                routerRef.current.push('/routine');
              }
              if (typeof window !== 'undefined') {
                window.dispatchEvent(new CustomEvent('slake-share-routine-community'));
              }
            } else if (intent.actionType === 'WRAPPER_SMART_WEAVE') {
              if (typeof window !== 'undefined') {
                window.dispatchEvent(
                  new CustomEvent('slake-set-wrapper-mode', {
                    detail: { mode: 'smart_weave' },
                  })
                );
              }
            } else if (intent.targetRoute) {
              routerRef.current.push(intent.targetRoute);
            } else {
              routerRef.current.push('/routine');
            }
            toastRef.current({
              title: 'Routine Control',
              description: intent.speechFeedback,
            });
            break;
          }
          case 'ROUTINE_COMPLETE_TASK': {
            if (typeof window !== 'undefined') {
              window.dispatchEvent(
                new CustomEvent('slake-timer-voice-action', { detail: { action: 'ROUTINE_COMPLETE_TASK' } })
              );
            }
            const curTimer = activeTimerRef.current;
            if (curTimer?.taskName) {
              const existing = tasksRef.current.find(
                (t) => t.name.toLowerCase() === curTimer.taskName.toLowerCase() && !t.completed
              );
              if (existing) {
                await toggleTaskCompletionRef.current(existing.id);
              } else if (userRef.current?.uid) {
                await addTaskRef.current({
                  name: curTimer.taskName,
                  duration: curTimer.initialDuration || 15,
                  initialDuration: curTimer.initialDuration || 15,
                  completed: true,
                  category: (curTimer.category as any) || 'Productivity',
                  earnedCoins: 50,
                });
              }
              clearTimerRef.current();
              toastRef.current({
                title: 'Task Conquered! 🎉',
                description: `${curTimer.taskName} marked as completed. Session logged!`,
              });
            } else {
              const firstIncomplete = tasksRef.current.find((t) => !t.completed);
              if (firstIncomplete) {
                await toggleTaskCompletionRef.current(firstIncomplete.id);
              }
              toastRef.current({
                title: 'Routine Completed',
                description: intent.speechFeedback || 'Active task finished.',
              });
            }
            break;
          }
          case 'TASK_LOG_QUICK':
          case 'TASK_QUICK_LOG': {
            const curUser = userRef.current;
            const cat = intent.category || 'Hydration';
            let earnedCoins = intent.coinsAwarded ?? intent.earnedCoins ?? 15;
            if (intent.coinsAwarded === undefined && intent.earnedCoins === undefined) {
              if (cat === 'Productivity') earnedCoins = 50;
              else if (cat === 'Fitness') earnedCoins = 40;
              else if (cat === 'Meditation' || cat === 'Creativity') earnedCoins = 30;
            }
            const quickDur = intent.durationMinutes ?? 0;

            if (curUser?.uid) {
              await addTaskRef.current({
                name: intent.taskName || 'Quick Habit Log',
                duration: quickDur,
                completed: true,
                initialDuration: quickDur,
                category: cat as any,
                earnedCoins,
              });

              try {
                const todayStr = getLocalDateString();
                const { amount } = getCachedDailyCoins();
                setCachedDailyCoins(amount + earnedCoins, todayStr);
              } catch (e) {}

              toastRef.current({
                title: 'Habit Conquered! ✨',
                description: `+${earnedCoins} Slake Coins earned for ${intent.taskName || 'quick log'}!`,
              });
            } else {
              toastRef.current({
                title: 'Habit Logged',
                description: `Sign in to save ${intent.taskName || 'quick log'} and earn +${earnedCoins} Slake Coins.`,
              });
            }
            break;
          }
          case 'COOP_ACTION': {
            if (typeof window !== 'undefined') {
              window.dispatchEvent(
                new CustomEvent('slake-coop-voice-action', {
                  detail: {
                    actionType: intent.actionType,
                    coopAction: intent.coopAction,
                    durationMinutes: intent.durationMinutes,
                  },
                })
              );
            }
            if (intent.actionType === 'FIND_MATCH') {
              routerRef.current.push('/reformers?filter=partner_match');
            } else if (intent.actionType !== 'MUTE_COOP') {
              routerRef.current.push('/reformers');
            }
            toastRef.current({
              title: 'Co-op Reformers Hub',
              description: intent.speechFeedback,
            });
            break;
          }
          case 'REWARDS_ACTION':
          case 'REDEEM_TRIGGER': {
            routerRef.current.push('/rewards');
            toastRef.current({
              title: 'Achievement Center',
              description: intent.speechFeedback,
            });
            break;
          }
          case 'ANALYTICS_ACTION': {
            if (intent.actionType === 'SPEAK_INSIGHTS_SUMMARY') {
              if (pathnameRef.current !== '/logbook') {
                routerRef.current.push('/logbook');
              }
              if (typeof window !== 'undefined') {
                window.dispatchEvent(new CustomEvent('slake-read-insights'));
              }
              let summarySpeech = '';
              if (typeof window !== 'undefined') {
                try {
                  const cachedRaw = localStorage.getItem('deadlinesmet_cached_insights');
                  if (cachedRaw) {
                    const parsed = JSON.parse(cachedRaw);
                    const headline = parsed.headline || parsed.summary;
                    const suggestion = parsed.tacticalSuggestion || (parsed.tacticalRecommendations && parsed.tacticalRecommendations[0]) || (parsed.suggestions && parsed.suggestions[0]);
                    if (headline && suggestion) {
                      summarySpeech = `${headline}. Tactical advice: ${suggestion}`;
                    } else if (headline) {
                      summarySpeech = headline;
                    }
                  }
                } catch (e) {}
              }
              if (summarySpeech) {
                speakFeedback(summarySpeech);
              }
            } else {
              routerRef.current.push('/logbook');
            }
            toastRef.current({
              title: 'Productivity Analytics',
              description: intent.speechFeedback,
            });
            break;
          }
          case 'SENSOR_TOGGLE':
          case 'SENSOR_ENVIRONMENT_TOGGLE': {
            if (typeof window !== 'undefined') {
              window.dispatchEvent(
                new CustomEvent('slake-sensor-toggle', {
                  detail: {
                    actionType: intent.actionType,
                    sensorType: intent.sensorType,
                    sensorState: intent.sensorState,
                    ...intent,
                  },
                })
              );
            }
            toastRef.current({
              title: 'Sensory Environment',
              description: intent.speechFeedback,
            });
            break;
          }
          case 'SYSTEM_CONTROL': {
            if (intent.actionType === 'DISMISS') {
              setIsOpen(false);
            } else if (intent.actionType === 'THEME_TOGGLE') {
              if (typeof window !== 'undefined') {
                document.documentElement.classList.toggle('dark');
              }
            } else if (intent.actionType === 'SCROLL_DOWN') {
              if (typeof window !== 'undefined') {
                window.scrollBy({ top: 300, behavior: 'smooth' });
              }
            } else if (intent.actionType === 'SCROLL_UP') {
              if (typeof window !== 'undefined') {
                window.scrollTo({ top: 0, behavior: 'smooth' });
              }
            } else if (intent.actionType === 'FULLSCREEN_ENTER') {
              if (typeof document !== 'undefined') {
                if (!document.fullscreenElement && document.documentElement.requestFullscreen) {
                  document.documentElement.requestFullscreen().catch(() => {});
                }
              }
            } else if (intent.actionType === 'FULLSCREEN_EXIT') {
              if (typeof document !== 'undefined') {
                if (document.fullscreenElement && document.exitFullscreen) {
                  document.exitFullscreen().catch(() => {});
                }
              }
            } else if (intent.actionType === 'TOGGLE_ZEN_MODE') {
              if (typeof document !== 'undefined') {
                document.body.classList.toggle('zen-mode');
                window.dispatchEvent(new CustomEvent('slake-toggle-zen-mode'));
              }
            }
            toastRef.current({
              title: 'System Control',
              description: intent.speechFeedback || 'Command executed.',
            });
            break;
          }
          case 'MODAL_DISMISS': {
            setIsOpen(false);
            break;
          }
          default:
            break;
        }

        onActionCompleteRef.current?.();
      } catch (err: any) {
        console.error('[Agent DM] Failed to execute voice intent:', err);
        setError(err.message || 'Execution error');
        setAgentState('IDLE');
      }
    },
    [speakFeedback, triggerHaptic, setAgentState, setIsOpen]
  );

  const buildCatalogPayload = useCallback(
    (
      spec: DailyLifeTaskSpec,
      extractedDur: { durationMinutes?: number; durationSeconds?: number },
      confidence: number
    ): VoiceIntentPayload => {
      const hasDur =
        extractedDur.durationSeconds !== undefined || extractedDur.durationMinutes !== undefined;
      const finalMins =
        extractedDur.durationMinutes !== undefined ? extractedDur.durationMinutes : spec.durationMinutes;
      const finalSecs =
        extractedDur.durationSeconds !== undefined
          ? extractedDur.durationSeconds
          : finalMins !== undefined
          ? Math.round(finalMins * 60)
          : undefined;
      const durLabel =
        finalSecs && finalSecs < 60 ? `${finalSecs}s` : finalMins === 1 ? '1m' : `${finalMins}m`;

      const speechFeedback =
        hasDur && (spec.intent === 'TASK_CREATE' || spec.intent === 'TIMER_START')
          ? `Starting ${durLabel} ${spec.taskTitle}.`
          : spec.speechFeedback;

      return {
        taskId: spec.taskId,
        domainGroup: spec.domainGroup,
        action: spec.intent as any,
        actionType: spec.actionType,
        taskName:
          spec.intent === 'TASK_CREATE' || spec.intent === 'TASK_LOG_QUICK'
            ? spec.taskTitle
            : undefined,
        category: spec.category as any,
        durationMinutes: finalMins,
        durationSeconds: finalSecs,
        coinsAwarded: spec.coinsAwarded,
        earnedCoins: spec.coinsAwarded,
        extendMinutes: spec.actionType === 'EXTEND' ? finalMins : undefined,
        intervalMinutes: spec.actionType === 'SET_INTERVAL' ? finalMins : undefined,
        speechFeedback,
        confidence: Number(Math.min(0.99, confidence).toFixed(2)),
      };
    },
    []
  );

  // Ranks multiple SpeechRecognition hypotheses and chooses the cleanest in-domain transcript
  const selectBestTranscriptHypothesis = useCallback((primary: string, alternatives: string[]): string => {
    const pool = [primary, ...alternatives].filter((s) => s && s.trim());
    if (pool.length <= 1) return primary;

    let bestText = primary;
    let bestRank = -1;

    for (let i = 0; i < pool.length; i++) {
      const candidate = sanitizeSpeechTranscript(pool[i]);
      if (!candidate) continue;
      let rank = i === 0 ? 0.05 : 0; // slight tie-break for primary hypothesis

      if (matchLocalVoiceCommand(candidate)) {
        rank += 1.0;
      } else {
        const fuzzyCat = matchDailyLifeCatalogFuzzy(candidate, { minScore: 0.52 });
        if (fuzzyCat) rank += 0.5 + fuzzyCat.score * 0.4;

        for (const t of candidateTasksRef.current || []) {
          const s = scoreTaskMatch(candidate, t.name);
          if (s > 0.5) rank = Math.max(rank, 0.5 + s * 0.35);
        }
      }

      if (rank > bestRank) {
        bestRank = rank;
        bestText = candidate;
      }
    }

    return bestText;
  }, []);

  // Three-Tier Voice Intent Resolution Pipeline with EmbeddingGemma & JEV Catalog Grounding
  const processTranscript = useCallback(
    async (finalTranscript: string): Promise<boolean> => {
      const clean = sanitizeSpeechTranscript(finalTranscript);
      if (!clean) {
        setAgentState('IDLE');
        setIsProcessing(false);
        isProcessingRef.current = false;
        return false;
      }

      // Update displayed transcript with sanitized text so HUD never shows stuttered ASR fragments
      setTranscriptState(clean);
      setAgentState('THINKING');
      setIsProcessing(true);
      isProcessingRef.current = true;
      triggerHaptic([30, 50, 30]);

      try {
        const norm = normalizeVoiceSpeech(clean);
        const extractedDur = extractVoiceDuration(norm);
        const hasDuration =
          extractedDur.durationSeconds !== undefined || extractedDur.durationMinutes !== undefined;
        const isIntentionalStart =
          /^(?:drink|make|do|start|begin|take|perform|set|have|get|run|launch|work\s+on|focus\s+on|let'?s)\b/i.test(
            norm
          );

        // --- TIER 1A: Zero-Mutation Conversational Interceptors (Weather, Time, Identity, Timer, Progress, Coins) ---
        const curActiveTimer = activeTimerRef.current;
        const curTasks = tasksRef.current || [];
        const streakVal = (profileData as any)?.streak?.currentStreak || (profileData as any)?.streak?.highestStreak || (profileData as any)?.streak || 0;
        const { amount: coinBalance } = getCachedDailyCoins();

        const intercepted = evaluateVoiceInterceptors(clean, {
          activeTimer: curActiveTimer,
          tasks: curTasks,
          streak: typeof streakVal === 'number' ? streakVal : 0,
          coins: typeof coinBalance === 'number' ? coinBalance : 0,
        });
        if (intercepted.intercepted && intercepted.speechResponse) {
          setDetectedIntent({
            action: 'SYSTEM_CONTROL',
            actionType: intercepted.interceptorType,
            speechFeedback: intercepted.speechResponse,
            confidence: 1.0,
          });
          await speakFeedback(intercepted.speechResponse);
          return true;
        }

        // --- TIER 1B: Local Zero-Latency Dictionary & Regex Match (0ms network roundtrip) ---
        const localMatch = matchLocalVoiceCommand(clean);
        if (localMatch) {
          setDetectedIntent(localMatch);
          await executeIntent(localMatch);
          return true;
        }

        // --- TIER 1C: Fuzzy/Phonetic Match across User Routine AND 155-Item Daily Life Catalog ---
        const existingCandidates = candidateTasksRef.current || [];
        let bestCandidate: { name: string; duration?: number; category?: string } | null = null;
        let bestScore = 0;
        let runnerUpScore = 0;

        for (const candidate of existingCandidates) {
          const s = scoreTaskMatch(norm, candidate.name);
          if (s > bestScore) {
            runnerUpScore = bestScore;
            bestScore = s;
            bestCandidate = candidate;
          } else if (s > runnerUpScore) {
            runnerUpScore = s;
          }
        }

        const candidateThreshold = isIntentionalStart ? 0.42 : 0.50;
        const userQualified =
          bestCandidate !== null &&
          bestScore >= candidateThreshold &&
          (bestScore >= 0.65 || bestScore - runnerUpScore >= 0.08);

        const catalogFuzzy = matchDailyLifeCatalogFuzzy(norm, {
          tasksOnly: false,
          hasDuration,
          isImperativeStart: isIntentionalStart,
          minScore: 0.54,
        });

        if (catalogFuzzy && (!userQualified || catalogFuzzy.score >= bestScore)) {
          const catalogIntent = buildCatalogPayload(
            catalogFuzzy.item,
            extractedDur,
            Math.max(0.86, catalogFuzzy.score)
          );
          setDetectedIntent(catalogIntent);
          await executeIntent(catalogIntent);
          return true;
        }

        if (userQualified && bestCandidate) {
          const finalMins = extractedDur.durationMinutes || bestCandidate.duration || 15;
          const finalSecs = extractedDur.durationSeconds || Math.round(finalMins * 60);
          const durDisplay = finalSecs < 60 ? `${finalSecs}s` : `${finalMins}m`;

          const candidateIntent: VoiceIntentPayload = {
            action: 'TASK_CREATE',
            taskName: bestCandidate.name,
            category: (bestCandidate.category as any) || 'Productivity',
            durationMinutes: finalMins,
            durationSeconds: finalSecs,
            speechFeedback: `Starting ${durDisplay} ${bestCandidate.name}.`,
            confidence: Number(bestScore.toFixed(2)),
          };

          setDetectedIntent(candidateIntent);
          await executeIntent(candidateIntent);
          return true;
        }

        // --- TIER 1D: Prefix-Stripped Catalog Check (Never invents non-existent tasks!) ---
        const genericStartMatch = norm.match(/^(?:start|begin|do|run|launch|work\s+on|focus\s+on)\s+(.+)$/i);
        if (genericStartMatch && genericStartMatch[1]) {
          const rawName = extractTaskQueryFromSpeech(norm);
          if (rawName && rawName.length >= 2) {
            const catalogMatch =
              findCatalogTaskByTitleOrUtterance(rawName) ||
              matchDailyLifeCatalogFuzzy(rawName, {
                tasksOnly: false,
                hasDuration,
                isImperativeStart: true,
                minScore: 0.52,
              })?.item;

            if (catalogMatch) {
              const catalogIntent = buildCatalogPayload(catalogMatch, extractedDur, 0.92);
              setDetectedIntent(catalogIntent);
              await executeIntent(catalogIntent);
              return true;
            }
          }
        }

        // --- TIER 2: Client-Side EmbeddingGemma Semantic Gate & 155-Task Catalog Index ---
        const gateResult = await evaluateSemanticGate(clean, existingCandidates);

        // Direct Execution Gate (EmbeddingGemma resolved an existing catalog or routine task)
        if (gateResult.resolvedIntent && (gateResult.resolvedIntent.confidence || 0) >= SEMANTIC_INTENT_THRESHOLD) {
          setDetectedIntent(gateResult.resolvedIntent);
          await executeIntent(gateResult.resolvedIntent);
          return true;
        }

        // Check if matched user routine or catalog task with >= AutoExecMinMatch 0.68 similarity
        const taskMatches = await searchCommandsAndTasksWithEmbeddingGemma(
          clean,
          existingCandidates,
          3,
          SEMANTIC_INTENT_THRESHOLD
        );
        if (taskMatches.length > 0 && taskMatches[0].similarity >= SEMANTIC_INTENT_THRESHOLD) {
          const matchedIntent = taskMatches[0].intent;
          setDetectedIntent(matchedIntent);
          await executeIntent(matchedIntent);
          return true;
        }

        // Strict OOD Rejection when neither EmbeddingGemma nor fuzzy catalog found any plausible candidate
        const hasPlausibleCandidates =
          (gateResult.topCatalogCandidates && gateResult.topCatalogCandidates.length > 0) ||
          findBestCatalogMatches(norm, { limit: 1 }).length > 0;

        if (!gateResult.passed && !hasPlausibleCandidates) {
          triggerHaptic([40, 60, 40]);
          const rejectionSpeech = "I couldn't match that to a task in your routine or catalog.";
          setDetectedIntent({
            action: 'SYSTEM_CONTROL',
            actionType: 'OUT_OF_DOMAIN',
            speechFeedback: rejectionSpeech,
            confidence: 0,
          });
          await speakFeedback(rejectionSpeech);
          return false;
        }

        // Offline Tier 3 bypass: resolve purely from EmbeddingGemma / fuzzy catalog without network roundtrip
        if (typeof navigator !== 'undefined' && !navigator.onLine) {
          if (gateResult.resolvedIntent) {
            setDetectedIntent(gateResult.resolvedIntent);
            await executeIntent(gateResult.resolvedIntent);
            return true;
          }
          const bestOfflineFuzzy = findBestCatalogMatches(norm, {
            hasDuration,
            isImperativeStart: isIntentionalStart,
            limit: 1,
          })[0];
          if (bestOfflineFuzzy && bestOfflineFuzzy.score >= 0.48 && bestOfflineFuzzy.matchedContentTokens >= 1) {
            const offlineIntent = buildCatalogPayload(
              bestOfflineFuzzy.item,
              extractedDur,
              Math.max(0.80, bestOfflineFuzzy.score)
            );
            setDetectedIntent(offlineIntent);
            await executeIntent(offlineIntent);
            return true;
          }
          triggerHaptic([40, 60, 40]);
          await speakFeedback("Couldn't match that offline. Type or tap any task in Agent DM.");
          return false;
        }

        // --- TIER 3: JEV SystemOne Catalog Selection (picks best taskId from shortlist; never invents raw tasks) ---
        const curTimer = activeTimerRef.current;
        const payload: VoiceCommandRequest = {
          transcript: clean,
          matchedDomain: gateResult.domain,
          currentRoute: pathnameRef.current,
          activeTimerState: curTimer
            ? {
                isRunning: !curTimer.isPaused,
                isPaused: curTimer.isPaused,
                taskName: curTimer.taskName,
              }
            : undefined,
          existingTasks: existingCandidates.map((t) => ({
            name: t.name,
            duration: t.duration,
            category: t.category,
          })),
          semanticCandidates: gateResult.topCatalogCandidates || [],
        };

        const res = await fetch('/api/voice/intent', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
        });

        if (!res.ok) {
          throw new Error(`Failed to parse voice command (${res.status})`);
        }

        const data: VoiceIntentPayload = await res.json();
        setDetectedIntent(data);

        if (data.actionType === 'NO_TASK_MATCH' || (data.confidence || 0) < 0.50) {
          triggerHaptic([40, 60, 40]);
          await speakFeedback(
            data.speechFeedback || "I couldn't match that to a task. Try picking one from Agent DM."
          );
          return false;
        }

        if ((data.confidence || 0) >= 0.78) {
          await executeIntent(data);
          return true;
        } else if (gateResult.resolvedIntent) {
          setDetectedIntent(gateResult.resolvedIntent);
          await executeIntent(gateResult.resolvedIntent);
          return true;
        } else {
          triggerHaptic([40, 60, 40]);
          await speakFeedback("I couldn't match that to a task in your catalog or routine.");
          return false;
        }
      } catch (err: any) {
        console.error('[Agent DM] Voice processing error:', err);
        setError('Could not process speech. Try again.');
        setAgentState('IDLE');
        return false;
      } finally {
        setIsProcessing(false);
        isProcessingRef.current = false;
      }
    },
    [triggerHaptic, executeIntent, speakFeedback, setAgentState, setTranscriptState, buildCatalogPayload]
  );

  // Stop listening gracefully and finalize transcript
  const stopListening = useCallback(() => {
    stopMicVisualizerRef.current?.();
    if (silenceTimerRef.current) {
      clearTimeout(silenceTimerRef.current);
      silenceTimerRef.current = null;
    }

    isListeningRef.current = false;
    isStartingRef.current = false;

    if (recognitionRef.current) {
      try {
        recognitionRef.current.stop();
      } catch (e) {}
    }

    const currentText = sanitizeSpeechTranscript(transcriptRef.current);
    const chosenText = currentText
      ? selectBestTranscriptHypothesis(currentText, alternativesRef.current)
      : '';
    alternativesRef.current = [];
    if (chosenText) {
      processTranscript(chosenText);
    } else {
      setAgentState('IDLE');
    }
  }, [processTranscript, selectBestTranscriptHypothesis, setAgentState]);

  // Start Speech Recognition with full state guarding
  const startListening = useCallback(() => {
    // Immediately stop any active TTS playback or native speech synthesis
    stopNeuralPlaybackRef.current?.();
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      try {
        window.speechSynthesis.cancel();
      } catch (e) {}
    }

    // Guard against duplicate start calls
    if (isStartingRef.current || isListeningRef.current) {
      return;
    }

    setError(null);
    setTranscriptState('');
    setDetectedIntent(null);
    isProcessingRef.current = false;

    if (typeof window === 'undefined') return;

    const SpeechRecognition =
      (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;

    if (!SpeechRecognition) {
      const msg = 'Speech recognition is not supported in this browser. Please use Chrome or Edge.';
      setError(msg);
      toastRef.current({
        variant: 'destructive',
        title: 'Voice Control Unavailable',
        description: msg,
      });
      return;
    }

    stopNeuralPlaybackRef.current?.();
    ensureAudioContextRunning();
    try {
      // Abort any old recognition instance cleanly
      if (recognitionRef.current) {
        try {
          recognitionRef.current.onstart = null;
          recognitionRef.current.onresult = null;
          recognitionRef.current.onerror = null;
          recognitionRef.current.onend = null;
          recognitionRef.current.abort();
        } catch (e) {}
        recognitionRef.current = null;
      }

      isStartingRef.current = true;
      alternativesRef.current = [];
      const recognition = new SpeechRecognition();
      recognition.continuous = false;
      recognition.interimResults = true;
      recognition.maxAlternatives = 5;
      recognition.lang = 'en-US';

      recognition.onstart = () => {
        isStartingRef.current = false;
        isListeningRef.current = true;
        setAgentState('LISTENING');
        triggerHaptic([50]);
        startMicVisualizerRef.current?.();
      };

      recognition.onresult = (event: any) => {
        const alts = extractSpeechAlternatives(event.results, 5);
        alternativesRef.current = alts;
        const full = alts[0] || assembleSpeechRecognitionResults(event.results);
        setTranscriptState(full);

        if (silenceTimerRef.current) {
          clearTimeout(silenceTimerRef.current);
          silenceTimerRef.current = null;
        }

        const isFinal = Array.from(event.results).some((r: any) => r.isFinal);
        if (isFinal && full.trim()) {
          isProcessingRef.current = true;
          stopListening();
          return;
        }

        // Auto-finalize after 1250ms of silence once speech has been heard (avoids clipping trailing words on mobile)
        if (full.trim()) {
          silenceTimerRef.current = setTimeout(() => {
            if (isListeningRef.current && transcriptRef.current.trim()) {
              isProcessingRef.current = true;
              stopListening();
            }
          }, 1250);
        }
      };

      recognition.onerror = (event: any) => {
        stopMicVisualizerRef.current?.();
        console.warn('[Agent DM] Speech recognition event error:', event.error);
        isStartingRef.current = false;

        // 'no-speech' is normal silence timeout, not an unrecoverable failure
        if (event.error === 'no-speech') {
          return;
        }

        // 'aborted' is triggered when stop/cancel was called
        if (event.error === 'aborted') {
          return;
        }

        isListeningRef.current = false;
        if (event.error === 'not-allowed' || event.error === 'service-not-allowed') {
          setError('Microphone permission was denied. Please allow microphone access.');
        } else if (event.error === 'network') {
          setError(
            typeof navigator !== 'undefined' && !navigator.onLine
              ? 'Voice input needs internet or an offline speech pack — type or tap any task below.'
              : 'Network issue with speech recognition service.'
          );
        } else {
          setError(`Voice recognition error: ${event.error}`);
        }
        setAgentState('IDLE');
      };

      recognition.onend = () => {
        stopMicVisualizerRef.current?.();
        isStartingRef.current = false;
        const cleanFinal = sanitizeSpeechTranscript(transcriptRef.current);
        if (cleanFinal && !isProcessingRef.current) {
          const chosenFinal = selectBestTranscriptHypothesis(cleanFinal, alternativesRef.current);
          alternativesRef.current = [];
          isProcessingRef.current = true;
          isListeningRef.current = false;
          processTranscript(chosenFinal);
        } else {
          alternativesRef.current = [];
          isListeningRef.current = false;
          if (!isProcessingRef.current) {
            setAgentState('IDLE');
          }
        }
      };

      recognitionRef.current = recognition;
      recognition.start();
    } catch (err: any) {
      console.error('[Agent DM] Error starting speech recognition:', err);
      isStartingRef.current = false;
      isListeningRef.current = false;
      setError(err.message || 'Error starting microphone.');
      setAgentState('IDLE');
    }
  }, [triggerHaptic, processTranscript, selectBestTranscriptHypothesis, stopListening, setAgentState, setTranscriptState, ensureAudioContextRunning]);

  // Cancel listening and reset transcript
  const cancelListening = useCallback(() => {
    stopMicVisualizerRef.current?.();
    if (silenceTimerRef.current) {
      clearTimeout(silenceTimerRef.current);
      silenceTimerRef.current = null;
    }

    isListeningRef.current = false;
    isStartingRef.current = false;
    isProcessingRef.current = false;

    stopNeuralPlaybackRef.current?.();
    if (recognitionRef.current) {
      try {
        recognitionRef.current.abort();
      } catch (e) {}
    }

    setTranscriptState('');
    setDetectedIntent(null);
    setAgentState('IDLE');
  }, [setAgentState, setTranscriptState]);

  // High-level toggle methods
  const openAgentDM = useCallback(() => {
    setIsOpen(true);
    warmupSemanticGate();
    preloadEmbedder('high').catch(() => {});
    ensureDomainAnchorsInitialized().catch(() => {});
    ensureCatalogEmbeddingsInitialized().catch(() => {});
    ensureIntentEmbeddingsInitialized().catch(() => {});
    // Short tick to allow UI to mount before mic stream initialization
    setTimeout(() => {
      startListening();
    }, 100);
  }, [setIsOpen, startListening]);

  const closeAgentDM = useCallback(() => {
    cancelListening();
    setIsOpen(false);
  }, [cancelListening, setIsOpen]);

  const toggleAgentDM = useCallback(() => {
    if (isOpenRef.current) {
      closeAgentDM();
    } else {
      openAgentDM();
    }
  }, [openAgentDM, closeAgentDM]);

  useEffect(() => {
    return () => {
      if (silenceTimerRef.current) {
        clearTimeout(silenceTimerRef.current);
      }
      if (recognitionRef.current) {
        try {
          recognitionRef.current.abort();
        } catch (e) {}
      }
    };
  }, []);

  const value: VoiceContextValue = {
    isOpen,
    setIsOpen,
    openAgentDM,
    closeAgentDM,
    toggleAgentDM,
    agentState,
    isListening: agentState === 'LISTENING',
    isThinking: agentState === 'THINKING',
    isExecuting: agentState === 'EXECUTING',
    isSpeaking: agentState === 'SPEAKING',
    isProcessing,
    modelStatus,
    isModelWarming: modelStatus === 'loading',
    isModelReady: modelStatus === 'ready' || modelStatus === 'fallback',
    transcript,
    detectedIntent,
    error,
    waveformAmplitudes,
    waveformFrequencies,
    candidateTasks,
    startListening,
    stopListening,
    cancelListening,
    executeIntent,
    processTextCommand: processTranscript,
    speakFeedback,
  };

  return <VoiceContext.Provider value={value}>{children}</VoiceContext.Provider>;
}

// Hook consumers
export function useVoiceController(props?: { onActionComplete?: () => void; onStateChange?: (state: VoiceAgentState) => void } | (() => void)) {
  const context = useContext(VoiceContext);
  if (!context) {
    throw new Error('useVoiceController must be used within a VoiceProvider');
  }
  return context;
}

export function useVoiceContext() {
  const context = useContext(VoiceContext);
  if (!context) {
    throw new Error('useVoiceContext must be used within a VoiceProvider');
  }
  return context;
}
