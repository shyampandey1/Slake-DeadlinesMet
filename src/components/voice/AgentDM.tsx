"use client";

import React, { useState, useEffect, useMemo } from "react";
import { motion } from "framer-motion";
import {
  Mic,
  MicOff,
  AudioLines,
  Volume2,
  CheckCircle2,
  ChevronDown,
  X,
  Clock,
  Droplets,
  BrainCircuit,
  GripVertical,
  Search,
  CornerDownLeft,
  StretchHorizontal,
  Pill,
  Play,
  Zap,
  Coins,
  ListChecks,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { useVoiceController } from "@/hooks/useVoiceController";
import {
  searchCommandsAndTasksWithEmbeddingGemma,
  SemanticSearchMatch,
  SEMANTIC_HUD_MIN_MATCH,
} from "@/lib/semanticGate";
import {
  DAILY_LIFE_CATALOG,
  DAILY_LIFE_DOMAIN_GROUPS,
  DailyLifeDomainGroup,
  DailyLifeTaskSpec,
  findCatalogTaskById,
  searchDailyLifeCatalog,
} from "@/config/dailyLifeCatalog";
import { getTaskIcon } from "@/lib/iconMap";
import type { VoiceIntentPayload } from "@/types/voice";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { ScrollArea } from "@/components/ui/scroll-area";

function buildIntentFromCatalogSpec(spec: DailyLifeTaskSpec): VoiceIntentPayload {
  const firstUtterance = spec.utterances[0] || "";
  const override = spec.utteranceActionOverrides?.[firstUtterance.toLowerCase()];
  const hasDuration = spec.durationMinutes > 0;

  return {
    taskId: spec.taskId,
    domainGroup: spec.domainGroup,
    action: spec.intent,
    actionType: override?.actionType || spec.actionType,
    taskName:
      spec.intent === "TASK_CREATE" || spec.intent === "TASK_LOG_QUICK"
        ? spec.taskTitle
        : undefined,
    category: spec.category,
    durationMinutes: spec.durationMinutes,
    durationSeconds: hasDuration ? spec.durationMinutes * 60 : undefined,
    coinsAwarded: spec.coinsAwarded,
    earnedCoins: spec.coinsAwarded,
    extendMinutes: spec.actionType === "EXTEND" ? spec.durationMinutes : undefined,
    intervalMinutes: spec.actionType === "SET_INTERVAL" ? spec.durationMinutes : undefined,
    sensorType: override?.sensorType,
    sensorState: override?.sensorState,
    speechFeedback: spec.speechFeedback,
    confidence: 1.0,
  };
}

export default function AgentDM() {
  const [modalOpen, setModalOpen] = useState(false);
  const [nlQuery, setNlQuery] = useState("");
  const [selectedDomain, setSelectedDomain] = useState<DailyLifeDomainGroup | "ALL">("ALL");
  const [semanticMatches, setSemanticMatches] = useState<SemanticSearchMatch[]>([]);
  const constraintsRef = React.useRef<HTMLDivElement>(null);

  const {
    isOpen,
    closeAgentDM,
    agentState,
    isListening,
    isThinking,
    isExecuting,
    isSpeaking,
    isModelWarming,
    isModelReady,
    transcript,
    detectedIntent,
    startListening,
    stopListening,
    cancelListening,
    executeIntent,
    processTextCommand,
    waveformFrequencies,
    candidateTasks,
    error,
  } = useVoiceController();

  // Live EmbeddingGemma semantic search (>= HudMinMatch 0.55) when user types in Agent DM modal
  useEffect(() => {
    let active = true;
    const trimmed = nlQuery.trim();
    if (!trimmed) {
      setSemanticMatches([]);
      return;
    }

    const timer = setTimeout(async () => {
      try {
        const matches = await searchCommandsAndTasksWithEmbeddingGemma(
          trimmed,
          candidateTasks || [],
          8,
          SEMANTIC_HUD_MIN_MATCH
        );
        if (active) {
          setSemanticMatches(matches);
        }
      } catch {
        if (active) setSemanticMatches([]);
      }
    }, 100);

    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [nlQuery, candidateTasks]);

  // Filtered view of all 155 DL-001..DL-155 tasks & controls
  const filteredCatalog = useMemo(() => {
    return searchDailyLifeCatalog(nlQuery, {
      domainGroup: selectedDomain,
      tasksOnly: false,
    });
  }, [nlQuery, selectedDomain]);

  // If user taps the mic or HUD pill while speaking, interrupt and transition to LISTENING
  const handlePillClick = () => {
    if (isSpeaking) {
      cancelListening();
      startListening();
    } else if (isListening) {
      stopListening();
    } else if (agentState === "IDLE") {
      startListening();
    } else {
      setModalOpen(true);
    }
  };

  const quickActions = [
    { label: "Drink Water (1m)", icon: Droplets, phrase: "drink water" },
    { label: "Log Water (+15 SC)", icon: Droplets, phrase: "log water" },
    { label: "Bed Made (+15 SC)", icon: CheckCircle2, phrase: "bed made" },
    { label: "Take Meds (+15 SC)", icon: Pill, phrase: "take medicine" },
    { label: "Desk Stretch (5m)", icon: StretchHorizontal, phrase: "desk stretch" },
    { label: "Meditation (10m)", icon: BrainCircuit, phrase: "start meditation" },
    { label: "Pomodoro (25m)", icon: Clock, phrase: "start pomodoro" },
    { label: "Deep Work (45m)", icon: Zap, phrase: "deep work" },
  ];

  // Derive audio-reactive frequencies (16 equalizer bars)
  const activeFrequencies =
    waveformFrequencies && waveformFrequencies.length === 16
      ? waveformFrequencies
      : new Array(16).fill(0);

  if (!isOpen) {
    return null;
  }

  return (
    <>
      {/* Viewport-bounded Centered Container: prevents Tailwind translateX(-50%) conflict with Framer Motion drag */}
      <div
        ref={constraintsRef}
        className="fixed inset-0 pointer-events-none z-50 overflow-hidden pt-4 pb-24 px-3 flex justify-center items-start"
      >
        <motion.div
          drag
          dragConstraints={constraintsRef}
          dragMomentum={false}
          dragElastic={0.08}
          initial={{ opacity: 0, y: -20, scale: 0.95 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={{ opacity: 0, y: -20, scale: 0.95 }}
          className="pointer-events-auto select-none cursor-grab active:cursor-grabbing flex flex-col items-center gap-1.5 touch-none"
        >
          <div
            className={cn(
              "backdrop-blur-xl bg-slate-950/85 border border-primary/30 shadow-2xl rounded-full px-3.5 py-1.5 flex items-center gap-2.5 transition-all duration-300",
              "hover:border-primary/50 hover:shadow-[0_0_25px_rgba(245,197,66,0.25)]",
              isListening && "border-primary/80 shadow-[0_0_30px_rgba(245,197,66,0.4)] ring-2 ring-primary/30",
              isThinking && "border-blue-500/70 shadow-[0_0_30px_rgba(59,130,246,0.4)] ring-2 ring-blue-500/30",
              isSpeaking && "border-primary/80 shadow-[0_0_35px_rgba(245,197,66,0.45)] ring-2 ring-primary/40",
              isExecuting && "border-primary/90 shadow-[0_0_30px_rgba(245,197,66,0.45)]"
            )}
          >
            {/* Drag Handle Grip */}
            <div
              className="text-primary/60 hover:text-primary cursor-grab active:cursor-grabbing py-1 pr-1 flex items-center"
              title="Drag to reposition Agent DM anywhere"
            >
              <GripVertical className="w-4 h-4" />
            </div>

            {/* Central Interactive Content: Mic/Status & Label */}
            <div
              onClick={handlePillClick}
              className="flex items-center gap-2.5 cursor-pointer py-1"
            >
              {/* Status Indicator Icon */}
              <div className="relative flex items-center justify-center">
                {agentState === "IDLE" && (
                  <div className="flex items-center gap-2">
                    <span className="relative flex h-2.5 w-2.5">
                      {isModelWarming && (
                        <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-primary opacity-75" />
                      )}
                      <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-primary/80" />
                    </span>
                    <Mic className="w-3.5 h-3.5 text-primary" />
                  </div>
                )}

                {agentState === "LISTENING" && (
                  <motion.div
                    animate={{ scale: [1, 1.25, 1] }}
                    transition={{ repeat: Infinity, duration: 1.1 }}
                    className="w-3 h-3 rounded-full bg-primary shadow-[0_0_10px_rgba(245,197,66,0.6)]"
                  />
                )}

                {agentState === "THINKING" && (
                  <motion.div
                    animate={{ rotate: 360 }}
                    transition={{ repeat: Infinity, duration: 1, ease: "linear" }}
                    className="w-4 h-4 border-2 border-blue-400 border-t-transparent rounded-full shadow-[0_0_10px_#3b82f6]"
                  />
                )}

                {agentState === "EXECUTING" && (
                  <CheckCircle2 className="w-4 h-4 text-primary animate-bounce" />
                )}

                {agentState === "SPEAKING" && (
                  <Volume2 className="w-4 h-4 text-primary animate-pulse" />
                )}
              </div>

              {/* Central Label & Dynamic Waveform Equalizer */}
              <div className="flex items-center gap-2">
                {agentState === "IDLE" && (
                  <div className="flex items-center gap-1.5">
                    <span className="text-xs font-black tracking-wider uppercase bg-gradient-to-r from-amber-400 to-amber-200 bg-clip-text text-transparent font-headline">
                      Agent DM
                    </span>
                    {isModelWarming ? (
                      <span className="text-[10px] text-amber-300/90 flex items-center gap-1">
                        <span className="inline-block w-1.5 h-1.5 rounded-full bg-amber-400 animate-pulse" />
                        Getting ready...
                      </span>
                    ) : (
                      <span className="text-[10px] text-slate-400 hidden sm:inline">
                        • Tap to speak
                      </span>
                    )}
                  </div>
                )}

                {agentState === "LISTENING" && (
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-bold text-amber-300 font-mono tracking-wide">
                      {transcript ? (
                        <span className="truncate max-w-[120px] sm:max-w-[180px] inline-block font-sans text-white">
                          "{transcript}"
                        </span>
                      ) : (
                        "Listening..."
                      )}
                    </span>
                    {/* Real-time 16-bin Audio-Reactive Waveform Equalizer */}
                    <div className="flex items-center gap-[2.5px] h-5 px-1">
                      {activeFrequencies.map((freq, idx) => {
                        const barHeight = Math.max(4, Math.min(22, Math.round(freq * 22)));
                        return (
                          <div
                            key={idx}
                            style={{ height: barHeight + "px" }}
                            className="w-[2.5px] bg-gradient-to-t from-primary to-amber-300 rounded-full transition-[height] duration-75 ease-out shadow-[0_0_8px_rgba(245,197,66,0.5)]"
                          />
                        );
                      })}
                    </div>
                  </div>
                )}

                {agentState === "THINKING" && (
                  <span className="text-xs font-semibold text-blue-300 tracking-wide animate-pulse">
                    Thinking...
                  </span>
                )}

                {agentState === "EXECUTING" && (
                  <span className="text-xs font-bold text-amber-300 font-mono tracking-wide">
                    Executing...
                  </span>
                )}

                {agentState === "SPEAKING" && (
                  <div className="flex items-center gap-2.5">
                    <span className="text-xs font-bold text-amber-300 font-mono tracking-wide">
                      Agent DM
                    </span>
                    <div className="flex items-center gap-[2.5px] h-5 px-1">
                      {activeFrequencies.map((freq, idx) => {
                        const barHeight = Math.max(4, Math.min(22, Math.round(freq * 22)));
                        return (
                          <div
                            key={idx}
                            style={{ height: barHeight + "px" }}
                            className="w-[2.5px] bg-gradient-to-t from-primary to-amber-300 rounded-full transition-[height] duration-75 ease-out shadow-[0_0_8px_rgba(245,197,66,0.5)]"
                          />
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>
            </div>

            {/* Action Buttons: Modal expansion & Dedicated Touch Close button */}
            <div className="flex items-center gap-1 ml-1">
              <button
                type="button"
                onPointerDown={(e) => e.stopPropagation()}
                onTouchStart={(e) => e.stopPropagation()}
                onTouchEnd={(e) => {
                  e.stopPropagation();
                  e.preventDefault();
                  setModalOpen(true);
                }}
                onClick={(e) => {
                  e.stopPropagation();
                  setModalOpen(true);
                }}
                className="h-7 w-7 min-w-[28px] min-h-[28px] rounded-full flex items-center justify-center text-slate-400 hover:text-white hover:bg-white/10 active:bg-white/20 transition-colors cursor-pointer"
                title="Expand Agent DM Commands"
                aria-label="Expand Agent DM Commands"
              >
                <ChevronDown className="w-4 h-4" />
              </button>
              <button
                type="button"
                onPointerDown={(e) => e.stopPropagation()}
                onTouchStart={(e) => e.stopPropagation()}
                onTouchEnd={(e) => {
                  e.stopPropagation();
                  e.preventDefault();
                  closeAgentDM();
                }}
                onClick={(e) => {
                  e.stopPropagation();
                  closeAgentDM();
                }}
                className="h-7 w-7 min-w-[28px] min-h-[28px] rounded-full flex items-center justify-center text-slate-400 hover:text-red-400 hover:bg-red-500/20 active:bg-red-500/30 transition-colors cursor-pointer"
                title="Close Agent DM"
                aria-label="Close Agent DM"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Speaking Caption subtitle under HUD pill */}
          {isSpeaking && detectedIntent?.speechFeedback && (
            <motion.div
              initial={{ opacity: 0, y: -4 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0 }}
              className="px-3 py-1 bg-slate-950/80 border border-primary/20 backdrop-blur-md rounded-full shadow-lg max-w-[280px] sm:max-w-[360px] text-center"
            >
              <span className="text-[11px] text-primary font-medium truncate inline-block w-full">
                "{detectedIntent.speechFeedback}"
              </span>
            </motion.div>
          )}
        </motion.div>
      </div>

      {/* Expanded Interactive Command Modal */}
      <Dialog open={modalOpen} onOpenChange={setModalOpen}>
        <DialogContent className="bg-slate-950/95 border border-primary/30 text-white p-4 sm:p-6 rounded-3xl backdrop-blur-2xl shadow-2xl w-[95vw] sm:max-w-2xl max-h-[90dvh] !flex flex-col gap-3 overflow-hidden">
          <DialogHeader className="shrink-0 space-y-1.5">
            <DialogTitle className="flex items-center justify-between gap-2 font-headline text-lg text-white pr-6">
              <span className="flex items-center gap-2.5">
                <span className="h-8 w-8 rounded-xl bg-primary/15 border border-primary/25 flex items-center justify-center shrink-0">
                  <AudioLines className="w-4 h-4 text-primary" />
                </span>
                <span>Agent DM</span>
              </span>
              <Badge
                variant="outline"
                className="text-[11px] font-medium border-primary/30 text-primary bg-primary/10 whitespace-nowrap rounded-full px-2.5 py-0.5 shrink-0"
              >
                {DAILY_LIFE_CATALOG.length} Tasks
              </Badge>
            </DialogTitle>
            <DialogDescription className="text-slate-400 text-xs flex flex-wrap items-center justify-between gap-1.5">
              <span>Say or type any task to start a timer or log a habit.</span>
              {isModelWarming ? (
                <span className="text-[11px] text-amber-300 flex items-center gap-1.5">
                  <span className="w-1.5 h-1.5 rounded-full bg-amber-400 animate-pulse" />
                  Getting ready...
                </span>
              ) : isModelReady ? (
                <span className="text-[11px] text-emerald-400 flex items-center gap-1.5">
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-400" />
                  Ready
                </span>
              ) : null}
            </DialogDescription>
          </DialogHeader>

          <div className="flex-1 min-h-0 overflow-y-auto pr-1 space-y-3.5 pt-1">
            {/* Live Transcript / Speech Feedback */}
            <div className="p-3 rounded-2xl bg-white/5 border border-white/10 space-y-1 shrink-0">
              <div className="flex items-center justify-between text-[11px] text-slate-400 font-medium">
                <span>Voice Status</span>
                <span className="text-primary font-semibold">
                  {agentState === "IDLE"
                    ? "Ready"
                    : agentState === "LISTENING"
                    ? "Listening"
                    : agentState === "THINKING"
                    ? "Thinking"
                    : agentState === "EXECUTING"
                    ? "Starting"
                    : "Speaking"}
                </span>
              </div>
              <p className="text-xs sm:text-sm font-medium text-slate-200 min-h-[20px] truncate">
                {transcript
                  ? '"' + transcript + '"'
                  : detectedIntent?.speechFeedback || "Tap Speak or type a task below..."}
              </p>
            </div>

            {/* Task Search & Quick Command */}
            <div className="space-y-2 shrink-0">
              <span className="text-xs font-semibold text-slate-200 flex items-center gap-1.5">
                <Search className="w-3.5 h-3.5 text-primary" />
                Find or Start a Task
              </span>
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  const cmd = nlQuery.trim();
                  if (!cmd) return;

                  const directById = findCatalogTaskById(cmd);
                  if (directById) {
                    setNlQuery("");
                    setModalOpen(false);
                    await executeIntent(buildIntentFromCatalogSpec(directById));
                    return;
                  }

                  const topSem = semanticMatches[0];
                  if (
                    topSem &&
                    (topSem.similarity >= (topSem.autoExecMinMatch ?? 0.68) ||
                      (semanticMatches.length === 1 && topSem.similarity >= 0.56))
                  ) {
                    setNlQuery("");
                    setModalOpen(false);
                    await executeIntent(topSem.intent);
                    return;
                  }

                  const ok = await processTextCommand(cmd);
                  if (ok) {
                    setNlQuery("");
                    setModalOpen(false);
                  }
                }}
                className="flex gap-2"
              >
                <Input
                  value={nlQuery}
                  onChange={(e) => setNlQuery(e.target.value)}
                  placeholder="Try: drink water, make chai, wash dishes, take medicine..."
                  className="bg-white/5 border-white/15 text-xs text-white placeholder:text-slate-500 h-9 rounded-xl focus-visible:ring-primary/50"
                />
                {nlQuery && (
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={() => setNlQuery("")}
                    className="h-9 px-2.5 rounded-xl text-slate-400 hover:text-white hover:bg-white/10"
                    title="Clear search"
                  >
                    <X className="w-3.5 h-3.5" />
                  </Button>
                )}
                <Button
                  type="submit"
                  size="sm"
                  className="h-9 px-3.5 rounded-xl bg-primary hover:bg-primary/90 text-slate-950 font-bold text-xs gap-1 shrink-0"
                >
                  Start <CornerDownLeft className="w-3 h-3" />
                </Button>
              </form>

              {semanticMatches.length > 0 && (
                <div className="space-y-1.5 pt-1 max-h-36 overflow-y-auto pr-1">
                  {semanticMatches.map((m, idx) => {
                    const pct = Math.round(m.similarity * 100);
                    const isAutoExec = m.similarity >= (m.autoExecMinMatch ?? 0.68);
                    return (
                      <button
                        key={idx}
                        type="button"
                        onClick={() => {
                          setNlQuery("");
                          setModalOpen(false);
                          executeIntent(m.intent);
                        }}
                        className="w-full flex items-center justify-between px-3 py-1.5 rounded-xl bg-primary/10 hover:bg-primary/20 border border-primary/25 text-left transition-colors"
                      >
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-1.5 min-w-0">
                            <p className="text-xs font-semibold text-amber-200 truncate">{m.label}</p>
                            {m.intent.action === "TASK_LOG_QUICK" && m.intent.coinsAwarded ? (
                              <span className="text-[10px] text-emerald-300 shrink-0">
                                +{m.intent.coinsAwarded} SC
                              </span>
                            ) : null}
                          </div>
                          <p className="text-[10px] text-slate-400 truncate">
                            {m.domainGroup ? `${m.domainGroup} • ` : ""}
                            {m.intent.speechFeedback}
                          </p>
                        </div>
                        <span
                          className={cn(
                            "text-[10px] font-medium px-2.5 py-0.5 rounded-full shrink-0 ml-2",
                            isAutoExec
                              ? "text-emerald-300 bg-emerald-500/15 border border-emerald-500/30"
                              : "text-primary bg-primary/10"
                          )}
                        >
                          Start
                        </span>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Pinned Instant Quick Actions */}
            {!nlQuery.trim() && (
              <div className="space-y-1.5 shrink-0">
                <span className="text-xs font-semibold text-slate-300">
                  Quick Actions
                </span>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
                  {quickActions.map((action, i) => (
                    <Button
                      key={i}
                      variant="outline"
                      size="sm"
                      onClick={() => {
                        setModalOpen(false);
                        processTextCommand(action.phrase);
                      }}
                      className="justify-start gap-1.5 h-8 px-2.5 text-[11px] bg-white/5 border-white/10 hover:border-primary/50 hover:bg-primary/10 text-slate-200 hover:text-white rounded-xl"
                    >
                      <action.icon className="w-3.5 h-3.5 text-primary shrink-0" />
                      <span className="truncate">{action.label}</span>
                    </Button>
                  ))}
                </div>
              </div>
            )}

            {/* Complete 15-Domain Catalog Browser */}
            <div className="flex flex-col gap-2">
              <div className="flex items-center justify-between gap-2 shrink-0">
                <span className="text-xs font-semibold text-slate-300">
                  All Tasks ({filteredCatalog.length})
                </span>
                <span className="text-[11px] text-slate-400">
                  Tap any task to start
                </span>
              </div>

              {/* Domain Filter Chips */}
              <div className="flex items-center gap-1.5 overflow-x-auto pb-1 scrollbar-hide shrink-0">
                <button
                  type="button"
                  onClick={() => setSelectedDomain("ALL")}
                  className={cn(
                    "px-2.5 py-1 rounded-full text-[11px] font-medium whitespace-nowrap transition-colors border",
                    selectedDomain === "ALL"
                      ? "bg-primary text-slate-950 border-primary font-bold"
                      : "bg-white/5 text-slate-300 border-white/10 hover:border-primary/40"
                  )}
                >
                  All ({DAILY_LIFE_CATALOG.length})
                </button>
                {DAILY_LIFE_DOMAIN_GROUPS.map((group) => (
                  <button
                    key={group}
                    type="button"
                    onClick={() => setSelectedDomain(group)}
                    className={cn(
                      "px-2.5 py-1 rounded-full text-[11px] font-medium whitespace-nowrap transition-colors border",
                      selectedDomain === group
                        ? "bg-primary text-slate-950 border-primary font-bold"
                        : "bg-white/5 text-slate-300 border-white/10 hover:border-primary/40"
                    )}
                  >
                    {group}
                  </button>
                ))}
              </div>

              {/* Scrollable Catalog List */}
              <ScrollArea className="h-[220px] sm:h-[260px] w-full rounded-2xl border border-white/10 bg-white/[0.03] p-2">
                <div className="space-y-1.5 pr-2">
                  {filteredCatalog.length === 0 ? (
                    <p className="text-xs text-slate-400 text-center py-6">
                      No matching tasks for "{nlQuery}". Try another phrase or clear the search.
                    </p>
                  ) : (
                    filteredCatalog.map((item) => {
                      const ItemIcon = getTaskIcon(item.icon, ListChecks);
                      const isQuickLog = item.intent === "TASK_LOG_QUICK";
                      const isControl = item.domainGroup === "Timer & Agent Controls";
                      return (
                        <button
                          key={item.taskId}
                          type="button"
                          onClick={() => {
                            setNlQuery("");
                            setModalOpen(false);
                            executeIntent(buildIntentFromCatalogSpec(item));
                          }}
                          className="w-full flex items-center justify-between gap-2.5 px-3 py-2 rounded-xl bg-white/[0.03] hover:bg-primary/15 border border-white/10 hover:border-primary/40 text-left transition-all group"
                        >
                          <div className="flex items-center gap-2.5 min-w-0 flex-1">
                            <div className="h-7 w-7 rounded-lg bg-primary/10 border border-primary/20 flex items-center justify-center shrink-0">
                              <ItemIcon className="w-3.5 h-3.5 text-primary" />
                            </div>
                            <div className="min-w-0 flex-1">
                              <div className="flex items-center gap-1.5 min-w-0">
                                <span className="text-xs font-semibold text-slate-100 truncate">
                                  {item.taskTitle}
                                </span>
                              </div>
                              <p className="text-[10px] text-slate-400 truncate">
                                Say "{item.utterances[0]}" • {item.domainGroup}
                              </p>
                            </div>
                          </div>

                          <div className="flex items-center gap-1.5 shrink-0">
                            {item.coinsAwarded > 0 && (
                              <span className="text-[10px] font-mono text-amber-300 bg-amber-500/10 border border-amber-500/20 px-1.5 py-0.5 rounded-full flex items-center gap-0.5">
                                <Coins className="w-2.5 h-2.5" />+{item.coinsAwarded}
                              </span>
                            )}
                            {isQuickLog ? (
                              <span className="text-[10px] font-bold text-emerald-300 bg-emerald-500/15 border border-emerald-500/30 px-2 py-0.5 rounded-full">
                                Quick Log
                              </span>
                            ) : isControl ? (
                              <span className="text-[10px] font-bold text-sky-300 bg-sky-500/15 border border-sky-500/30 px-2 py-0.5 rounded-full">
                                {item.durationMinutes > 0 ? `+${item.durationMinutes}m` : "Control"}
                              </span>
                            ) : (
                              <span className="text-[10px] font-bold text-primary bg-primary/15 border border-primary/30 px-2 py-0.5 rounded-full flex items-center gap-1">
                                <Play className="w-2.5 h-2.5 fill-current" />
                                {item.durationMinutes}m
                              </span>
                            )}
                          </div>
                        </button>
                      );
                    })
                  )}
                </div>
              </ScrollArea>
            </div>
          </div>

          {/* Controller Action Buttons */}
          <div className="shrink-0 pt-2 border-t border-white/10 space-y-2">
            <div className="flex gap-2">
              <Button
                onClick={() => {
                  if (isListening) stopListening();
                  else startListening();
                }}
                className={cn(
                  "flex-1 font-bold h-10 text-xs gap-2 rounded-xl transition-all",
                  isListening
                    ? "bg-red-500/20 hover:bg-red-500/30 text-red-300 border border-red-500/40"
                    : "bg-primary hover:bg-primary/90 text-slate-950 shadow-[0_0_20px_rgba(245,197,66,0.3)]"
                )}
              >
                {isListening ? (
                  <>
                    <MicOff className="w-4 h-4" /> Stop Listening
                  </>
                ) : (
                  <>
                    <Mic className="w-4 h-4" /> Tap to Speak
                  </>
                )}
              </Button>
              <Button
                variant="outline"
                onClick={() => setModalOpen(false)}
                className="h-10 px-4 text-xs font-bold rounded-xl border-white/10 hover:bg-white/10"
              >
                Close
              </Button>
            </div>

            {error && (
              <p className="text-xs text-red-400 font-medium bg-red-500/10 px-3 py-1.5 rounded-lg border border-red-500/20">
                {error}
              </p>
            )}
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}
