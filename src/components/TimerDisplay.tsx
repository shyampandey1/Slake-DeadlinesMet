"use client";

import React, { useState, useEffect, useRef, useCallback, useMemo } from "react";
import { useRouter } from "next/navigation";
import {
  Play, Pause, Square, Loader2, PartyPopper, ArrowRight, Sun, Moon, Cloud, LucideIcon,
  CloudSun, CloudMoon, CloudDrizzle, CloudRain, CloudLightning, CloudSnow, Wind, CloudFog,
  Cloudy, Volume2, Bell, SkipForward, Music, Settings2, Eye as EyeIcon, Wind as WindIcon,
} from "lucide-react";
import { generateMotivationalMessage } from "@/ai/flows/generate-motivational-message";
import { useTasks } from "@/hooks/useFirestore";
import { useRoutineStore } from "@/hooks/useRoutineStore";
import { useProfile } from "@/hooks/useProfile";
import type { Task, UserProfile } from "@/types";
import { cn } from "@/lib/utils";
import { format } from "date-fns";
import { db } from "@/lib/firebase";
import { doc, onSnapshot } from "firebase/firestore";
import { useCoOpSession } from "@/hooks/useCoOpSession";
import { useAuth } from "@/hooks/useAuth";
import { defaultRoutines, categoryConfig } from "@/lib/routines";
import { Button } from "@/components/ui/button";
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent,
  AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import CircularProgress from "./CircularProgress";
import { useTimerUI } from "@/hooks/useTimerUI";
import { useAudioSettings, ambientSounds, soundtracks } from "@/hooks/useAudioSettings";
import { useWeather } from "@/hooks/useWeather";
import { useActiveTimer } from "@/hooks/useActiveTimer";
import { getTaskCategoryDetails } from "@/lib/categorization";
import { getLocalDateString, getCachedDailyCoins, setCachedDailyCoins, calculateTaskCoins } from "@/lib/dailyCoins";
import { useToast } from "@/hooks/use-toast";
import { useHydrationAudio } from "@/hooks/useHydrationAudio";
import { useBreathingAudio } from "@/hooks/useBreathingAudio";
import { useEyeExerciseAudio } from "@/hooks/useEyeExerciseAudio";
import HydrationBackground from "./HydrationBackground";
import DwellButton from "./DwellButton";
import VoiceInput from "./VoiceInput";
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetDescription, SheetTrigger } from "@/components/ui/sheet";
import { Slider } from "@/components/ui/slider";
import { Switch } from "@/components/ui/switch";
import { Label } from "@/components/ui/label";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { sanitizeSpeechTranscript, toTitleCaseLocal } from "@/config/voiceCommandDictionary";
import { findCatalogTaskByTitleOrUtterance } from "@/config/dailyLifeCatalog";
import GazeTracker from "./GazeTracker";
import { useAgentAudio } from "@/hooks/useAgentAudio";
import { saveLogVectorRecord } from "@/lib/logVectorStore";

interface TimerDisplayProps {
  taskName: string;
  initialDuration: number;
  remainingSeconds?: number;
  taskId?: string;
  category?: string;
  color?: string;
  expectedEndTime?: number;
  coOpSessionId?: string;
  forceRestart?: boolean;
  autoStart?: boolean;
}

type FlashState = "none" | "breathing" | "three-times" | "continuous";
type BreathPhase = "inhale" | "hold" | "exhale";
type EyePhase = "look-up" | "look-down" | "look-left" | "look-right" | "roll" | "blink" | "focus-near-far" | "close-eyes";

const getWeatherIcon = (code: number, isNight: boolean): LucideIcon => {
  if (code >= 200 && code < 300) return CloudLightning;
  if (code >= 300 && code < 400) return CloudDrizzle;
  if (code >= 500 && code < 600) return CloudRain;
  if (code >= 600 && code < 700) return CloudSnow;
  if (code >= 700 && code < 800) return CloudFog;
  if (code === 800) return isNight ? Moon : Sun;
  if (code === 801) return isNight ? CloudMoon : CloudSun;
  return code > 802 ? Cloudy : Cloud;
};

const BREATH_META: Record<BreathPhase, {
  label: string; desc: string; dot: string; activeDot: string; haptic: number | number[];
  translateY: number; scale: number; opacity: number; rotateExtra: number;
}> = {
  inhale: { label: "INHALE", desc: "Inhale slowly and deeply...", dot: "bg-amber-400", activeDot: "bg-amber-400 shadow-[0_0_8px_rgba(245,158,11,0.8)]", haptic: 150, translateY: 44, scale: 1.35, opacity: 0.7, rotateExtra: 30 },
  hold: { label: "HOLD", desc: "Hold and find stillness...", dot: "bg-emerald-400", activeDot: "bg-emerald-400 shadow-[0_0_8px_rgba(52,211,153,0.8)]", haptic: [80, 100, 80], translateY: 50, scale: 1.45, opacity: 0.9, rotateExtra: 45 },
  exhale: { label: "EXHALE", desc: "Release all tension...", dot: "bg-sky-400", activeDot: "bg-sky-400 shadow-[0_0_8px_rgba(56,189,248,0.8)]", haptic: 350, translateY: 12, scale: 0.85, opacity: 0.18, rotateExtra: 0 },
};

const EYE_META: Record<EyePhase, { title: string; pill: string; desc: string; haptic: number | number[]; transform: string }> = {
  "look-up": { title: "LOOK UP", pill: "UP", desc: "Gently elevate your gaze without straining...", haptic: 100, transform: "translate(0px, -15px)" },
  "look-down": { title: "LOOK DOWN", pill: "DOWN", desc: "Direct your line of sight comfortably down...", haptic: [100, 100, 100], transform: "translate(0px, 15px)" },
  "look-left": { title: "LOOK LEFT", pill: "LEFT", desc: "Sweep eyes left, relaxing the optic nerve...", haptic: 180, transform: "translate(-28px, 0px)" },
  "look-right": { title: "LOOK RIGHT", pill: "RIGHT", desc: "Sweep eyes right, extending peripheral ease...", haptic: [180, 100, 180], transform: "translate(28px, 0px)" },
  roll: { title: "ROLL EYES", pill: "ROLL", desc: "Follow the smooth luminous orbit 360°...", haptic: 500, transform: "translate(0px, 0px)" },
  blink: { title: "RAPID BLINK", pill: "BLINK", desc: "Rapid soft blinks to replenish natural tears...", haptic: [50, 50, 50, 50, 50, 50], transform: "translate(0px, 0px)" },
  "focus-near-far": { title: "NEAR & FAR", pill: "FOCUS", desc: "Shift focus between close detail and the horizon...", haptic: [100, 300, 100], transform: "translate(0px, 0px)" },
  "close-eyes": { title: "REST & RECHARGE", pill: "REST", desc: "Close your eyelids and surrender all tension...", haptic: [300, 150, 300], transform: "translate(0px, 0px)" },
};
const EYE_PHASES = Object.keys(EYE_META) as EyePhase[];

const SILENT_WAKE_VIDEO =
  "data:video/mp4;base64,AAAAHGZ0eXBpc29tAAACAGlzb21pc28yYXZjMQAAAAhmcmVlAAAGp21kYXQAAAKzBgX//5xwFf//eAwwAAAAHAAA/xAAAAAAAP8QAAAAAAAx3QAAAAAx3QAAAAEAAABCAAEA4AAAAIIfgIggFBAgIQQB//8ABgAAAAIAAIAAAAAAGgP/LAAAAAABAAAAbEAAAACCA4CEICQgJCEEAf//AAYAAAACAAACAAAAABoD/ywAAAAAAQAAAGxAAAAAggOAhCAkICQhBAH//wAGAAAAAgAAAwAAAAAaA/8sAAAAAAEAAABsQAAAAIIDgIQgJCAkIQQB//8ABgAAAAIAAAQAAAAAGgP/LAAAAAABAAAAbEAAAACCA4CEICQgJCEEAf//AAYAAAACAAAFAAAAABoD/ywAAAAAAQAAAGxAAAAAggOAhCAkICQhBAH//wAGAAAAAgAABgAAAAAaA/8sAAAAAAEAAABsQAAAAIIDgIQgJCAkIQQB//8ABgAAAAIAAAcAAAAAGgP/LAAAAAABAAAAbEAAAACCA4CEICQgJCEEAf//AAYAAAACAAAIAAAAABoD/ywAAAAAAQAAAGxAAAAAggOAhCAkICQhBAH//wAGAAAAAgAACQAAAAAaA/8sAAAAAAEAAABsQAAAAIIDgIQgJCAkIQQB//8ABgAAAAIAAAoAAAAAGgP/LAAAAAABAAAAbEAAAACCA4CEICQgJCEEAf//AAYAAAACAAALAAAAABoD/ywAAAAAAQAAAGxAAAAAggOAhCAkICQhBAH//wAGAAAAAgAADDkAAAAAGgP/LAAAAAABAAAAbEAAAACCA4CEICQgJCEEAf//AAYAAAACAAANAAAAABoD/ywAAAAAAQAAAGxAAAAAggOAhCAkICQhBAH//wAGAAAAAgAADgAAAAAaA/8sAAAAAAEAAABsQAAAAIIDgIQgJCAkIQQB//8ABgAAAAIAAA8AAAAAGgP/LAAAAAABAAAAbEAAAABAAG1vb3YAAABsbXZoZAAAAAD2O+m99jvpvQAAA+gAAAAZAAEAAAEAAAAAAAAAAAAAAAABAAAAAAAAAAAAAAAAAAAAAQAAAAAAAAAAAAAAAAAAQAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAIAAABidHJhawAAAFx0a2hkAAAAAfY76b32O+m9AAAAAQAAAAAAAABsAAAAAAAAAAAAAAAAAQAAAAABAAAAAAAAAAAAAAAAAAAAAQAAAAAAAAAAAAAAAAAAQAAAAAAAAAAAAAAAAAAeZWR0cwAAABxlbHN0AAAAAAAAAAEAAAAsAAAAAQABAAAAAABsbWRpYQAAACBtZGhkAAAAAPY76b32O+m9AAAAHAAAAAAAABcQAAAAAAAALWhkbHIAAAAAAAAAAHZpZGUAAAAAAAAAAAAAAABWaWRlb0hhbmRsZXIAAAASeG1pbmYAAAAUdm1oZAAAAAEAAAAAAAAAAAAAACRkaW5mAAAAHGRyZWYAAAAAAAAAAQAAAAx1cmwgAAAAAQAAALZzdGJsAAAAr3N0c2QAAAAAAAAAAQAAAJ9hdmMxAAAAAAAAAAEAAAAAAAAAAAAAAAAAAAAAAAEAAQASAAAAASBBAP7/gAAAAAAAAAAAAAAAB2F2Y0MBAMAg/++ECAgIAABABAAAOAAAAAAAR+PMAAH2oQAAAAAhzdHRzAAAAAAAAAAEAAAANAAAAAQAAABxzdHNjAAAAAAAAAAEAAAABAAANAAAAAQAAADRzdHN6AAAAAAAAAAAAAAANAAAAEAAAABAAAAAQAAAAEAAAABAAAAAQAAAAEAAAABAAAAAQAAAAEAAAABAAAAAQAAAAEAAAABAAAAAQAAAAEAAAABAAAAEAAAABQHN0Y28AAAAAAAAAAQAAACg=";

