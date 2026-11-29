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
  buildUserTaskTimerIntent,
} from '@/config/voiceCommandDictionary';
import {
  evaluateSemanticGate,
  ensureDomainAnchorsInitialized,
  ensureIntentEmbeddingsInitialized,
  ensureCatalogEmbeddingsInitialized,
  searchCommandsAndTasksWithEmbeddingGemma,
  warmupSemanticGate,
  SEMANTIC_INTENT_THRESHOLD,
} from '@/lib/semanticGate';
import {
  findCatalogTaskByTitleOrUtterance,
  matchDailyLifeCatalogFuzzy,
  findBestCatalogMatches,
  buildCatalogIntentPayload,
} from '@/config/dailyLifeCatalog';
import {
  preloadEmbedder,
  getEmbedderStatus,
  onEmbedderStatusChange,
  type ModelLoadingStatus,
} from '@/lib/clientEmbedder';
import { openLogVectorDB } from '@/lib/logVectorStore';

export interface VoiceContextValue {
  isOpen: boolean;
  setIsOpen: (open: boolean) => void;
  openAgentDM: () => void;
  closeAgentDM: () => void;
  toggleAgentDM: () => void;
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

function dispatchWindowEvent(name: string, detail?: Record<string, any>) {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(detail ? new CustomEvent(name, { detail }) : new CustomEvent(name));
  }
}

function triggerHaptic(pattern: number | number[]) {
  if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
    try {
      navigator.vibrate(pattern);
    } catch {}
  }
}

const ROUTINE_ACTION_EVENTS: Record<string, [string, string?]> = {
  OPEN_TUNER_WIZARD: ['slake-open-routine-tuner', '/routine?tune=true'],
  EXPORT_DM_FILE: ['slake-export-dm-file'],
  IMPORT_DM_FILE: ['slake-import-dm-file'],
  SHARE_ROUTINE_COMMUNITY: ['slake-share-routine-community'],
};

const QUICK_COIN_BY_CATEGORY: Record<string, number> = {
  Productivity: 50,
  Fitness: 40,
  Meditation: 30,
  Creativity: 30,
};