function LiveAudioControl({
  id, title, Icon, enabled, onToggle, items, selected, onSelect, volume, onVolume, gridCols = "grid-cols-2", itemLabel, borderTop,
}: {
  id: string; title: string; Icon: LucideIcon; enabled: boolean; onToggle: (v: boolean) => void;
  items: Array<{ name: string }>; selected: string; onSelect: (v: string) => void;
  volume: number[]; onVolume: (v: number[]) => void; gridCols?: string; itemLabel: string; borderTop?: boolean;
}) {
  return (
    <div className={borderTop ? "space-y-4 pt-4 border-t border-border/50" : "space-y-4"}>
      <div className="flex items-center justify-between">
        <Label htmlFor={id} className="text-lg font-medium flex items-center gap-2"><Icon className="h-5 w-5 text-primary" />{title}</Label>
        <Switch id={id} checked={enabled} onCheckedChange={onToggle} />
      </div>
      {enabled && (
        <div className="space-y-6 pl-4 border-l-2 border-primary/20 py-2">
          <div className="space-y-3">
            <Label className="text-xs uppercase tracking-widest opacity-60">{itemLabel}</Label>
            <RadioGroup value={selected} onValueChange={onSelect} className={`grid ${gridCols} gap-2`}>
              {items.map((sound) => (
                <Label key={sound.name} htmlFor={`${id}-${sound.name}`} className="flex items-center gap-2 rounded-md border p-2 cursor-pointer hover:bg-accent data-[state=checked]:border-primary text-xs">
                  <RadioGroupItem value={sound.name} id={`${id}-${sound.name}`} />
                  {sound.name}
                </Label>
              ))}
            </RadioGroup>
          </div>
          <div className="space-y-3">
            <Label className="text-xs uppercase tracking-widest opacity-60">Volume</Label>
            <Slider value={volume} onValueChange={onVolume} max={1} step={0.1} className="py-2" />
          </div>
        </div>
      )}
    </div>
  );
}

export default function TimerDisplay({
  taskName: rawTaskName, initialDuration, remainingSeconds, taskId, category, color, expectedEndTime, coOpSessionId, forceRestart, autoStart,
}: TimerDisplayProps) {
  const taskName = useMemo(() => {
    const cleaned = sanitizeSpeechTranscript(rawTaskName || "Focus Session");
    if (/^(?:drink(?:\s+a|\s+some)?(?:\s+glass\s+of)?\s+water|a\s+glass\s+of\s+water|glass\s+of\s+water|hydrate)$/i.test(cleaned)) {
      return "Drink Water";
    }
    // Only normalize exact catalog titles/utterances so explicit tasks like "Evening Commute" are never overwritten by fuzzy matches
    const catalogMatch = findCatalogTaskByTitleOrUtterance(cleaned, { allowFuzzy: false });
    if (catalogMatch && catalogMatch.domainGroup !== "Timer & Agent Controls") return catalogMatch.taskTitle;
    if (cleaned.toLowerCase() !== (rawTaskName || "").toLowerCase().trim()) return toTitleCaseLocal(cleaned);
    return rawTaskName || "Focus Session";
  }, [rawTaskName]);

  const router = useRouter();
  const { toast } = useToast();
  const { tasks, addTask, updateTask } = useTasks();
  const { presetTasks } = useRoutineStore();
  const { isUIVisible, showUI } = useTimerUI();
  const {
    playFinish, playTick, controlBackgroundAudio,
    isAmbientEnabled, setAmbientEnabled, selectedAmbient, setSelectedAmbient, ambientVolume, setAmbientVolume,
    isSoundtrackEnabled, setSoundtrackEnabled, selectedSoundtrack, setSelectedSoundtrack, soundtrackVolume, setSoundtrackVolume,
  } = useAudioSettings();
  const { startTimer, clearTimer, updateTimer, activeTimer, isInitialized, lastRemoteUpdateAt, focusInterval: contextFocusInterval, setFocusInterval: setContextFocusInterval } = useActiveTimer();
  const { weatherData, location } = useWeather();
  const { profileData, updateUserProfileData } = useProfile();
  const { user } = useAuth();
  const resolvedCoOpSessionId = forceRestart ? coOpSessionId : coOpSessionId || (activeTimer?.taskName === taskName ? activeTimer?.coOpSessionId : undefined);
  const { session, updateSession } = useCoOpSession(resolvedCoOpSessionId, false);

  const isBreathingTask = /breath|oxygen|pranayama/i.test(taskName);
  const effectiveDuration = initialDuration > 0 ? initialDuration : taskName === "Drink a Glass of Water" ? 1 : isBreathingTask ? 3 : 15;
  const currentTaskIdRef = useRef<string | null>(null);

  useEffect(() => {
    if (typeof window !== "undefined" && /forceRestart=|autoStart=/.test(window.location.search)) {
      const url = new URL(window.location.href);
      url.searchParams.delete("forceRestart");
      url.searchParams.delete("autoStart");
      window.history.replaceState({}, "", url.pathname + (url.searchParams.toString() ? "?" + url.searchParams.toString() : ""));
    }
  }, []);

  const [timeRemaining, setTimeRemaining] = useState(() => {
    if (remainingSeconds && remainingSeconds > 0) return remainingSeconds;
    if (typeof window !== "undefined" && !forceRestart) {
      try {
        const sParam = parseFloat(new URLSearchParams(window.location.search).get("seconds") || "");
        if (!isNaN(sParam) && Math.round(sParam) > 0) return Math.round(sParam);
        const parsed = JSON.parse(localStorage.getItem("deadlinesmet_active_timer") || "null");
        if (parsed && (parsed.taskName || "").toLowerCase().trim() === taskName.toLowerCase().trim()) {
          if (parsed.isPaused && parsed.timeLeftWhenPaused !== undefined) return parsed.timeLeftWhenPaused;
          if (parsed.expectedEndTime && parsed.expectedEndTime > Date.now()) return Math.max(1, Math.round((parsed.expectedEndTime - Date.now()) / 1000));
        }
      } catch {}
    }
    return Math.round(effectiveDuration * 60);
  });

  const [currentDate, setCurrentDate] = useState<Date | null>(null);
  const [isPaused, setIsPaused] = useState(false);
  const [isFinished, setIsFinished] = useState(false);
  const [showMotivationalDialog, setShowMotivationalDialog] = useState(false);
  const [motivationalMessage, setMotivationalMessage] = useState("");
  const [suggestedTask, setSuggestedTask] = useState<string | undefined>("");
  const [lastEarnedCoins, setLastEarnedCoins] = useState(0);
  const [isLoadingAI, setIsLoadingAI] = useState(false);
  const [flashState, setFlashState] = useState<FlashState>("none");
  const [focusInterval, setFocusInterval] = useState<number | null>(contextFocusInterval || null);
  const [taskCategory, setTaskCategory] = useState(category);
  const [showExitWarning, setShowExitWarning] = useState(false);
  const [syncComplete, setSyncComplete] = useState(false);
  const [offlineNotificationsEnabled, setOfflineNotificationsEnabled] = useState(false);
  const [breathingPhase, setBreathingPhase] = useState<BreathPhase>("inhale");
  const [eyePhase, setEyePhase] = useState<EyePhase>("look-up");
  const [manualPauseCount, setManualPauseCount] = useState(0);
  const [activeIntervention, setActiveIntervention] = useState<"TRIGGER_EYE_BREAK" | "TRIGGER_BREATHING_RESET" | null>(null);
  const [interventionTimeRemaining, setInterventionTimeRemaining] = useState(120);
  const [lastPacingCheckTime, setLastPacingCheckTime] = useState(0);

  const gazeTelemetryRef = useRef({ blinkRatePerMinute: 18, gazeAwayCount: 0, baselineBlinkRate: 18 });
  const expectedEndTimeRef = useRef<number | null>(null);
  const timeRemainingRef = useRef(timeRemaining);
  const isFinishedRef = useRef(isFinished);
  const showMotivationalDialogRef = useRef(showMotivationalDialog);
  const lastTickRef = useRef<number | null>(null);
  const lastIntervalTriggerRef = useRef<number | null>(null);
  const hasInitializedRef = useRef(false);
  const lastInitKeyRef = useRef<string | null>(null);
  const lastSyncedSessionSnapshotRef = useRef<string | null>(null);

  useEffect(() => { if (contextFocusInterval && contextFocusInterval > 0) setFocusInterval(contextFocusInterval); }, [contextFocusInterval]);
  useEffect(() => {
    const h = (e: Event) => { const d = (e as CustomEvent).detail || {}; if (d.interval) setFocusInterval(d.interval); };
    window.addEventListener("slake-focus-interval-changed", h);
    return () => window.removeEventListener("slake-focus-interval-changed", h);
  }, []);
  useEffect(() => { timeRemainingRef.current = timeRemaining; }, [timeRemaining]);
  useEffect(() => { isFinishedRef.current = isFinished; showMotivationalDialogRef.current = showMotivationalDialog; }, [isFinished, showMotivationalDialog]);

  const userRoutine = useMemo(() => {
    return Object.keys(presetTasks)
      .flatMap((cat) => presetTasks[cat].tasks.map((t) => ({ ...t, category: cat })))
      .sort((a, b) => (a.order || 0) - (b.order || 0));
  }, [presetTasks]);

  const isHydrationTask =
    /hydrat|water/i.test(`${taskCategory || ""} ${category || ""}`) ||
    /\b(water|galss|glass|hydrat\w*|drink\w*|fluid\w*|aqua|h2o|sip\w*|electrolyte\w*|thirst\w*)\b/i.test(`${taskName || ""} ${rawTaskName || ""}`);
  const isEyeExerciseTask = taskCategory === "Eye Care" || /eye|gaze|vision/i.test(taskName);

  const { startHydrationAudio, stopHydrationAudio, setHydrationVolume } = useHydrationAudio();
  const { initBreathingAudio, playBreathingChime, stopBreathingAudio } = useBreathingAudio();
  const { initEyeAudio, playEyeChime, stopEyeAudio } = useEyeExerciseAudio();
  const agentAudio = useAgentAudio();

  const triggerHaptic = useCallback((pattern: number | number[]) => {
    if (typeof navigator !== "undefined" && typeof navigator.vibrate === "function") {
      try { navigator.vibrate(pattern); } catch {}
    }
  }, []);

  const syncProfileSession = useCallback(
    (paused: boolean, rem: number, expectedEnd: number, coopId?: string) => {
      updateUserProfileData({
        currentTaskStatus: taskName,
        isOnline: true,
        activeSession: {
          taskName, duration: effectiveDuration, expectedEndTime: expectedEnd, isPaused: paused,
          category: category || "", color: color || "", coOpSessionId: coopId || "", timeLeftWhenPaused: paused ? rem : null,
        },
      });
    },
    [taskName, effectiveDuration, category, color, updateUserProfileData]
  );

  const clearProfileSession = useCallback(() => {
    updateUserProfileData({ currentTaskStatus: "Idle", activeSession: null });
  }, [updateUserProfileData]);

  const handleGazeTelemetry = useCallback(
    async (telemetry: { blinkRatePerMinute: number; gazeAwayCount: number; baselineBlinkRate: number }) => {
      gazeTelemetryRef.current = telemetry;
      const now = Date.now();
      if (now - lastPacingCheckTime < 25_000 || isPaused || isFinished || activeIntervention) return;

      const totalSecs = Math.max(60, Math.round(effectiveDuration * 60));
      const elapsedMinutes = Math.max(0, (totalSecs - (timeRemainingRef.current || 0)) / 60);
      const isProductivity = taskCategory === "Productivity" || !["Hydration", "Meditation", "Fitness", "Hygiene"].includes(taskCategory || "");
      const fatigued =
        telemetry.gazeAwayCount >= 6 ||
        (telemetry.baselineBlinkRate > 0 && telemetry.blinkRatePerMinute < telemetry.baselineBlinkRate * 0.6 && isProductivity && elapsedMinutes >= 20);

      if (!fatigued || (typeof navigator !== "undefined" && !navigator.onLine)) return;
      setLastPacingCheckTime(now);
      try {
        const res = await fetch("/api/timer/adaptive-pacing", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ ...telemetry, manualPauseCount, elapsedMinutes: Math.round(elapsedMinutes), taskName, category: taskCategory || "Productivity" }),
        });
        if (!res.ok) return;
        const pacing = await res.json();
        if (pacing.recommendedAction === "TRIGGER_EYE_BREAK" || pacing.recommendedAction === "TRIGGER_BREATHING_RESET") {
          setIsPaused(true);
          updateTimer({ isPaused: true }, timeRemainingRef.current);
          triggerHaptic([100, 50, 100]);
          if (pacing.agentSpeechPrompt) agentAudio.speak(pacing.agentSpeechPrompt);
          setActiveIntervention(pacing.recommendedAction);
          setInterventionTimeRemaining(pacing.resetDurationSeconds || 120);
          toast({
            title: pacing.recommendedAction === "TRIGGER_EYE_BREAK" ? "Adaptive Pacing: 20-20-20 Eye Exercise" : "Adaptive Pacing: 4-4-4 Box Breathing",
            description: pacing.agentSpeechPrompt,
            className: "bg-amber-950 border-amber-500/40 text-amber-200 font-bold rounded-2xl shadow-2xl",
          });
        }
      } catch {}
    },
    [isPaused, isFinished, activeIntervention, effectiveDuration, taskCategory, manualPauseCount, taskName, updateTimer, triggerHaptic, agentAudio, lastPacingCheckTime, toast]
  );

  useEffect(() => {
    const h = (e: Event) => { const d = (e as CustomEvent).detail; if (d) handleGazeTelemetry(d); };
    window.addEventListener("slake-gaze-telemetry", h);
    return () => window.removeEventListener("slake-gaze-telemetry", h);
  }, [handleGazeTelemetry]);

  useEffect(() => {
    if (!activeIntervention) return;
    const iv = setInterval(() => {
      setInterventionTimeRemaining((prev) => {
        if (prev <= 1) {
          clearInterval(iv);
          setActiveIntervention(null);
          setIsPaused(false);
          updateTimer({ isPaused: false }, timeRemainingRef.current);
          triggerHaptic([100]);
          toast({ title: "Micro-Reset Complete! ⚡", description: "Primary focus sprint resumed.", className: "bg-emerald-950 border-emerald-500/40 text-emerald-200 font-bold rounded-2xl" });
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => clearInterval(iv);
  }, [activeIntervention, updateTimer, triggerHaptic, toast]);

  const ensureAudioInitialized = useCallback(() => {
    if (isHydrationTask && isAmbientEnabled) startHydrationAudio();
    if (isBreathingTask) initBreathingAudio();
    if (isEyeExerciseTask) initEyeAudio();
  }, [isHydrationTask, isBreathingTask, isEyeExerciseTask, isAmbientEnabled, startHydrationAudio, initBreathingAudio, initEyeAudio]);

  useEffect(() => { if (syncComplete) controlBackgroundAudio(!isPaused && !isFinished); }, [isPaused, isFinished, syncComplete, controlBackgroundAudio]);
  useEffect(() => () => controlBackgroundAudio(false), [controlBackgroundAudio]);

  useEffect(() => {
    if (!profileData?.coWorkerId || !db) return;
    try { return onSnapshot(doc(db, "users", profileData.coWorkerId), () => {}, () => {}); } catch {}
  }, [profileData?.coWorkerId]);

  useEffect(() => {
    updateUserProfileData({ currentTaskStatus: taskName, isOnline: true });
    return () => { updateUserProfileData({ currentTaskStatus: "Reviewing metrics...", isOnline: false }); };
  }, [taskName, updateUserProfileData]);

  useEffect(() => { setOfflineNotificationsEnabled(localStorage.getItem("deadlinesmet_offline_notifications") === "true"); }, []);

  const cancelScheduledNotification = useCallback(async () => {
    if (user?.uid && (typeof navigator === "undefined" || navigator.onLine)) {
      fetch("/api/timer/schedule-notification", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ userId: user.uid, clear: true }) }).catch(() => {});
    }
    if (!("serviceWorker" in navigator)) return;
    navigator.serviceWorker.controller?.postMessage({ type: "CANCEL_TIMER" });
    try {
      const reg = await navigator.serviceWorker.ready;
      (await reg.getNotifications({ tag: "timer-done" })).forEach((n) => n.close());
    } catch {}
  }, [user]);

  const showCompletionNotification = useCallback(async (isScheduled = false) => {
    if (typeof window === "undefined" || !("Notification" in window) || Notification.permission !== "granted") return;
    const opts: any = {
      body: `Time's up! You've finished: ${taskName}`,
      icon: "/icon-192.png", badge: "/badge-72.png", tag: "timer-done", vibrate: [300, 100, 300],
      data: { url: window.location.href + (window.location.href.includes("?") ? "&" : "?") + "from_notification=true", type: "TIMER" },
      requireInteraction: true,
    };
    if (isScheduled) {
      const triggerTime = Date.now() + timeRemainingRef.current * 1000;
      if ("serviceWorker" in navigator) {
        navigator.serviceWorker.ready.then((r) => r.active?.postMessage({ type: "SCHEDULE_TIMER", taskName, endTime: triggerTime })).catch(() => {});
      }
      if (user?.uid && (typeof navigator === "undefined" || navigator.onLine)) {
        let deviceId: string | undefined;
        try { deviceId = sessionStorage.getItem("deadlinesmet_device_id") || undefined; } catch {}
        fetch("/api/timer/schedule-notification", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ userId: user.uid, taskName, endTime: triggerTime, totalDurationMs: effectiveDuration * 60 * 1000, deviceId }),
        }).catch(() => {});
      }
      if (offlineNotificationsEnabled && "showTrigger" in Notification.prototype && typeof (window as any).TimestampTrigger !== "undefined") {
        try {
          opts.showTrigger = new (window as any).TimestampTrigger(triggerTime);
          const reg = await navigator.serviceWorker.ready;
          await reg.showNotification("Session Complete!", opts);
        } catch {}
      }
      return;
    }
    try {
      if ("serviceWorker" in navigator) {
        await (await navigator.serviceWorker.ready).showNotification("Session Complete!", opts);
        return;
      }
    } catch {}
    try { new Notification("Session Complete!", opts); } catch {}
  }, [taskName, offlineNotificationsEnabled, user, effectiveDuration]);

  const togglePause = useCallback((forceState?: boolean) => {
    const nextPaused = typeof forceState === "boolean" ? forceState : !isPaused;
    setIsPaused(nextPaused);
    updateTimer({ isPaused: nextPaused }, timeRemainingRef.current);
    ensureAudioInitialized();

    const currentCoOpId = session?.id || coOpSessionId || activeTimer?.coOpSessionId || "";
    const newEndTime = Date.now() + timeRemainingRef.current * 1000;
    expectedEndTimeRef.current = nextPaused ? null : newEndTime;
    if (nextPaused) setManualPauseCount((p) => p + 1);

    if (currentTaskIdRef.current) {
      const totalSecs = Math.max(60, Math.round(effectiveDuration * 60));
      const elapsedMins = Math.max(0, Math.floor(Math.max(0, totalSecs - timeRemainingRef.current) / 60));
      updateTask(currentTaskIdRef.current, {
        duration: elapsedMins, status: "in_progress", remainingSeconds: timeRemainingRef.current,
        timeLeftWhenPaused: nextPaused ? timeRemainingRef.current : undefined, updatedAt: new Date().toISOString(),
      });
    }

    syncProfileSession(nextPaused, timeRemainingRef.current, newEndTime, currentCoOpId);
    if (session || resolvedCoOpSessionId) {
      updateSession({
        isPaused: nextPaused, timeLeftWhenPaused: nextPaused ? timeRemainingRef.current : null,
        remainingSeconds: timeRemainingRef.current, status: nextPaused ? "PAUSED" : "RUNNING",
        updatedAtMillis: Date.now(), expectedEndTime: nextPaused ? null : newEndTime,
      });
    }
    if (nextPaused) cancelScheduledNotification();
    else showCompletionNotification(true);
  }, [isPaused, updateTimer, ensureAudioInitialized, session, coOpSessionId, activeTimer?.coOpSessionId, effectiveDuration, updateTask, syncProfileSession, resolvedCoOpSessionId, updateSession, cancelScheduledNotification, showCompletionNotification]);

  const resolveCategoryColor = useCallback((cat?: string) => {
    if (!cat) return undefined;
    const raw = presetTasks[cat]?.color || categoryConfig[cat]?.color || "";
    return raw.match(/bg-[a-z]+-\d+/)?.[0];
  }, [presetTasks]);

  const handleSkipTask = useCallback(() => {
    const idx = userRoutine.findIndex((t) => t.name.toLowerCase() === taskName.toLowerCase());
    const nextTask = idx !== -1 && idx < userRoutine.length - 1 ? userRoutine[idx + 1] : null;
    if (currentTaskIdRef.current) {
      updateTask(currentTaskIdRef.current, { status: "abandoned", completed: false, updatedAt: new Date().toISOString() });
      currentTaskIdRef.current = null;
    }
    clearTimer();
    setFlashState("none");
    if (session || resolvedCoOpSessionId) updateSession({ status: "finished" });
    clearProfileSession();

    if (nextTask) {
      toast({ title: "Task Skipped ⏭️", description: `Moving to next task: ${nextTask.name}` });
      const params = new URLSearchParams({ task: nextTask.name, duration: String(nextTask.duration), forceRestart: "true", autoStart: "true" });
      if (nextTask.category) params.set("category", nextTask.category);
      const col = resolveCategoryColor(nextTask.category);
      if (col) params.set("color", col);
      router.replace(`/timer?${params.toString()}`);
    } else {
      toast({ title: "No more tasks 🏁", description: "Returning to home screen." });
      router.replace("/");
    }
  }, [taskName, userRoutine, session, resolvedCoOpSessionId, updateSession, clearTimer, router, toast, updateTask, clearProfileSession, resolveCategoryColor]);

  const handleEndEarly = useCallback(() => {
    setIsPaused(true);
    setIsFinished(true);
    if (session || resolvedCoOpSessionId) updateSession({ status: "finished", isPaused: true });
    clearProfileSession();
  }, [session, resolvedCoOpSessionId, updateSession, clearProfileSession]);

  const handleSaveTask = useCallback(async (completed: boolean) => {
    setIsFinished(false);
    clearTimer();
    setFlashState("none");
    if (session || resolvedCoOpSessionId) updateSession({ status: "finished" });
    clearProfileSession();

    const totalSecs = Math.max(60, Math.round(effectiveDuration * 60));
    const timeSpentSecs = timeRemainingRef.current <= 0 ? totalSecs : Math.max(0, totalSecs - timeRemainingRef.current);
    const actualDur = Math.max(1, Math.round(timeSpentSecs / 60));
    const finalCategory = getTaskCategoryDetails(taskName, profileData?.profile || "General").mainCategory;

    let finalCompleted = completed;
    let earnedCoins = 0;
    let isFalse = false;
    if (completed) {
      if (timeSpentSecs < 3 && timeRemainingRef.current > 0) {
        isFalse = true;
        finalCompleted = false;
        toast({ title: "Session Too Short", description: "Spend at least a few seconds focused on the task to earn DM Coins.", variant: "destructive" });
      } else {
        earnedCoins = calculateTaskCoins({
          taskName, category: taskCategory || finalCategory,
          actualDurationMinutes: timeRemainingRef.current <= 0 ? effectiveDuration : actualDur,
          initialDurationMinutes: effectiveDuration, streakDays: profileData?.streak?.currentStreak || 0,
        });
      }
    }

    setLastEarnedCoins(earnedCoins);
    const taskUpdates: Partial<Task> = {
      name: taskName,
      duration: timeRemainingRef.current <= 0 ? effectiveDuration : actualDur,
      initialDuration: effectiveDuration,
      completed: finalCompleted,
      status: finalCompleted ? "completed" : "abandoned",
      category: finalCategory,
      earnedCoins,
      isFalseEntry: isFalse,
      isVerifiedForCoins: true,
      updatedAt: new Date().toISOString(),
    };

    if (finalCompleted && earnedCoins > 0) {
      try {
        setCachedDailyCoins(getCachedDailyCoins().amount + earnedCoins, getLocalDateString());
      } catch {}
    }

    try {
      if (currentTaskIdRef.current) await updateTask(currentTaskIdRef.current, taskUpdates);
      else await addTask({ name: taskName, initialDuration: effectiveDuration, ...taskUpdates } as any);
      currentTaskIdRef.current = null;
      if (finalCompleted) {
        saveLogVectorRecord({
          id: `task_${Date.now()}`, timestamp: new Date().toISOString(), category: finalCategory,
          title: taskName, notes: "", duration: taskUpdates.duration || actualDur, coins: earnedCoins,
        }).catch(() => {});
      }
    } catch (e) {
      console.error("Failed to save completed task to history:", e);
    }

    if (!finalCompleted) {
      router.replace("/");
      return;
    }

    setIsLoadingAI(true);
    setShowMotivationalDialog(true);
    toast({
      title: "Task Conquered! 🎉",
      description: `+${earnedCoins} DM Coins earned for "${taskName}"!`,
      className: "bg-gradient-to-r from-amber-500 via-orange-500 to-red-500 text-white font-bold rounded-2xl border-none shadow-2xl shadow-orange-500/20",
    });

    const curIdx = userRoutine.findIndex((t) => t.name.toLowerCase() === taskName.toLowerCase());
    const fallbackNext =
      curIdx !== -1 && curIdx + 1 < userRoutine.length
        ? userRoutine[curIdx + 1].name
        : userRoutine.find((t) => t.name.toLowerCase() !== taskName.toLowerCase())?.name;

    if (typeof navigator !== "undefined" && !navigator.onLine) {
      setMotivationalMessage("Outstanding focus! Saved offline and ready to sync when you're back online.");
      setSuggestedTask(fallbackNext);
      setIsLoadingAI(false);
      return;
    }

    try {
      const now = new Date();
      const result = await generateMotivationalMessage({
        taskName,
        duration: taskUpdates.duration || actualDur,
        completionStatus: true,
        userRoutine: userRoutine.map((t) => ({ name: t.name, duration: Number(t.duration) || 15, category: t.category || finalCategory, icon: (t as any).icon || "BrainCircuit" })),
        pastTasks: tasks.slice(0, 5).map((t) => ({ taskName: t.name, duration: t.duration, completionStatus: t.completed })),
        currentCategory: taskCategory || finalCategory,
        localTime: now.toISOString(),
        localHour: now.getHours() + now.getMinutes() / 60,
      });
      setMotivationalMessage(result.message);
      setSuggestedTask(result.suggestedNextTask || fallbackNext);
    } catch {
      setMotivationalMessage("Outstanding focus! Every completed session moves you closer to mastery.");
      setSuggestedTask(fallbackNext);
    } finally {
      setIsLoadingAI(false);
    }
  }, [clearTimer, session, resolvedCoOpSessionId, updateSession, clearProfileSession, effectiveDuration, taskName, taskCategory, profileData?.profile, profileData?.streak?.currentStreak, addTask, updateTask, toast, userRoutine, tasks, router]);

  useEffect(() => {
    const h = (e: Event) => {
      const d = (e as CustomEvent).detail || {};
      if (d.action === "TIMER_PAUSE") togglePause(true);
      else if (d.action === "TIMER_RESUME") togglePause(false);
      else if (d.action === "TIMER_STOP") handleEndEarly();
      else if (d.action === "TIMER_SKIP") handleSkipTask();
      else if (d.action === "ROUTINE_COMPLETE_TASK") handleSaveTask(true);
      else if (d.action === "TIMER_RESTART" || d.action === "TIMER_START") {
        const secs = d.action === "TIMER_START" ? (d.durationSecs || Math.round((d.durationMins || effectiveDuration) * 60)) : Math.round(effectiveDuration * 60);
        const end = d.expectedEndTime || Date.now() + secs * 1000;
        timeRemainingRef.current = secs;
        setTimeRemaining(secs);
        expectedEndTimeRef.current = end;
        setIsPaused(false);
        setIsFinished(false);
        updateTimer({ taskName: d.taskName || taskName, category: d.category || category, isPaused: false, expectedEndTime: end }, secs);
        showCompletionNotification(true);
      } else if (d.action === "TIMER_SET_INTERVAL") {
        const mins = d.intervalMinutes !== undefined ? d.intervalMinutes : d.durationMinutes || 10;
        setFocusInterval(mins);
        setContextFocusInterval?.(mins);
        setFlashState("three-times");
        setTimeout(() => setFlashState("none"), 1200);
        playTick();
        toast({ title: "Interval Alert Configured 🔔", description: mins === 0 ? "Interval alerts disabled." : `Chimes every ${mins} minutes.` });
      }
    };
    window.addEventListener("slake-timer-voice-action", h);
    return () => window.removeEventListener("slake-timer-voice-action", h);
  }, [togglePause, handleEndEarly, handleSkipTask, handleSaveTask, effectiveDuration, updateTimer, setContextFocusInterval, toast, showCompletionNotification, taskName, category, playTick]);

  useEffect(() => {
    if (isPaused || isFinished || !syncComplete) return;
    const syncHeartbeat = () => {
      const id = currentTaskIdRef.current;
      if (!id) return;
      const totalSecs = Math.max(60, Math.round(effectiveDuration * 60));
      updateTask(id, {
        duration: Math.max(0, Math.floor(Math.max(0, totalSecs - timeRemainingRef.current) / 60)),
        status: "in_progress", remainingSeconds: timeRemainingRef.current, updatedAt: new Date().toISOString(),
      });
    };
    const iv = setInterval(syncHeartbeat, 30_000);
    const onVis = () => { if (document.visibilityState === "hidden") syncHeartbeat(); };
    window.addEventListener("visibilitychange", onVis);
    window.addEventListener("beforeunload", syncHeartbeat);
    return () => { clearInterval(iv); window.removeEventListener("visibilitychange", onVis); window.removeEventListener("beforeunload", onVis); syncHeartbeat(); };
  }, [isPaused, isFinished, syncComplete, effectiveDuration, updateTask]);

  useEffect(() => {
    if (syncComplete && isHydrationTask) {
      if (!isPaused && !isFinished && isAmbientEnabled) {
        startHydrationAudio();
        setHydrationVolume(Math.min(1.0, timeRemainingRef.current / 15.0) * ambientVolume[0]);
      } else stopHydrationAudio();
    }
    return () => stopHydrationAudio();
  }, [isPaused, isFinished, syncComplete, isHydrationTask, isAmbientEnabled, ambientVolume, startHydrationAudio, stopHydrationAudio, setHydrationVolume]);

  useEffect(() => {
    if (syncComplete && isBreathingTask) (!isPaused && !isFinished ? initBreathingAudio : stopBreathingAudio)();
    return () => stopBreathingAudio();
  }, [isPaused, isFinished, syncComplete, isBreathingTask, initBreathingAudio, stopBreathingAudio]);

  useEffect(() => {
    if (!isBreathingTask || isPaused || isFinished || timeRemainingRef.current <= 0) return;
    const iv = setInterval(() => setBreathingPhase((p) => (p === "inhale" ? "hold" : p === "hold" ? "exhale" : "inhale")), 4000);
    return () => clearInterval(iv);
  }, [isBreathingTask, isPaused, isFinished]);

  useEffect(() => {
    if (!isBreathingTask || isPaused || isFinished) return;
    playBreathingChime(breathingPhase);
    triggerHaptic(BREATH_META[breathingPhase].haptic);
  }, [isBreathingTask, isPaused, isFinished, breathingPhase, playBreathingChime, triggerHaptic]);

  useEffect(() => {
    if (syncComplete && isEyeExerciseTask) (!isPaused && !isFinished ? initEyeAudio : stopEyeAudio)();
    return () => stopEyeAudio();
  }, [isPaused, isFinished, syncComplete, isEyeExerciseTask, initEyeAudio, stopEyeAudio]);

  useEffect(() => {
    if (!isEyeExerciseTask || isPaused || isFinished || timeRemainingRef.current <= 0) return;
    const id = setTimeout(() => {
      setEyePhase((prev) => EYE_PHASES[(EYE_PHASES.indexOf(prev) + 1) % EYE_PHASES.length]);
    }, eyePhase === "close-eyes" ? 12000 : 6000);
    return () => clearTimeout(id);
  }, [isEyeExerciseTask, isPaused, isFinished, eyePhase]);

  useEffect(() => {
    if (!isEyeExerciseTask || isPaused || isFinished) return;
    playEyeChime(eyePhase);
    triggerHaptic(EYE_META[eyePhase].haptic);
  }, [isEyeExerciseTask, isPaused, isFinished, eyePhase, playEyeChime, triggerHaptic]);

  useEffect(() => {
    setCurrentDate(new Date());
    const dateInterval = setInterval(() => setCurrentDate(new Date()), 1000);
    if (document.body) document.body.style.overflow = "hidden";
    let wakeLock: any = null;
    let fallbackVideo: HTMLVideoElement | null = null;
    const requestWakeLock = async () => {
      try { if (typeof navigator !== "undefined" && "wakeLock" in navigator) wakeLock = await (navigator as any).wakeLock.request("screen"); } catch {}
    };
    requestWakeLock();
    try {
      fallbackVideo = document.createElement("video");
      Object.assign(fallbackVideo, { muted: true, loop: true, src: SILENT_WAKE_VIDEO });
      fallbackVideo.setAttribute("playsinline", "");
      fallbackVideo.setAttribute("muted", "");
      const playFallback = () => { if (fallbackVideo?.paused) fallbackVideo.play().catch(() => {}); };
      playFallback();
      ["touchstart", "click", "mousemove"].forEach((ev) => document.addEventListener(ev, playFallback, { once: true }));
    } catch {}
    const onVis = () => { if (document.visibilityState === "visible") { requestWakeLock(); if (fallbackVideo?.paused) fallbackVideo.play().catch(() => {}); } };
    document.addEventListener("visibilitychange", onVis);
    return () => {
      clearInterval(dateInterval);
      if (document.body) document.body.style.overflow = "auto";
      wakeLock?.release?.().catch(() => {});
      if (fallbackVideo) { fallbackVideo.pause(); fallbackVideo.src = ""; }
      document.removeEventListener("visibilitychange", onVis);
    };
  }, []);

  useEffect(() => {
    if (!isInitialized) return;
    try {
      const targetCoOpId = resolvedCoOpSessionId || undefined;
      const initKey = `${taskName}_${effectiveDuration}_${targetCoOpId || ""}_${expectedEndTime || ""}`;
      if (hasInitializedRef.current && lastInitKeyRef.current === initKey) { setSyncComplete(true); return; }
      setFlashState("none");
      setTaskCategory(category);
      const isExpired = activeTimer && (activeTimer.isPaused ? (activeTimer.timeLeftWhenPaused ?? 1) <= 0 : (activeTimer.expectedEndTime ?? Infinity) <= Date.now());
      const isMatch = Boolean(activeTimer && (activeTimer.taskName || "").toLowerCase().trim() === taskName.toLowerCase().trim() && (activeTimer.coOpSessionId || undefined) === targetCoOpId && !isExpired);

      if (forceRestart || !isMatch) {
        let remSecs = Math.round(effectiveDuration * 60);
        let startPaused = false;
        if (remainingSeconds && remainingSeconds > 0) { remSecs = remainingSeconds; startPaused = true; }
        else if (typeof window !== "undefined") {
          const sp = new URLSearchParams(window.location.search);
          const sec = parseFloat(sp.get("seconds") || "");
          if (!isNaN(sec) && Math.round(sec) > 0) {
            remSecs = Math.round(sec);
            if (sp.get("isPaused") === "true" || sp.get("resume") === "true") startPaused = true;
          }
        }
        if (taskId) currentTaskIdRef.current = taskId;
        else {
          const inProg = tasks.find((t) => t.status === "in_progress" && (t.name || "").toLowerCase().trim() === taskName.toLowerCase().trim());
          if (inProg) {
            currentTaskIdRef.current = inProg.id;
            const saved = inProg.timeLeftWhenPaused ?? inProg.remainingSeconds;
            if (saved && saved > 0 && !remainingSeconds) { remSecs = saved; startPaused = true; }
          }
        }
        if (autoStart) startPaused = false;
        else if (expectedEndTime && expectedEndTime > Date.now() && (typeof window === "undefined" || new URLSearchParams(window.location.search).get("isPaused") !== "true")) {
          startPaused = false;
        }
        const computedEnd = expectedEndTime && expectedEndTime > Date.now() ? expectedEndTime : Date.now() + remSecs * 1000;
        const initRem = Math.max(1, startPaused ? remSecs : Math.round((computedEnd - Date.now()) / 1000));
        timeRemainingRef.current = initRem;
        expectedEndTimeRef.current = startPaused ? null : computedEnd;

        const finalCat = getTaskCategoryDetails(taskName, profileData?.profile || "General").mainCategory;
        if (!currentTaskIdRef.current) {
          addTask({ name: taskName, duration: 0, initialDuration: effectiveDuration, completed: false, status: "in_progress", category: finalCat, startedAt: new Date().toISOString(), activeSessionId: targetCoOpId, remainingSeconds: initRem, timeLeftWhenPaused: startPaused ? initRem : undefined })
            .then((id) => { if (id) { currentTaskIdRef.current = id; updateTimer({ taskId: id }); } })
            .catch(() => {});
        } else {
          updateTask(currentTaskIdRef.current, { status: "in_progress", remainingSeconds: initRem, timeLeftWhenPaused: startPaused ? initRem : undefined, updatedAt: new Date().toISOString() }).catch(() => {});
        }
        startTimer({ taskName, initialDuration: effectiveDuration, category, color, expectedEndTime: computedEnd, coOpSessionId: targetCoOpId, taskId: currentTaskIdRef.current || undefined });
        if (startPaused) updateTimer({ isPaused: true, timeLeftWhenPaused: initRem }, initRem);
        setTimeRemaining(initRem);
        setIsPaused(startPaused);
        setIsFinished(false);
        if (!startPaused) showCompletionNotification(true);
        syncProfileSession(startPaused, initRem, computedEnd, targetCoOpId);
        if (targetCoOpId) updateSession({ status: startPaused ? "PAUSED" : "running", isPaused: startPaused, startTime: Date.now(), expectedEndTime: computedEnd, timeLeftWhenPaused: startPaused ? initRem : null });
      } else if (activeTimer) {
        if (activeTimer.taskId) currentTaskIdRef.current = activeTimer.taskId;
        else {
          const inProg = tasks.find((t) => t.status === "in_progress" && (t.name || "").toLowerCase().trim() === taskName.toLowerCase().trim());
          if (inProg) { currentTaskIdRef.current = inProg.id; updateTimer({ taskId: inProg.id }); }
        }
        setIsPaused(activeTimer.isPaused);
        setIsFinished(false);
        const rem = activeTimer.isPaused && activeTimer.timeLeftWhenPaused !== undefined
          ? activeTimer.timeLeftWhenPaused
          : activeTimer.expectedEndTime ? Math.max(0, Math.round((activeTimer.expectedEndTime - Date.now()) / 1000)) : Math.round(effectiveDuration * 60);
        timeRemainingRef.current = rem;
        expectedEndTimeRef.current = activeTimer.isPaused ? null : (activeTimer.expectedEndTime || null);
        setTimeRemaining(rem);
        if (!activeTimer.isPaused && activeTimer.expectedEndTime) showCompletionNotification(true);
        syncProfileSession(activeTimer.isPaused, rem, activeTimer.expectedEndTime || Date.now() + rem * 1000, targetCoOpId);
      }
      hasInitializedRef.current = true;
      lastInitKeyRef.current = initKey;
    } catch (e) {
      console.error("Timer initialization failed:", e);
    } finally {
      setSyncComplete(true);
    }
  }, [taskName, effectiveDuration, category, color, startTimer, isInitialized, expectedEndTime, resolvedCoOpSessionId, forceRestart, autoStart]);

  useEffect(() => {
    if (!session || !resolvedCoOpSessionId || session.id !== resolvedCoOpSessionId || !syncComplete || !user) return;
    if (session.status === "waiting" && !isPaused && session.createdBy === user.uid) {
      updateSession({ status: "running", isPaused: false, expectedEndTime: expectedEndTimeRef.current || Date.now() + timeRemainingRef.current * 1000, startTime: Date.now() });
      return;
    }
    const key = `${session.id}_${session.status}_${session.isPaused}_${session.remainingSeconds}_${session.expectedEndTime}_${session.timeLeftWhenPaused}_${session.lastActionBy}_${session.updatedAtMillis || ""}`;
    if (lastSyncedSessionSnapshotRef.current === key || session.lastActionBy === user.uid) return;
    lastSyncedSessionSnapshotRef.current = key;

    const pPaused = session.status === "PAUSED" || session.status === "waiting" || session.isPaused === true;
    const pRunning = (session.status === "RUNNING" || session.status === "running") && !session.isPaused;
    if (pPaused && !isPaused) {
      const rem = session.remainingSeconds ?? session.timeLeftWhenPaused ?? timeRemainingRef.current;
      setIsPaused(true); timeRemainingRef.current = rem; setTimeRemaining(rem); expectedEndTimeRef.current = null;
      updateTimer({ isPaused: true, timeLeftWhenPaused: rem }, rem);
      toast({ title: "Partner Paused ⏸️", description: "Timer paused in lockstep with focus partner." });
    } else if (pRunning && isPaused) {
      const rem = session.remainingSeconds ?? session.timeLeftWhenPaused ?? timeRemainingRef.current;
      const nextEnd = session.expectedEndTime || Date.now() + rem * 1000;
      setIsPaused(false); timeRemainingRef.current = rem; setTimeRemaining(rem); expectedEndTimeRef.current = nextEnd;
      updateTimer({ isPaused: false, expectedEndTime: nextEnd }, rem);
      toast({ title: "Partner Resumed ▶️", description: "Timer resumed in lockstep with focus partner." });
    } else if (session.isPaused !== isPaused) {
      setIsPaused(session.isPaused);
      updateTimer({ isPaused: session.isPaused }, session.timeLeftWhenPaused || undefined);
      syncProfileSession(session.isPaused, session.timeLeftWhenPaused || timeRemainingRef.current, session.expectedEndTime || Date.now() + timeRemainingRef.current * 1000, session.id);
    }

    if (session.status === "running" && session.expectedEndTime && session.expectedEndTime > Date.now()) {
      const diff = Math.max(0, Math.round((session.expectedEndTime - Date.now()) / 1000));
      if (Math.abs(diff - timeRemainingRef.current) > 1) {
        timeRemainingRef.current = diff; setTimeRemaining(diff);
        updateTimer({ isPaused: false, expectedEndTime: session.expectedEndTime }, diff);
      }
      expectedEndTimeRef.current = session.expectedEndTime;
    } else if (session.status === "finished" && !isFinishedRef.current) {
      setIsFinished(true); setFlashState("none"); expectedEndTimeRef.current = null; clearTimer(); clearProfileSession();
    }
  }, [session, resolvedCoOpSessionId, syncComplete, user, isPaused, updateTimer, clearTimer, updateSession, toast, syncProfileSession, clearProfileSession]);

  const completeCountdown = useCallback((withHapticAndRemote: boolean) => {
    setIsFinished(true);
    setFlashState("continuous");
    playFinish();
    if (withHapticAndRemote) {
      triggerHaptic([300, 100, 300]);
      if (session || resolvedCoOpSessionId) updateSession({ status: "finished" });
      clearProfileSession();
    }
    showCompletionNotification(false);
    clearTimer();
  }, [playFinish, triggerHaptic, session, resolvedCoOpSessionId, updateSession, clearProfileSession, showCompletionNotification, clearTimer]);

  useEffect(() => {
    if (!syncComplete || isPaused || isFinished || timeRemainingRef.current <= 0) {
      if (isPaused || isFinished || timeRemainingRef.current <= 0) expectedEndTimeRef.current = null;
      return;
    }
    if (!expectedEndTimeRef.current || expectedEndTimeRef.current <= Date.now()) {
      expectedEndTimeRef.current = Date.now() + timeRemainingRef.current * 1000;
    }
    const interval = setInterval(() => {
      if (!expectedEndTimeRef.current) return;
      const diff = Math.max(0, Math.round((expectedEndTimeRef.current - Date.now()) / 1000));
      timeRemainingRef.current = diff;
      setTimeRemaining(diff);
      if (isHydrationTask) { try { setHydrationVolume(Math.min(1.0, diff / 15.0)); } catch {} }
      if (focusInterval && diff > 0 && expectedEndTimeRef.current) {
        const elapsedSecs = Math.round(effectiveDuration * 60) - diff;
        const intervalSecs = focusInterval * 60;
        const idx = Math.floor(elapsedSecs / intervalSecs);
        if (idx > 0 && idx !== lastIntervalTriggerRef.current && elapsedSecs >= idx * intervalSecs) {
          lastIntervalTriggerRef.current = idx;
          playTick();
          triggerHaptic([100]);
          setFlashState("three-times");
          setTimeout(() => setFlashState("none"), 3000);
        }
      }
      if (diff <= 0) completeCountdown(true);
      else if (diff <= 10) {
        setFlashState("continuous");
        if (lastTickRef.current !== diff) {
          lastTickRef.current = diff;
          playTick();
          triggerHaptic(diff === 10 ? [100, 400, 100, 400] : [100]);
        }
      } else if (diff <= 11) setFlashState("none");
    }, 500);
    return () => clearInterval(interval);
  }, [isPaused, isFinished, syncComplete, isHydrationTask, focusInterval, effectiveDuration, playTick, triggerHaptic, completeCountdown, setHydrationVolume]);

  useEffect(() => {
    const onVis = () => {
      if (document.visibilityState !== "visible" || isFinishedRef.current || showMotivationalDialogRef.current) return;
      if (activeTimer && (activeTimer.taskName || "").toLowerCase().trim() === taskName.toLowerCase().trim()) {
        if (activeTimer.isPaused) {
          const rem = Math.max(0, Math.round(activeTimer.timeLeftWhenPaused ?? timeRemainingRef.current));
          setIsPaused(true); expectedEndTimeRef.current = null; timeRemainingRef.current = rem; setTimeRemaining(rem);
          return;
        }
        if (activeTimer.expectedEndTime) {
          const diff = Math.max(0, Math.round((activeTimer.expectedEndTime - Date.now()) / 1000));
          expectedEndTimeRef.current = activeTimer.expectedEndTime; timeRemainingRef.current = diff; setTimeRemaining(diff);
          if (diff <= 0) completeCountdown(false);
          return;
        }
      }
      if (!isPaused && !isFinished && expectedEndTimeRef.current) {
        const diff = Math.max(0, Math.round((expectedEndTimeRef.current - Date.now()) / 1000));
        timeRemainingRef.current = diff; setTimeRemaining(diff);
        if (diff <= 0) completeCountdown(false);
      }
    };
    document.addEventListener("visibilitychange", onVis);
    return () => document.removeEventListener("visibilitychange", onVis);
  }, [isPaused, isFinished, activeTimer, taskName, completeCountdown]);

  useEffect(() => {
    if (!syncComplete || !hasInitializedRef.current || lastRemoteUpdateAt === 0 || isFinishedRef.current || showMotivationalDialogRef.current) return;
    if (!activeTimer) {
      expectedEndTimeRef.current = null; setIsPaused(true);
      toast({ title: "Session Ended", description: "Active timer was stopped on another device." });
      router.replace("/");
      return;
    }
    if ((activeTimer.taskName || "").toLowerCase().trim() !== taskName.toLowerCase().trim()) {
      const p = new URLSearchParams({ task: activeTimer.taskName, duration: String(activeTimer.initialDuration || 25) });
      if (activeTimer.category) p.set("category", activeTimer.category);
      if (activeTimer.color) p.set("color", activeTimer.color);
      if (activeTimer.coOpSessionId) p.set("coOpSessionId", activeTimer.coOpSessionId);
      if (activeTimer.isPaused && activeTimer.timeLeftWhenPaused !== undefined) {
        p.set("seconds", String(Math.round(activeTimer.timeLeftWhenPaused)));
        p.set("isPaused", "true");
      } else if (activeTimer.expectedEndTime) p.set("expectedEndTime", String(activeTimer.expectedEndTime));
      toast({ title: "Synced Active Timer 🔄", description: `Switched to "${activeTimer.taskName}" running on your account.` });
      router.replace(`/timer?${p.toString()}`);
      return;
    }
    if (activeTimer.isPaused) {
      const rem = Math.max(0, Math.round(activeTimer.timeLeftWhenPaused ?? timeRemainingRef.current));
      setIsPaused(true); expectedEndTimeRef.current = null; timeRemainingRef.current = rem; setTimeRemaining(rem);
    } else if (activeTimer.expectedEndTime) {
      const rem = Math.max(0, Math.round((activeTimer.expectedEndTime - Date.now()) / 1000));
      setIsPaused(false); expectedEndTimeRef.current = activeTimer.expectedEndTime; timeRemainingRef.current = rem; setTimeRemaining(rem);
    }
  }, [lastRemoteUpdateAt, activeTimer, syncComplete, taskName, router, toast]);

  const handleStartSuggestedTask = () => {
    if (!suggestedTask) return;
    let matched: any = userRoutine.find((t) => t.name.toLowerCase() === suggestedTask.toLowerCase());
    if (!matched) {
      for (const profile in defaultRoutines.routines) {
        const found = defaultRoutines.routines[profile as keyof typeof defaultRoutines.routines].find((t) => t.name.toLowerCase() === suggestedTask.toLowerCase());
        if (found) { matched = found; break; }
      }
    }
    let durationVal = matched ? String(matched.duration) : "25";
    let categoryVal = matched?.category || category;
    const colorVal = resolveCategoryColor(matched?.category) || color;
    if (!matched) {
      const lower = suggestedTask.toLowerCase();
      if (lower.includes("glass of water")) { durationVal = "1"; categoryVal = "Hydration"; }
      else if (/water|hydrat|drink/.test(lower)) { durationVal = "5"; categoryVal = "Hydration"; }
      else if (/stretch|breathe|meditat|eye/.test(lower)) { durationVal = "5"; categoryVal = "Health & Wellness"; }
    }
    const params = new URLSearchParams({ task: suggestedTask, duration: durationVal, forceRestart: "true", autoStart: "true" });
    if (categoryVal) params.set("category", categoryVal);
    if (colorVal) params.set("color", colorVal);
    setShowMotivationalDialog(false);
    router.replace(`/timer?${params.toString()}`);
  };

  const formatTime = (s: number) => {
    const h = Math.floor(s / 3600);
    const m = Math.floor((s % 3600) / 60);
    const sec = s % 60;
    return h > 0 ? `${h}:${m.toString().padStart(2, "0")}:${sec.toString().padStart(2, "0")}` : `${m.toString().padStart(2, "0")}:${sec.toString().padStart(2, "0")}`;
  };

  const totalSecs = Math.round(effectiveDuration * 60);
  const progress = totalSecs > 0 ? (timeRemaining / totalSecs) * 100 : 0;
  const hour = currentDate ? currentDate.getHours() : 12;
  const WeatherIcon = weatherData ? getWeatherIcon(weatherData.code, hour < 6 || hour > 19) : Cloud;
  const isContinuousFlashing = flashState === "continuous" || (isFinished && timeRemaining <= 0 && !showMotivationalDialog);
  const breathUI = BREATH_META[breathingPhase];
  const eyeUI = EYE_META[eyePhase];

  return (
    <main
      onClick={() => { showUI(); ensureAudioInitialized(); }}
      onMouseMove={() => { showUI(); ensureAudioInitialized(); }}
      className={cn(
        "dark relative flex min-h-screen w-full flex-col items-center justify-start p-4 sm:p-6 md:p-8 transition-all duration-300 ease-in-out text-white bg-[#0c0d0e] overflow-hidden",
        flashState === "three-times" && "border-emerald-500/80 ring-4 ring-emerald-500/20 shadow-[0_0_50px_rgba(16,185,129,0.35)]"
      )}
      style={{ "--timer-primary-color": "hsl(var(--primary))", "--flash-color": isContinuousFlashing ? "hsl(0 0% 100% / 0.95)" : "hsl(var(--primary) / 0.45)" } as React.CSSProperties}
    >
      <div
        className={cn("absolute inset-0 pointer-events-none transition-opacity duration-1000 ease-in-out opacity-0 z-0", {
          "animate-flash-continuous": isContinuousFlashing,
          "animate-flash-three-times": flashState === "three-times",
          "animate-flash-breathing": flashState === "breathing",
        })}
        style={{
          background: isContinuousFlashing
            ? "radial-gradient(circle, rgba(255, 255, 255, 0.65) 0%, rgba(255, 255, 255, 0.9) 70%, #ffffff 100%)"
            : "radial-gradient(circle, hsl(var(--background) / 0.15) 0%, var(--flash-color) 70%, var(--flash-color) 100%)",
        }}
      />

      <div className={cn("w-full max-w-4xl relative flex items-center justify-center py-2 sm:py-4 transition-opacity duration-300 z-10", !isUIVisible && "opacity-30")}>
        <div className="flex items-center gap-3 sm:gap-6 text-foreground/90 scale-90 sm:scale-100 origin-top">
          <div className="flex flex-col items-center">
            <span className="text-2xl sm:text-3xl font-bold font-headline">{currentDate ? format(currentDate, "p") : "--:--"}</span>
            <span className="text-xs sm:text-sm uppercase tracking-widest opacity-60">{currentDate ? format(currentDate, "EEEE, MMM d") : "---"}</span>
          </div>
          {weatherData && (
            <div className="flex items-center gap-2 pl-3 sm:pl-6 border-l border-white/20">
              <WeatherIcon className="h-6 w-6 sm:h-8 sm:w-8 text-primary" />
              <div className="flex flex-col">
                <span data-weather-indicator className="text-xl font-bold">{weatherData.temp}°</span>
                <span className="text-[10px] sm:text-xs uppercase opacity-70 tracking-tighter max-w-[80px] sm:max-w-none truncate">{location}</span>
              </div>
            </div>
          )}
        </div>
        <div className="absolute right-0 sm:right-2 top-1/2 -translate-y-1/2"><VoiceInput /></div>
      </div>

      <div className="relative z-10 flex-1 flex w-full max-w-4xl flex-col items-center justify-center text-center py-2 sm:py-6">
        <h2 className="mb-2 text-sm sm:text-xl font-medium text-foreground/80 uppercase tracking-[0.2em] opacity-50" style={{ textShadow: isContinuousFlashing ? "0 2px 10px rgba(0,0,0,0.6)" : undefined }}>
          {category || "Focus Session"}
        </h2>
        <h1
          className={cn(
            "font-bold tracking-tight text-foreground font-headline transition-all duration-300 px-4",
            isBreathingTask || isEyeExerciseTask
              ? taskName.length > 20 ? "mb-2 sm:mb-3 text-2xl sm:text-3xl md:text-4xl" : "mb-2 sm:mb-4 text-3xl sm:text-4xl md:text-5xl"
              : taskName.length > 20 ? "mb-4 sm:mb-8 text-3xl sm:text-5xl md:text-6xl" : "mb-4 sm:mb-8 text-4xl sm:text-6xl md:text-7xl lg:text-8xl"
          )}
          style={{ textShadow: isContinuousFlashing ? "0 4px 20px rgba(0,0,0,0.8)" : undefined }}
        >
          {taskName}
        </h1>

        <div className="mb-4 sm:mb-8 flex flex-col items-center justify-center w-full">
          {!syncComplete ? (
            <div className="flex flex-col items-center justify-center p-12">
              <Loader2 className="h-12 w-12 animate-spin text-primary opacity-50" />
              <p className="text-xs mt-4 opacity-50 font-code tracking-widest">SYNCING SESSION...</p>
            </div>
          ) : (
            <div className="flex flex-col items-center justify-center w-full max-w-4xl px-4">
              {(isBreathingTask || isEyeExerciseTask) && (
                <div className={cn("mb-6 inline-flex items-center gap-3 px-5 py-2 rounded-full backdrop-blur-xl transition-all duration-700 animate-in fade-in zoom-in-95", isBreathingTask ? "border border-primary/25 bg-black/40 shadow-[0_4px_30px_rgba(0,0,0,0.5)]" : "border border-amber-500/30 bg-black/50 shadow-[0_4px_30px_rgba(245,158,11,0.15)]")}>
                  <span className="relative flex h-2 w-2">
                    <span className={cn("animate-ping absolute inline-flex h-full w-full rounded-full opacity-75", isBreathingTask ? breathUI.dot : eyePhase === "close-eyes" ? "bg-emerald-400" : eyePhase === "blink" ? "bg-sky-400" : "bg-amber-400")} />
                    <span className={cn("relative inline-flex rounded-full h-2 w-2", isBreathingTask ? breathUI.dot : eyePhase === "close-eyes" ? "bg-emerald-400" : eyePhase === "blink" ? "bg-sky-400" : "bg-amber-400")} />
                  </span>
                  <span className={cn("font-bold uppercase font-mono text-xs", isBreathingTask ? "tracking-[0.25em] text-primary" : "tracking-[0.22em] text-amber-400")}>
                    {isBreathingTask ? breathUI.label : eyeUI.title}
                  </span>
                  <span className={isBreathingTask ? "text-primary/30" : "text-amber-400/30"}>•</span>
                  <span className={cn("text-xs font-medium tracking-wide", isBreathingTask ? "text-foreground/90" : "text-amber-100/90")}>
                    {isBreathingTask ? breathUI.desc : eyeUI.desc}
                  </span>
                </div>
              )}

              <div className="flex flex-col md:flex-row items-center justify-center gap-4 sm:gap-6 md:gap-8 lg:gap-10 w-full">
                {(isBreathingTask || isEyeExerciseTask) && (
                  <div className="w-44 h-44 sm:w-52 sm:h-52 md:w-56 md:h-56 lg:w-60 lg:h-60 rounded-3xl shrink-0 border border-amber-500/25 bg-gradient-to-b from-amber-500/[0.07] via-slate-950/80 to-black/90 backdrop-blur-2xl shadow-[0_12px_45px_rgba(0,0,0,0.6),0_0_40px_rgba(245,158,11,0.08)] flex flex-col items-center justify-center p-3 sm:p-4 relative overflow-hidden transition-all duration-700">
                    <div
                      className="absolute inset-0 pointer-events-none"
                      style={{
                        background: "radial-gradient(circle at center, rgba(245, 158, 11, 0.18) 0%, rgba(245, 158, 11, 0.04) 50%, transparent 75%)",
                        opacity: (isBreathingTask && breathingPhase === "hold") || (isEyeExerciseTask && eyePhase === "close-eyes") ? 1 : 0.7,
                        transform: (isBreathingTask && breathingPhase === "hold") || (isEyeExerciseTask && eyePhase === "focus-near-far") ? "scale(1.25)" : "scale(1)",
                        transition: "all 3000ms cubic-bezier(0.4, 0, 0.2, 1)",
                      }}
                    />
                    <div className="absolute inset-0 flex items-center justify-center pointer-events-none opacity-20">
                      <div className="w-[85%] h-[85%] rounded-full border border-amber-400/30 border-dashed animate-[spin_60s_linear_infinite]" />
                      <div className="absolute w-[68%] h-[68%] rounded-full border border-amber-300/20" />
                      <div className="absolute w-[50%] h-[50%] rounded-full border border-amber-400/15 border-dotted animate-[spin_40s_linear_infinite_reverse]" />
                    </div>

                    {isBreathingTask && (
                      <>
                        <div className="relative w-full h-full flex items-center justify-center z-0 overflow-visible">
                          <div className="relative w-28 h-28 sm:w-32 sm:h-32 flex items-center justify-center">
                            {Array.from({ length: 12 }).map((_, i) => (
                              <div
                                key={i}
                                className="absolute w-16 h-16 rounded-full"
                                style={{
                                  transform: `rotate(${i * 30 + breathUI.rotateExtra}deg) translateY(-${breathUI.translateY}px) scale(${breathUI.scale})`,
                                  background: "radial-gradient(circle at center, rgba(245, 222, 190, 0.35) 0%, rgba(245, 158, 11, 0.12) 60%, rgba(245, 158, 11, 0.02) 100%)",
                                  border: "1px solid rgba(245, 222, 190, 0.25)",
                                  mixBlendMode: "screen",
                                  opacity: breathUI.opacity,
                                  boxShadow: breathingPhase === "hold" ? "0 0 20px rgba(245, 222, 190, 0.3)" : "none",
                                  transition: "all 4000ms cubic-bezier(0.4, 0, 0.2, 1)",
                                }}
                              />
                            ))}
                          </div>
                        </div>
                        <div className="absolute bottom-5 inset-x-0 flex justify-center z-10 pointer-events-none">
                          <div className="flex items-center gap-2 px-3.5 py-1 rounded-full bg-black/40 border border-primary/20 backdrop-blur-md text-[10px] font-mono tracking-widest text-primary/70 uppercase">
                            {(["inhale", "hold", "exhale"] as const).map((ph, i) => (
                              <React.Fragment key={ph}>
                                {i > 0 && <span className="text-white/20">•</span>}
                                <span className={cn("w-1.5 h-1.5 rounded-full transition-colors duration-500", breathingPhase === ph ? BREATH_META[ph].activeDot : "bg-white/20")} />
                                <span>{ph === "inhale" ? "IN" : ph === "hold" ? "HOLD" : "OUT"}</span>
                              </React.Fragment>
                            ))}
                          </div>
                        </div>
                      </>
                    )}

                    {isEyeExerciseTask && (
                      <>
                        <div className="relative w-full h-full flex items-center justify-center z-0 overflow-visible">
                          <div className="relative w-44 h-32 sm:w-52 sm:h-36 flex items-center justify-center">
                            <svg viewBox="0 0 200 120" className="w-full h-full overflow-visible drop-shadow-[0_4px_24px_rgba(245,158,11,0.25)]">
                              <defs>
                                <linearGradient id="scleraGrad" x1="0%" y1="0%" x2="0%" y2="100%">
                                  <stop offset="0%" stopColor="#1e2430" stopOpacity="0.96" /><stop offset="50%" stopColor="#12161f" stopOpacity="0.98" /><stop offset="100%" stopColor="#090b10" stopOpacity="1" />
                                </linearGradient>
                                <radialGradient id="eyeballSphereGrad" cx="50%" cy="50%" r="50%">
                                  <stop offset="0%" stopColor="#2a3142" stopOpacity="0.55" /><stop offset="70%" stopColor="#151922" stopOpacity="0.35" /><stop offset="100%" stopColor="#090b10" stopOpacity="0" />
                                </radialGradient>
                                <radialGradient id="irisGrad" cx="50%" cy="50%" r="50%">
                                  <stop offset="0%" stopColor="#fef3c7" /><stop offset="45%" stopColor="#f59e0b" /><stop offset="85%" stopColor="#b45309" /><stop offset="100%" stopColor="#451a03" />
                                </radialGradient>
                                <linearGradient id="lidGrad" x1="0%" y1="0%" x2="0%" y2="100%">
                                  <stop offset="0%" stopColor="#020617" /><stop offset="100%" stopColor="#0f172a" />
                                </linearGradient>
                                <clipPath id="eyeOpeningClip"><path d="M 8 60 C 42 6, 158 6, 192 60 C 158 114, 42 114, 8 60 Z" /></clipPath>
                              </defs>
                              <path d="M 4 60 C 38 -2, 162 -2, 196 60 C 162 122, 38 122, 4 60 Z" fill="none" stroke="rgba(245, 158, 11, 0.25)" strokeWidth="1.2" strokeDasharray="4 4" className="opacity-60" />
                              <path d="M 8 60 C 42 6, 158 6, 192 60 C 158 114, 42 114, 8 60 Z" fill="url(#scleraGrad)" stroke="rgba(251, 191, 36, 0.5)" strokeWidth="1.6" />
                              <g clipPath="url(#eyeOpeningClip)">
                                <line x1="20" y1="60" x2="180" y2="60" stroke="rgba(245, 158, 11, 0.1)" strokeWidth="1" strokeDasharray="3 3" />
                                <line x1="100" y1="14" x2="100" y2="106" stroke="rgba(245, 158, 11, 0.1)" strokeWidth="1" strokeDasharray="3 3" />
                                <g style={{ transform: eyeUI.transform, transition: eyePhase === "roll" ? "none" : "transform 0.65s cubic-bezier(0.34, 1.25, 0.64, 1)" }} className={cn("origin-center", eyePhase === "roll" && "animate-eye-orbit")}>
                                  <circle cx="100" cy="60" r="36" fill="url(#eyeballSphereGrad)" stroke="rgba(255, 255, 255, 0.05)" strokeWidth="0.75" />
                                  <circle cx="100" cy="60" r={eyePhase === "focus-near-far" ? 23 : 19.5} fill="rgba(245, 158, 11, 0.24)" className="transition-all duration-700" />
                                  <circle cx="100" cy="60" r={eyePhase === "focus-near-far" ? 20 : 17} fill="url(#irisGrad)" stroke="rgba(254, 243, 199, 0.65)" strokeWidth="1.1" className="transition-all duration-700 shadow-lg" />
                                  {Array.from({ length: 16 }).map((_, idx) => {
                                    const rad = (idx * 22.5 * Math.PI) / 180;
                                    return <line key={idx} x1={100 + Math.cos(rad) * 7.5} y1={60 + Math.sin(rad) * 7.5} x2={100 + Math.cos(rad) * 15.5} y2={60 + Math.sin(rad) * 15.5} stroke="rgba(254, 243, 199, 0.35)" strokeWidth="0.7" />;
                                  })}
                                  <circle cx="100" cy="60" r={eyePhase === "focus-near-far" ? 9 : eyePhase === "close-eyes" ? 5 : 6.5} fill="#000000" stroke="rgba(245, 158, 11, 0.5)" strokeWidth="0.9" className="transition-all duration-700" />
                                  <circle cx="95.5" cy="55" r="2.3" fill="#ffffff" className="opacity-90" />
                                  <circle cx="104.5" cy="64.5" r="1.2" fill="#fde68a" className="opacity-75" />
                                </g>
                                <path d={eyePhase === "close-eyes" ? "M 6 60 C 42 66, 158 66, 194 60 L 194 0 L 6 0 Z" : eyePhase === "blink" ? "M 6 60 C 42 46, 158 46, 194 60 L 194 0 L 6 0 Z" : "M 6 60 C 42 4, 158 4, 194 60 L 194 0 L 6 0 Z"} fill="url(#lidGrad)" stroke="rgba(245, 158, 11, 0.7)" strokeWidth="1.5" style={{ transition: "d 0.35s cubic-bezier(0.4, 0, 0.2, 1)" }} />
                                <path d={eyePhase === "close-eyes" ? "M 6 60 C 42 56, 158 56, 194 60 L 194 120 L 6 120 Z" : eyePhase === "blink" ? "M 6 60 C 42 74, 158 74, 194 60 L 194 120 L 6 120 Z" : "M 6 60 C 42 116, 158 116, 194 60 L 194 120 L 6 120 Z"} fill="url(#lidGrad)" stroke="rgba(245, 158, 11, 0.7)" strokeWidth="1.5" style={{ transition: "d 0.35s cubic-bezier(0.4, 0, 0.2, 1)" }} />
                              </g>
                            </svg>
                          </div>
                        </div>
                        <div className="absolute bottom-3 inset-x-0 flex justify-center z-20 pointer-events-none">
                          <div className="flex items-center gap-1.5 px-3 py-0.5 rounded-full bg-black/60 border border-amber-500/25 backdrop-blur-md text-[9px] font-mono tracking-wider text-amber-300/80 uppercase shadow-md">
                            {EYE_PHASES.map((step, i) => (
                              <React.Fragment key={step}>
                                {i > 0 && <span className="text-white/15 text-[7px]">•</span>}
                                <span className={cn("transition-all duration-300 text-[8px] sm:text-[9px]", eyePhase === step ? "text-amber-300 font-bold drop-shadow-[0_0_6px_rgba(245,158,11,0.8)] scale-105" : "text-white/30")}>
                                  {EYE_META[step].pill}
                                </span>
                              </React.Fragment>
                            ))}
                          </div>
                        </div>
                      </>
                    )}
                  </div>
                )}

                <CircularProgress progress={progress} isUIVisible={isUIVisible}>
                  <div className="relative flex flex-col items-center justify-center gap-4 transition-all duration-300">
                    <div className={cn("font-code font-bold text-white transition-all duration-300 tracking-tight leading-none", timeRemaining >= 3600 ? "text-3xl sm:text-4xl md:text-5xl" : "text-4xl sm:text-5xl md:text-6xl")} style={{ textShadow: "0 4px 24px rgba(0,0,0,0.95)" }}>
                      {formatTime(timeRemaining)}
                    </div>
                    <div className={cn("flex items-center justify-center gap-4 transition-opacity duration-300", isUIVisible ? "opacity-100" : "opacity-0")}>
                      <DwellButton onDwellTrigger={handleSkipTask} size="icon" variant="ghost" title="Skip Task (Dwell 1.5s or Click)" className="w-12 h-12 rounded-full bg-white/10 hover:bg-white/20 active:scale-95 transition-transform">
                        <SkipForward className="h-5 w-5 text-white" />
                      </DwellButton>
                      <DwellButton onDwellTrigger={() => togglePause()} size="icon" variant="ghost" title={isPaused ? "Resume (Dwell 1.5s or Click)" : "Pause (Dwell 1.5s or Click)"} className="w-12 h-12 rounded-full bg-white/10 hover:bg-white/20 active:scale-95 transition-transform">
                        {isPaused ? <Play className="h-6 w-6 text-white" /> : <Pause className="h-6 w-6 text-white" />}
                      </DwellButton>
                      <DwellButton onDwellTrigger={handleEndEarly} variant="ghost" size="icon" title="End Task (Dwell 1.5s or Click)" className="w-12 h-12 rounded-full bg-destructive/40 hover:bg-destructive/60 active:scale-95 transition-transform">
                        <Square className="h-6 w-6 text-white" />
                      </DwellButton>
                    </div>
                  </div>
                </CircularProgress>
              </div>
            </div>
          )}
        </div>

        <div className={cn("fixed bottom-24 right-8 z-50 transition-all duration-300", !isUIVisible && "opacity-0 pointer-events-none translate-y-4")}>
          <Sheet>
            <SheetTrigger asChild>
              <Button variant="outline" size="icon" className="h-12 w-12 rounded-full bg-background/50 backdrop-blur-md border-primary/20 shadow-lg hover:scale-110 transition-transform">
                <Music className="h-6 w-6 text-primary" />
              </Button>
            </SheetTrigger>
            <SheetContent side="right" className="w-[300px] sm:w-[400px] border-l-primary/10 bg-background/95 backdrop-blur-xl">
              <SheetHeader>
                <SheetTitle className="flex items-center gap-2 font-headline text-2xl"><Settings2 className="h-6 w-6 text-primary" />Live Customization</SheetTitle>
                <SheetDescription>Adjust your focus environment and interval alerts in real-time.</SheetDescription>
              </SheetHeader>
              <div className="mt-8 space-y-8">
                <div className="space-y-4">
                  <Label className="text-lg font-medium flex items-center gap-2"><Bell className="h-5 w-5 text-primary" />Focus Interval Alerts</Label>
                  <div className="space-y-3 pl-4 border-l-2 border-primary/20 py-2">
                    <Label className="text-xs uppercase tracking-widest opacity-60">Notify me every:</Label>
                    <div className="flex flex-wrap gap-2">
                      {[null, 5, 10, 15, 30].map((v) => (
                        <Button key={String(v)} variant={focusInterval === v ? "default" : "outline"} size="sm" onClick={() => setFocusInterval(v)}>
                          {v === null ? "Off" : `${v}m`}
                        </Button>
                      ))}
                    </div>
                  </div>
                </div>
                <LiveAudioControl id="live-ambient-switch" title="Ambient Noise" Icon={Cloud} enabled={isAmbientEnabled} onToggle={setAmbientEnabled} items={ambientSounds} selected={selectedAmbient} onSelect={setSelectedAmbient} volume={ambientVolume} onVolume={setAmbientVolume} itemLabel="Soundscape" />
                <LiveAudioControl id="live-soundtrack-switch" title="Focus Soundtrack" Icon={Volume2} enabled={isSoundtrackEnabled} onToggle={setSoundtrackEnabled} items={soundtracks} selected={selectedSoundtrack} onSelect={setSelectedSoundtrack} volume={soundtrackVolume} onVolume={setSoundtrackVolume} gridCols="grid-cols-1" itemLabel="Track" borderTop />
              </div>
            </SheetContent>
          </Sheet>
        </div>
      </div>

      <AlertDialog open={showExitWarning} onOpenChange={setShowExitWarning}>
        <AlertDialogContent onOpenAutoFocus={(e) => e.preventDefault()} onCloseAutoFocus={(e) => e.preventDefault()}>
          <AlertDialogHeader>
            <AlertDialogTitle className="font-headline text-2xl">End task early?</AlertDialogTitle>
            <AlertDialogDescription>Are you sure you want to leave? Your timer will be stopped. Would you like to save your progress so far?</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2 w-full">
              <AlertDialogCancel onClick={() => setShowExitWarning(false)}>Keep going</AlertDialogCancel>
              <AlertDialogAction className="bg-red-600 hover:bg-red-700" onClick={() => { setShowExitWarning(false); if (session) updateSession({ status: "finished" }); clearTimer(); clearProfileSession(); router.replace("/"); }}>Exit without saving</AlertDialogAction>
              <AlertDialogAction className="bg-blue-600 hover:bg-blue-700" onClick={() => { setShowExitWarning(false); handleSaveTask(false); }}>Save progress &amp; Exit</AlertDialogAction>
            </div>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <AlertDialog open={isFinished}>
        <AlertDialogContent onOpenAutoFocus={(e) => e.preventDefault()} onCloseAutoFocus={(e) => e.preventDefault()} className="w-[92vw] sm:max-w-md max-h-[90dvh] overflow-y-auto p-5 sm:p-6 rounded-2xl sm:rounded-3xl">
          <AlertDialogHeader>
            <AlertDialogTitle className="font-headline text-2xl text-foreground">Session Over!</AlertDialogTitle>
            <AlertDialogDescription className="text-sm text-muted-foreground">Did you complete your task, &quot;{taskName}&quot;?</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2.5 w-full mt-2">
              <AlertDialogCancel className="mt-0 h-11 sm:h-12 text-sm sm:text-base font-semibold rounded-2xl border-border/70 hover:bg-card/80 text-muted-foreground hover:text-foreground transition-all" onClick={() => handleSaveTask(false)}>No</AlertDialogCancel>
              <AlertDialogAction className="bg-primary hover:bg-primary/90 text-primary-foreground h-11 sm:h-12 text-sm sm:text-base font-bold rounded-2xl shadow-md shadow-primary/20 transition-all active:scale-95" onClick={() => handleSaveTask(true)}>Yes!</AlertDialogAction>
            </div>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <Dialog open={showMotivationalDialog} onOpenChange={(o) => { setShowMotivationalDialog(o); if (!o) router.replace("/"); }}>
        <DialogContent
          onOpenAutoFocus={(e) => e.preventDefault()} onCloseAutoFocus={(e) => e.preventDefault()}
          onPointerDownOutside={(e) => { e.preventDefault(); setShowMotivationalDialog(false); router.replace("/"); }}
          className="w-[92vw] sm:max-w-md max-h-[90dvh] overflow-y-auto p-5 sm:p-6 bg-background/95 backdrop-blur-2xl border border-amber-500/20 shadow-2xl rounded-2xl sm:rounded-3xl flex flex-col justify-between"
        >
          {showMotivationalDialog && <CoinParticles />}
          <DialogHeader>
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <DialogTitle className="flex items-center gap-2 font-headline text-xl sm:text-2xl text-amber-500">
                <PartyPopper className="text-amber-500 animate-bounce w-6 h-6" />Task Completed!
              </DialogTitle>
              {lastEarnedCoins > 0 && (
                <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-amber-500/15 border border-amber-500/40 text-amber-400 font-bold text-xs sm:text-sm shadow-[0_0_16px_rgba(245,158,11,0.2)]">
                  <span>🪙</span><span>+{lastEarnedCoins} DM Coins</span>
                </div>
              )}
            </div>
          </DialogHeader>
          <div className="py-3 sm:py-4 min-h-[80px] sm:min-h-[100px] flex flex-col justify-center overflow-hidden">
            {isLoadingAI ? (
              <div className="flex flex-col items-center justify-center gap-3 sm:gap-4 py-4 text-muted-foreground animate-pulse">
                <div className="flex items-center gap-2"><Loader2 className="h-5 w-5 animate-spin text-amber-400" /><p className="font-medium text-sm sm:text-base">Updating Log Book</p></div>
                <p className="text-xs opacity-70">Synthesizing your achievement...</p>
              </div>
            ) : (
              <p className="text-base sm:text-lg text-foreground leading-relaxed break-words">{motivationalMessage || "Great job finishing your task! Keep up the momentum!"}</p>
            )}
          </div>
          <div className="flex flex-col gap-2.5 sm:gap-3 mt-4 sm:mt-6 shrink-0">
            {!isLoadingAI && suggestedTask && (
              <Button onClick={handleStartSuggestedTask} className="w-full h-11 sm:h-12 text-sm sm:text-base font-bold shadow-lg transition-all active:scale-95 bg-gradient-to-r from-amber-500 to-orange-500 hover:from-amber-600 hover:to-orange-600 border-none text-white whitespace-normal break-words">
                Start: {suggestedTask}<ArrowRight className="ml-2 h-4 w-4 shrink-0" />
              </Button>
            )}
            <Button variant="outline" onClick={() => { setShowMotivationalDialog(false); router.replace("/"); }} className="w-full h-11 sm:h-12 text-sm sm:text-base font-semibold border-primary/20 hover:bg-primary/5 hover:text-primary transition-all active:scale-95">
              Back to Home
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      <style jsx global>{`
        @keyframes eye-orbit {
          0%   { transform: translate(0px, -14px); }
          25%  { transform: translate(22px, 0px); }
          50%  { transform: translate(0px, 14px); }
          75%  { transform: translate(-22px, 0px); }
          100% { transform: translate(0px, -14px); }
        }
        .animate-eye-orbit { animation: eye-orbit 3.2s cubic-bezier(0.45, 0.05, 0.55, 0.95) infinite; }
      `}</style>

      {isHydrationTask && <HydrationBackground progress={progress} />}

      {activeIntervention && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 backdrop-blur-2xl p-4 animate-in fade-in zoom-in-95">
          <div className="max-w-md w-full p-6 sm:p-8 rounded-3xl bg-neutral-950 border border-amber-500/40 text-center space-y-5 shadow-2xl">
            <div className="w-16 h-16 rounded-2xl bg-amber-500/10 border border-amber-500/30 flex items-center justify-center mx-auto text-amber-400">
              {activeIntervention === "TRIGGER_EYE_BREAK" ? <EyeIcon className="w-8 h-8 animate-pulse" /> : <WindIcon className="w-8 h-8 animate-pulse" />}
            </div>
            <div>
              <span className="text-[10px] uppercase font-bold tracking-widest text-amber-400">
                {activeIntervention === "TRIGGER_EYE_BREAK" ? "20-20-20 Eye Exercise" : "4-4-4 Box Breathing"}
              </span>
              <h3 className="text-2xl font-black text-neutral-100 mt-1">Adaptive Pacing Micro-Reset</h3>
              <p className="text-xs text-neutral-400 mt-2 leading-relaxed">Sensor telemetry detected fatigue or excessive gaze drift. Take two minutes to refresh and restore cognitive focus.</p>
            </div>
            <div className="py-2">
              <span className="text-5xl font-black font-mono text-amber-400 drop-shadow-[0_0_20px_rgba(245,158,11,0.5)]">
                {Math.floor(interventionTimeRemaining / 60)}:{(interventionTimeRemaining % 60).toString().padStart(2, "0")}
              </span>
            </div>
            <Button onClick={() => { setActiveIntervention(null); setIsPaused(false); updateTimer({ isPaused: false }, timeRemainingRef.current); }} variant="outline" className="w-full h-11 border-neutral-800 text-neutral-300 hover:bg-neutral-900">
              Skip Micro-Reset &amp; Continue Task
            </Button>
          </div>
        </div>
      )}

      <div className="hidden">
        <GazeTracker onPauseToggle={togglePause} onStop={handleEndEarly} onSkip={handleSkipTask} isPaused={isPaused} isUIVisible={false} onTelemetry={handleGazeTelemetry} />
      </div>
    </main>
  );
}

function CoinParticles({ count = 16 }: { count?: number }) {
  return (
    <div className="absolute inset-0 pointer-events-none overflow-hidden z-50">
      {Array.from({ length: count }).map((_, i) => (
        <div
          key={i}
          className="absolute bottom-[-50px] text-amber-400 select-none animate-coin-float"
          style={{
            left: `${Math.random() * 100}%`,
            fontSize: `${Math.random() * 20 + 12}px`,
            animationDuration: `${Math.random() * 2 + 2.5}s`,
            animationDelay: `${Math.random() * 1.5}s`,
            filter: "drop-shadow(0 2px 8px rgba(245, 158, 11, 0.6))",
          }}
        >
          🪙
        </div>
      ))}
      <style jsx global>{`
        @keyframes coin-float {
          0% { transform: translateY(0) rotate(0deg) scale(0.6); opacity: 0; }
          10% { opacity: 1; }
          85% { opacity: 1; }
          100% { transform: translateY(-450px) rotate(360deg) scale(1.3); opacity: 0; }
        }
        .animate-coin-float { animation-name: coin-float; animation-timing-function: cubic-bezier(0.1, 0.8, 0.2, 1); animation-fill-mode: forwards; }
      `}</style>
    </div>
  );
}