export function VoiceProvider({ children, onActionComplete, onStateChange }: VoiceProviderProps) {
  const router = useRouter();
  const pathname = usePathname();
  const { user } = useAuth();
  const { addTask, tasks, toggleTaskCompletion } = useTasks();
  const { profileData } = useProfile();
  const { presetTasks } = usePresetTasks();
  const { startTimer, updateTimer, clearTimer, activeTimer, setFocusInterval } = useActiveTimer();
  const { toast } = useToast();

  const candidateTasks = React.useMemo(() => {
    const list: Array<{ name: string; duration?: number; category?: string; id?: string }> = [];
    const seen = new Set<string>();
    const addCandidate = (name?: string, duration?: number, category?: string, id?: string) => {
      if (!name) return;
      const key = name.toLowerCase().trim();
      if (seen.has(key)) return;
      seen.add(key);
      list.push({ name, duration: duration || 15, category, id });
    };

    for (const t of tasks || []) addCandidate(t?.name, t?.duration || t?.initialDuration, t?.category, t?.id);
    if (presetTasks) {
      for (const [catName, catObj] of Object.entries(presetTasks)) {
        for (const pt of catObj?.tasks || []) addCandidate(pt?.name, pt?.duration, pt?.category || catName, pt?.id);
      }
    }
    const effectiveProfile = (profileData?.profile || 'Entrepreneur') as ProfileType;
    const defTasks = defaultRoutines.routines[profileToRoutineMap[effectiveProfile] || 'entrepreneurRoutine'] || [];
    for (const dt of defTasks) addCandidate(dt?.name, dt?.duration, dt?.category);

    return list;
  }, [tasks, presetTasks, profileData?.profile]);

  const [isOpen, setIsOpenState] = useState(false);
  const isOpenRef = useRef(false);
  const setIsOpen = useCallback((open: boolean) => {
    isOpenRef.current = open;
    setIsOpenState(open);
  }, []);

  const [modelStatus, setModelStatus] = useState<ModelLoadingStatus>(() =>
    typeof window !== 'undefined' ? getEmbedderStatus() : 'idle'
  );
  const [agentState, setAgentStateInternal] = useState<VoiceAgentState>('IDLE');
  const [transcript, setTranscript] = useState('');
  const [detectedIntent, setDetectedIntent] = useState<VoiceIntentPayload | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [isProcessing, setIsProcessing] = useState(false);
  const [waveformAmplitudes] = useState<number[]>(() => new Array(16).fill(0.3));

  const {
    speak: neuralSpeak,
    stopPlayback: stopNeuralPlayback,
    waveformFrequencies,
    ensureAudioContextRunning,
    startMicVisualizer,
    stopMicVisualizer,
  } = useAgentAudio();

  const refs = useRef({
    neuralSpeak,
    stopNeuralPlayback,
    startMicVisualizer,
    stopMicVisualizer,
    addTask,
    tasks,
    candidateTasks,
    toggleTaskCompletion,
    setFocusInterval,
    activeTimer,
    user,
    profileData,
    toast,
    router,
    pathname,
    startTimer,
    updateTimer,
    clearTimer,
    onActionComplete,
    onStateChange,
  });
  // Always keep refs current without re-subscribing effects
  Object.assign(refs.current, {
    neuralSpeak, stopNeuralPlayback, startMicVisualizer, stopMicVisualizer,
    addTask, tasks, candidateTasks, toggleTaskCompletion, setFocusInterval,
    activeTimer, user, profileData, toast, router, pathname,
    startTimer, updateTimer, clearTimer, onActionComplete, onStateChange,
  });

  useEffect(() => {
    const unsub = onEmbedderStatusChange(setModelStatus);
    warmupSemanticGate();
    preloadEmbedder('low').catch(() => {});
    openLogVectorDB().catch(() => {});
    ['/timer', '/history', '/logbook', '/routine', '/reformers', '/settings'].forEach((r) => {
      try {
        refs.current.router?.prefetch(r);
      } catch {}
    });
    return unsub;
  }, []);

  const transcriptRef = useRef('');
  const setTranscriptState = useCallback((val: string) => {
    transcriptRef.current = val;
    setTranscript(val);
  }, []);

  const setAgentState = useCallback((newState: VoiceAgentState) => {
    setAgentStateInternal(newState);
    refs.current.onStateChange?.(newState);
    if (newState === 'LISTENING') triggerHaptic([50]);
    else if (newState === 'THINKING') triggerHaptic([30, 50, 30]);
    else if (newState === 'EXECUTING' || newState === 'SPEAKING') triggerHaptic([80]);
  }, []);

  const recognitionRef = useRef<any>(null);
  const isListeningRef = useRef(false);
  const isStartingRef = useRef(false);
  const isProcessingRef = useRef(false);
  const silenceTimerRef = useRef<NodeJS.Timeout | null>(null);
  const alternativesRef = useRef<string[]>([]);

  const speakFeedback = useCallback(
    async (text: string) => {
      if (!text?.trim()) {
        setAgentState('IDLE');
        return;
      }
      setAgentState('SPEAKING');
      triggerHaptic([80]);
      try {
        await refs.current.neuralSpeak(text, { voiceProfile: 'assistant_female', speed: 1.05 });
      } catch (err) {
        console.warn('[Agent DM] Speech playback error:', err);
      } finally {
        setAgentState('IDLE');
      }
    },
    [setAgentState]
  );

  const executeIntent = useCallback(
    async (intent: VoiceIntentPayload) => {
      setAgentState('EXECUTING');
      triggerHaptic([80]);
      const r = refs.current;

      try {
        if (intent.speechFeedback) speakFeedback(intent.speechFeedback);

        switch (intent.action) {
          case 'NAVIGATE': {
            if (intent.targetRoute) {
              if (intent.targetRoute === 'WINDOW_BACK') {
                if (typeof window !== 'undefined') window.history.back();
              } else {
                r.router.push(intent.targetRoute === '/analytics' ? '/logbook' : intent.targetRoute);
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
            const expectedEndTime = Date.now() + durationSecs * 1000;

            if (r.user?.uid && !r.tasks?.some((t) => t.name.toLowerCase().trim() === taskName.toLowerCase().trim())) {
              r.addTask({
                name: taskName,
                duration: Math.max(1, Math.round(durationMins)),
                initialDuration: Math.max(1, Math.round(durationMins)),
                completed: false,
                category,
              }).catch(() => {});
            }

            r.startTimer({ taskName, initialDuration: durationMins, category, expectedEndTime });
            setIsOpen(false);

            const params = new URLSearchParams({
              task: taskName,
              duration: durationMins.toString(),
              category,
              expectedEndTime: expectedEndTime.toString(),
              forceRestart: 'true',
              autoStart: 'true',
            });
            if (intent.durationSeconds) params.set('seconds', intent.durationSeconds.toString());

            dispatchWindowEvent('slake-timer-voice-action', {
              action: 'TIMER_START',
              taskName,
              durationMins,
              durationSecs,
              category,
              expectedEndTime,
            });
            r.router.push(`/timer?${params.toString()}`);

            const durDisplay = durationSecs < 60 ? `${durationSecs}s` : `${durationMins}m`;
            r.toast({ title: 'Focus Session Started ⏱️', description: `${taskName} (${durDisplay}) started.` });
            break;
          }
          case 'TIMER_PAUSE':
          case 'TIMER_RESUME': {
            r.updateTimer({ isPaused: intent.action === 'TIMER_PAUSE' });
            dispatchWindowEvent('slake-timer-voice-action', { action: intent.action });
            break;
          }
          case 'TIMER_STOP': {
            r.clearTimer();
            dispatchWindowEvent('slake-timer-voice-action', { action: 'TIMER_STOP' });
            r.toast(
              intent.actionType === 'ABORT'
                ? { title: 'Timer Reset ⏱️', description: 'Active countdown discarded.' }
                : { title: 'Task Conquered! 🎉', description: 'Focus session completed and logged.' }
            );
            break;
          }
          case 'TIMER_RESTART': {
            if (r.activeTimer) {
              r.updateTimer({
                isPaused: false,
                expectedEndTime: Date.now() + r.activeTimer.initialDuration * 60 * 1000,
              });
            }
            dispatchWindowEvent('slake-timer-voice-action', { action: 'TIMER_RESTART' });
            r.toast({ title: 'Timer Restarted ⏱️', description: 'Session reset to start.' });
            break;
          }
          case 'TIMER_EXTEND': {
            const extendMins = intent.additionalMinutes || intent.durationMinutes || intent.extendMinutes || 5;
            if (r.activeTimer) {
              r.updateTimer({
                initialDuration: r.activeTimer.initialDuration + extendMins,
                expectedEndTime: r.activeTimer.expectedEndTime + extendMins * 60 * 1000,
              });
              r.toast({ title: 'Timer Extended ⏱️', description: `Added ${extendMins} minutes to active session.` });
            }
            break;
          }
          case 'TIMER_MULTIPLY': {
            const factor = intent.factor || 2;
            const cur = r.activeTimer;
            if (cur) {
              const newExpected =
                !cur.isPaused && cur.expectedEndTime
                  ? Date.now() + Math.max(0, cur.expectedEndTime - Date.now()) * factor
                  : cur.expectedEndTime;
              r.updateTimer({
                initialDuration: (cur.initialDuration || 15) * factor,
                expectedEndTime: newExpected,
                timeLeftWhenPaused: cur.timeLeftWhenPaused ? cur.timeLeftWhenPaused * factor : undefined,
              });
              dispatchWindowEvent('slake-timer-voice-action', { action: 'TIMER_MULTIPLY', factor });
              r.toast({ title: 'Timer Multiplied ⏱️', description: `Session duration multiplied by ${factor}x.` });
            } else {
              r.toast({ title: 'No Active Timer', description: 'Start a focus timer before multiplying duration.' });
            }
            break;
          }
          case 'TIMER_REDUCE': {
            const reduceMins = intent.durationMinutes || 5;
            if (r.activeTimer) {
              r.updateTimer({
                initialDuration: Math.max(1, r.activeTimer.initialDuration - reduceMins),
                expectedEndTime: Math.max(Date.now(), r.activeTimer.expectedEndTime - reduceMins * 60 * 1000),
              });
              r.toast({ title: 'Timer Reduced ⏱️', description: `Reduced by ${reduceMins} minutes.` });
            }
            break;
          }
          case 'TIMER_SET_INTERVAL': {
            const interval = intent.durationMinutes !== undefined ? intent.durationMinutes : intent.intervalMinutes || 10;
            r.setFocusInterval(interval);
            dispatchWindowEvent('slake-timer-voice-action', {
              action: 'TIMER_SET_INTERVAL',
              intervalMinutes: interval,
              durationMinutes: interval,
            });
            r.toast({
              title: 'Interval Alerts Configured 🔔',
              description: interval === 0 ? 'Interval reminders disabled.' : `Alert every ${interval} minutes.`,
            });
            break;
          }
          case 'TIMER_SKIP': {
            dispatchWindowEvent('slake-timer-voice-action', { action: 'TIMER_SKIP' });
            r.toast({ title: 'Skipping Task ⏭️', description: 'Moving to the next routine task.' });
            break;
          }
          case 'ROUTINE_CONTROL': {
            const mapped = intent.actionType ? ROUTINE_ACTION_EVENTS[intent.actionType] : undefined;
            if (mapped) {
              if (r.pathname !== '/routine') r.router.push(mapped[1] || '/routine');
              dispatchWindowEvent(mapped[0]);
            } else if (intent.actionType === 'WRAPPER_SMART_WEAVE') {
              dispatchWindowEvent('slake-set-wrapper-mode', { mode: 'smart_weave' });
            } else {
              r.router.push(intent.targetRoute || '/routine');
            }
            r.toast({ title: 'Routine Control', description: intent.speechFeedback });
            break;
          }
          case 'ROUTINE_COMPLETE_TASK': {
            dispatchWindowEvent('slake-timer-voice-action', { action: 'ROUTINE_COMPLETE_TASK' });
            if (r.activeTimer?.taskName) {
              const existing = r.tasks.find(
                (t) => t.name.toLowerCase() === r.activeTimer!.taskName.toLowerCase() && !t.completed
              );
              if (existing) {
                await r.toggleTaskCompletion(existing.id);
              } else if (r.user?.uid) {
                await r.addTask({
                  name: r.activeTimer.taskName,
                  duration: r.activeTimer.initialDuration || 15,
                  initialDuration: r.activeTimer.initialDuration || 15,
                  completed: true,
                  category: (r.activeTimer.category as any) || 'Productivity',
                  earnedCoins: 50,
                });
              }
              r.clearTimer();
              r.toast({
                title: 'Task Conquered! 🎉',
                description: `${r.activeTimer.taskName} marked as completed. Session logged!`,
              });
            } else {
              const firstIncomplete = r.tasks.find((t) => !t.completed);
              if (firstIncomplete) await r.toggleTaskCompletion(firstIncomplete.id);
              r.toast({ title: 'Routine Completed', description: intent.speechFeedback || 'Active task finished.' });
            }
            break;
          }
          case 'TASK_LOG_QUICK':
          case 'TASK_QUICK_LOG': {
            const cat = intent.category || 'Hydration';
            const earnedCoins = intent.coinsAwarded ?? intent.earnedCoins ?? QUICK_COIN_BY_CATEGORY[cat] ?? 15;
            const quickDur = intent.durationMinutes ?? 0;
            if (r.user?.uid) {
              await r.addTask({
                name: intent.taskName || 'Quick Habit Log',
                duration: quickDur,
                completed: true,
                initialDuration: quickDur,
                category: cat as any,
                earnedCoins,
              });
              try {
                const { amount } = getCachedDailyCoins();
                setCachedDailyCoins(amount + earnedCoins, getLocalDateString());
              } catch {}
              r.toast({
                title: 'Habit Conquered! ✨',
                description: `+${earnedCoins} Slake Coins earned for ${intent.taskName || 'quick log'}!`,
              });
            } else {
              r.toast({
                title: 'Habit Logged',
                description: `Sign in to save ${intent.taskName || 'quick log'} and earn +${earnedCoins} Slake Coins.`,
              });
            }
            break;
          }
          case 'COOP_ACTION': {
            dispatchWindowEvent('slake-coop-voice-action', {
              actionType: intent.actionType,
              coopAction: intent.coopAction,
              durationMinutes: intent.durationMinutes,
            });
            if (intent.actionType === 'FIND_MATCH') r.router.push('/reformers?filter=partner_match');
            else if (intent.actionType !== 'MUTE_COOP') r.router.push('/reformers');
            r.toast({ title: 'Co-op Reformers Hub', description: intent.speechFeedback });
            break;
          }
          case 'REWARDS_ACTION':
          case 'REDEEM_TRIGGER': {
            r.router.push('/rewards');
            r.toast({ title: 'Achievement Center', description: intent.speechFeedback });
            break;
          }
          case 'ANALYTICS_ACTION': {
            if (intent.actionType === 'SPEAK_INSIGHTS_SUMMARY') {
              if (r.pathname !== '/logbook') r.router.push('/logbook');
              dispatchWindowEvent('slake-read-insights');
              try {
                const parsed = JSON.parse(localStorage.getItem('deadlinesmet_cached_insights') || 'null');
                const headline = parsed?.headline || parsed?.summary;
                const suggestion =
                  parsed?.tacticalSuggestion || parsed?.tacticalRecommendations?.[0] || parsed?.suggestions?.[0];
                const speech = headline && suggestion ? `${headline}. Tactical advice: ${suggestion}` : headline;
                if (speech) speakFeedback(speech);
              } catch {}
            } else {
              r.router.push('/logbook');
            }
            r.toast({ title: 'Productivity Analytics', description: intent.speechFeedback });
            break;
          }
          case 'SENSOR_TOGGLE':
          case 'SENSOR_ENVIRONMENT_TOGGLE': {
            dispatchWindowEvent('slake-sensor-toggle', {
              actionType: intent.actionType,
              sensorType: intent.sensorType,
              sensorState: intent.sensorState,
              ...intent,
            });
            r.toast({ title: 'Sensory Environment', description: intent.speechFeedback });
            break;
          }
          case 'SYSTEM_CONTROL': {
            if (intent.actionType === 'DISMISS') setIsOpen(false);
            else if (intent.actionType === 'THEME_TOGGLE' && typeof document !== 'undefined') {
              document.documentElement.classList.toggle('dark');
            } else if (intent.actionType === 'SCROLL_DOWN' && typeof window !== 'undefined') {
              window.scrollBy({ top: 300, behavior: 'smooth' });
            } else if (intent.actionType === 'SCROLL_UP' && typeof window !== 'undefined') {
              window.scrollTo({ top: 0, behavior: 'smooth' });
            } else if (intent.actionType === 'FULLSCREEN_ENTER' && typeof document !== 'undefined') {
              if (!document.fullscreenElement) document.documentElement.requestFullscreen?.().catch(() => {});
            } else if (intent.actionType === 'FULLSCREEN_EXIT' && typeof document !== 'undefined') {
              if (document.fullscreenElement) document.exitFullscreen?.().catch(() => {});
            } else if (intent.actionType === 'TOGGLE_ZEN_MODE' && typeof document !== 'undefined') {
              document.body.classList.toggle('zen-mode');
              dispatchWindowEvent('slake-toggle-zen-mode');
            }
            r.toast({ title: 'System Control', description: intent.speechFeedback || 'Command executed.' });
            break;
          }
          case 'MODAL_DISMISS': {
            setIsOpen(false);
            break;
          }
          default:
            break;
        }
        r.onActionComplete?.();
      } catch (err: any) {
        console.error('[Agent DM] Failed to execute voice intent:', err);
        setError(err.message || 'Execution error');
        setAgentState('IDLE');
      }
    },
    [speakFeedback, setAgentState, setIsOpen]
  );

  const buildCatalogPayload = useCallback(
    (spec: Parameters<typeof buildCatalogIntentPayload>[0], extractedDur: { durationMinutes?: number; durationSeconds?: number }, confidence: number) =>
      buildCatalogIntentPayload(spec, extractedDur, { confidence }),
    []
  );

  const selectBestTranscriptHypothesis = useCallback((primary: string, alternatives: string[]): string => {
    const pool = [primary, ...alternatives].filter((s) => s?.trim());
    if (pool.length <= 1) return primary;

    let bestText = primary;
    let bestRank = -1;
    pool.forEach((raw, i) => {
      const candidate = sanitizeSpeechTranscript(raw);
      if (!candidate) return;
      let rank = i === 0 ? 0.05 : 0;
      if (matchLocalVoiceCommand(candidate)) {
        rank += 1.0;
      } else {
        const fuzzyCat = matchDailyLifeCatalogFuzzy(candidate, { minScore: 0.52 });
        if (fuzzyCat) rank += 0.5 + fuzzyCat.score * 0.4;
        for (const t of refs.current.candidateTasks || []) {
          const s = scoreTaskMatch(candidate, t.name);
          if (s > 0.5) rank = Math.max(rank, 0.5 + s * 0.35);
        }
      }
      if (rank > bestRank) {
        bestRank = rank;
        bestText = candidate;
      }
    });
    return bestText;
  }, []);

  const processTranscript = useCallback(
    async (finalTranscript: string): Promise<boolean> => {
      const clean = sanitizeSpeechTranscript(finalTranscript);
      if (!clean) {
        setAgentState('IDLE');
        setIsProcessing(false);
        isProcessingRef.current = false;
        return false;
      }

      setTranscriptState(clean);
      setAgentState('THINKING');
      setIsProcessing(true);
      isProcessingRef.current = true;
      triggerHaptic([30, 50, 30]);

      const runIntent = async (payload: VoiceIntentPayload) => {
        setDetectedIntent(payload);
        await executeIntent(payload);
        return true;
      };

      const reject = async (msg: string, confidence = 0) => {
        triggerHaptic([40, 60, 40]);
        setDetectedIntent({
          action: 'SYSTEM_CONTROL',
          actionType: 'OUT_OF_DOMAIN',
          speechFeedback: msg,
          confidence,
        });
        await speakFeedback(msg);
        return false;
      };

      try {
        const norm = normalizeVoiceSpeech(clean);
        const extractedDur = extractVoiceDuration(norm);
        const hasDuration = extractedDur.durationSeconds !== undefined || extractedDur.durationMinutes !== undefined;
        const isIntentionalStart =
          /^(?:drink|make|do|start|begin|take|perform|set|have|get|run|launch|work\s+on|focus\s+on|let'?s)\b/i.test(
            norm
          );

        const pData = refs.current.profileData as any;
        const streakVal = pData?.streak?.currentStreak || pData?.streak?.highestStreak || pData?.streak || 0;
        const intercepted = evaluateVoiceInterceptors(clean, {
          activeTimer: refs.current.activeTimer,
          tasks: refs.current.tasks || [],
          streak: typeof streakVal === 'number' ? streakVal : 0,
          coins: getCachedDailyCoins().amount || 0,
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

        const localMatch = matchLocalVoiceCommand(clean);
        if (localMatch) return runIntent(localMatch);

        const existingCandidates = refs.current.candidateTasks || [];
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

        const userQualified =
          bestCandidate !== null &&
          bestScore >= (isIntentionalStart ? 0.42 : 0.5) &&
          (bestScore >= 0.65 || bestScore - runnerUpScore >= 0.08);

        const catalogFuzzy = matchDailyLifeCatalogFuzzy(norm, {
          tasksOnly: false,
          hasDuration,
          isImperativeStart: isIntentionalStart,
          minScore: 0.54,
        });

        if (catalogFuzzy && (!userQualified || catalogFuzzy.score >= bestScore)) {
          return runIntent(buildCatalogPayload(catalogFuzzy.item, extractedDur, Math.max(0.86, catalogFuzzy.score)));
        }

        if (userQualified && bestCandidate) {
          return runIntent(buildUserTaskTimerIntent(bestCandidate, extractedDur, bestScore, 'TASK_CREATE'));
        }

        if (/^(?:start|begin|do|run|launch|work\s+on|focus\s+on)\s+(.+)$/i.test(norm)) {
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
            if (catalogMatch) return runIntent(buildCatalogPayload(catalogMatch, extractedDur, 0.92));
          }
        }

        const gateResult = await evaluateSemanticGate(clean, existingCandidates);
        if (gateResult.resolvedIntent && (gateResult.resolvedIntent.confidence || 0) >= SEMANTIC_INTENT_THRESHOLD) {
          return runIntent(gateResult.resolvedIntent);
        }

        const taskMatches = await searchCommandsAndTasksWithEmbeddingGemma(
          clean,
          existingCandidates,
          3,
          SEMANTIC_INTENT_THRESHOLD
        );
        if (taskMatches.length > 0 && taskMatches[0].similarity >= SEMANTIC_INTENT_THRESHOLD) {
          return runIntent(taskMatches[0].intent);
        }

        const hasPlausibleCandidates =
          (gateResult.topCatalogCandidates?.length || 0) > 0 || findBestCatalogMatches(norm, { limit: 1 }).length > 0;

        if (!gateResult.passed && !hasPlausibleCandidates) {
          return reject("I couldn't match that to a task in your routine or catalog.");
        }

        if (typeof navigator !== 'undefined' && !navigator.onLine) {
          if (gateResult.resolvedIntent) return runIntent(gateResult.resolvedIntent);
          const bestOfflineFuzzy = findBestCatalogMatches(norm, {
            hasDuration,
            isImperativeStart: isIntentionalStart,
            limit: 1,
          })[0];
          if (bestOfflineFuzzy && bestOfflineFuzzy.score >= 0.48 && bestOfflineFuzzy.matchedContentTokens >= 1) {
            return runIntent(buildCatalogPayload(bestOfflineFuzzy.item, extractedDur, Math.max(0.8, bestOfflineFuzzy.score)));
          }
          return reject("Couldn't match that offline. Type or tap any task in Agent DM.");
        }

        const curTimer = refs.current.activeTimer;
        const payload: VoiceCommandRequest = {
          transcript: clean,
          matchedDomain: gateResult.domain,
          currentRoute: refs.current.pathname,
          activeTimerState: curTimer
            ? { isRunning: !curTimer.isPaused, isPaused: curTimer.isPaused, taskName: curTimer.taskName }
            : undefined,
          existingTasks: existingCandidates.map((t) => ({ name: t.name, duration: t.duration, category: t.category })),
          semanticCandidates: gateResult.topCatalogCandidates || [],
        };

        const res = await fetch('/api/voice/intent', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
        });
        if (!res.ok) throw new Error(`Failed to parse voice command (${res.status})`);

        const data: VoiceIntentPayload = await res.json();
        setDetectedIntent(data);

        if (data.actionType === 'NO_TASK_MATCH' || (data.confidence || 0) < 0.5) {
          triggerHaptic([40, 60, 40]);
          await speakFeedback(data.speechFeedback || "I couldn't match that to a task. Try picking one from Agent DM.");
          return false;
        }
        if ((data.confidence || 0) >= 0.78) return runIntent(data);
        if (gateResult.resolvedIntent) return runIntent(gateResult.resolvedIntent);
        return reject("I couldn't match that to a task in your catalog or routine.");
      } catch (err) {
        console.error('[Agent DM] Voice processing error:', err);
        setError('Could not process speech. Try again.');
        setAgentState('IDLE');
        return false;
      } finally {
        setIsProcessing(false);
        isProcessingRef.current = false;
      }
    },
    [executeIntent, speakFeedback, setAgentState, setTranscriptState, buildCatalogPayload]
  );

  const stopListening = useCallback(() => {
    refs.current.stopMicVisualizer?.();
    if (silenceTimerRef.current) {
      clearTimeout(silenceTimerRef.current);
      silenceTimerRef.current = null;
    }
    isListeningRef.current = false;
    isStartingRef.current = false;
    try {
      recognitionRef.current?.stop();
    } catch {}

    const currentText = sanitizeSpeechTranscript(transcriptRef.current);
    const chosenText = currentText ? selectBestTranscriptHypothesis(currentText, alternativesRef.current) : '';
    alternativesRef.current = [];
    if (chosenText) processTranscript(chosenText);
    else setAgentState('IDLE');
  }, [processTranscript, selectBestTranscriptHypothesis, setAgentState]);

  const startListening = useCallback(() => {
    refs.current.stopNeuralPlayback?.();
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      try {
        window.speechSynthesis.cancel();
      } catch {}
    }
    if (isStartingRef.current || isListeningRef.current) return;

    setError(null);
    setTranscriptState('');
    setDetectedIntent(null);
    isProcessingRef.current = false;
    if (typeof window === 'undefined') return;

    const SpeechRecognition = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    if (!SpeechRecognition) {
      const msg = 'Speech recognition is not supported in this browser. Please use Chrome or Edge.';
      setError(msg);
      refs.current.toast({ variant: 'destructive', title: 'Voice Control Unavailable', description: msg });
      return;
    }

    ensureAudioContextRunning();
    try {
      if (recognitionRef.current) {
        try {
          recognitionRef.current.onstart = null;
          recognitionRef.current.onresult = null;
          recognitionRef.current.onerror = null;
          recognitionRef.current.onend = null;
          recognitionRef.current.abort();
        } catch {}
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
        refs.current.startMicVisualizer?.();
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
        if (Array.from(event.results).some((r: any) => r.isFinal) && full.trim()) {
          isProcessingRef.current = true;
          stopListening();
          return;
        }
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
        refs.current.stopMicVisualizer?.();
        console.warn('[Agent DM] Speech recognition event error:', event.error);
        isStartingRef.current = false;
        if (event.error === 'no-speech' || event.error === 'aborted') return;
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
        refs.current.stopMicVisualizer?.();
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
          if (!isProcessingRef.current) setAgentState('IDLE');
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
  }, [processTranscript, selectBestTranscriptHypothesis, stopListening, setAgentState, setTranscriptState, ensureAudioContextRunning]);

  const cancelListening = useCallback(() => {
    refs.current.stopMicVisualizer?.();
    if (silenceTimerRef.current) {
      clearTimeout(silenceTimerRef.current);
      silenceTimerRef.current = null;
    }
    isListeningRef.current = false;
    isStartingRef.current = false;
    isProcessingRef.current = false;
    refs.current.stopNeuralPlayback?.();
    try {
      recognitionRef.current?.abort();
    } catch {}
    setTranscriptState('');
    setDetectedIntent(null);
    setAgentState('IDLE');
  }, [setAgentState, setTranscriptState]);

  const openAgentDM = useCallback(() => {
    setIsOpen(true);
    warmupSemanticGate();
    preloadEmbedder('high').catch(() => {});
    ensureDomainAnchorsInitialized().catch(() => {});
    ensureCatalogEmbeddingsInitialized().catch(() => {});
    ensureIntentEmbeddingsInitialized().catch(() => {});
    setTimeout(() => startListening(), 100);
  }, [setIsOpen, startListening]);

  const closeAgentDM = useCallback(() => {
    cancelListening();
    setIsOpen(false);
  }, [cancelListening, setIsOpen]);

  const toggleAgentDM = useCallback(() => {
    if (isOpenRef.current) closeAgentDM();
    else openAgentDM();
  }, [openAgentDM, closeAgentDM]);

  useEffect(() => {
    return () => {
      if (silenceTimerRef.current) clearTimeout(silenceTimerRef.current);
      try {
        recognitionRef.current?.abort();
      } catch {}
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

export function useVoiceController(
  _props?: { onActionComplete?: () => void; onStateChange?: (state: VoiceAgentState) => void } | (() => void)
) {
  const context = useContext(VoiceContext);
  if (!context) throw new Error('useVoiceController must be used within a VoiceProvider');
  return context;
}

// Alias for backwards compatibility
export const useVoiceContext = useVoiceController;
