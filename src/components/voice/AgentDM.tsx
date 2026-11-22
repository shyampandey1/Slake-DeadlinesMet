"use client";

import React, { useState, useEffect } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  Mic,
  MicOff,
  Sparkles,
  Volume2,
  CheckCircle2,
  ChevronDown,
  X,
  Clock,
  Droplets,
  Dumbbell,
  BrainCircuit,
  GripVertical,
  Search,
  CornerDownLeft,
  Eye,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { useVoiceController } from "@/hooks/useVoiceController";
import { useTasks } from "@/hooks/useFirestore";
import {
  searchCommandsAndTasksWithEmbeddingGemma,
  SemanticSearchMatch,
} from "@/lib/semanticGate";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

export default function AgentDM() {
  const [modalOpen, setModalOpen] = useState(false);
  const [nlQuery, setNlQuery] = useState("");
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
    error,
  } = useVoiceController();

  const { tasks } = useTasks();

  // Live EmbeddingGemma semantic search when user types in the Agent DM modal
  useEffect(() => {
    let active = true;
    const trimmed = nlQuery.trim();
    if (!trimmed) {
      setSemanticMatches([]);
      return;
    }

    const timer = setTimeout(async () => {
      try {
        const matches = await searchCommandsAndTasksWithEmbeddingGemma(trimmed, tasks || [], 4);
        if (active) {
          setSemanticMatches(matches);
        }
      } catch {
        if (active) setSemanticMatches([]);
      }
    }, 120);

    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [nlQuery, tasks]);

  // If user taps the mic or HUD pill while speaking, interrupt and transition to LISTENING
  const handlePillClick = () => {
    if (isSpeaking) {
      cancelListening();
      startListening();
    } else if (isListening) {
      stopListening();
    } else if (agentState === 'IDLE') {
      startListening();
    } else {
      setModalOpen(true);
    }
  };

  const quickActions = [
    { label: "Drink Water (1m)", icon: Droplets, phrase: "drink a glass of water" },
    { label: "Eye Exercise (2m)", icon: Eye, phrase: "eye strain exercise" },
    { label: "Log Water (+25 DM)", icon: Droplets, phrase: "log water" },
    { label: "Bed Made (+25 DM)", icon: CheckCircle2, phrase: "bed made" },
    { label: "Meditation 10m", icon: BrainCircuit, phrase: "start meditation" },
    { label: "Deep Work 45m", icon: Clock, phrase: "start deep work" },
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
                {agentState === 'IDLE' && (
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

                {agentState === 'LISTENING' && (
                  <motion.div
                    animate={{ scale: [1, 1.25, 1] }}
                    transition={{ repeat: Infinity, duration: 1.1 }}
                    className="w-3 h-3 rounded-full bg-primary shadow-[0_0_10px_rgba(245,197,66,0.6)]"
                  />
                )}

                {agentState === 'THINKING' && (
                  <motion.div
                    animate={{ rotate: 360 }}
                    transition={{ repeat: Infinity, duration: 1, ease: "linear" }}
                    className="w-4 h-4 border-2 border-blue-400 border-t-transparent rounded-full shadow-[0_0_10px_#3b82f6]"
                  />
                )}

                {agentState === 'EXECUTING' && (
                  <CheckCircle2 className="w-4 h-4 text-primary animate-bounce" />
                )}

                {agentState === 'SPEAKING' && (
                  <Volume2 className="w-4 h-4 text-primary animate-pulse" />
                )}
              </div>

              {/* Central Label & Dynamic Waveform Equalizer */}
              <div className="flex items-center gap-2">
                {agentState === 'IDLE' && (
                  <div className="flex items-center gap-1.5">
                    <span className="text-xs font-black tracking-wider uppercase bg-gradient-to-r from-amber-400 to-amber-200 bg-clip-text text-transparent font-headline">
                      Agent DM
                    </span>
                    {isModelWarming ? (
                      <span className="text-[10px] text-amber-300/90 font-mono flex items-center gap-1">
                        <span className="inline-block w-1.5 h-1.5 rounded-full bg-amber-400 animate-pulse" />
                        Readying AI
                      </span>
                    ) : (
                      <span className="text-[10px] text-slate-400 font-mono hidden sm:inline">
                        • Click to Speak
                      </span>
                    )}
                  </div>
                )}

                {agentState === 'LISTENING' && (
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
                            style={{ height: barHeight + 'px' }}
                            className="w-[2.5px] bg-gradient-to-t from-primary to-amber-300 rounded-full transition-[height] duration-75 ease-out shadow-[0_0_8px_rgba(245,197,66,0.5)]"
                          />
                        );
                      })}
                    </div>
                  </div>
                )}

                {agentState === 'THINKING' && (
                  <span className="text-xs font-bold text-blue-300 font-mono tracking-wide animate-pulse">
                    EmbeddingGemma...
                  </span>
                )}

                {agentState === 'EXECUTING' && (
                  <span className="text-xs font-bold text-amber-300 font-mono tracking-wide">
                    Executing...
                  </span>
                )}

                {agentState === 'SPEAKING' && (
                  <div className="flex items-center gap-2.5">
                    <span className="text-xs font-bold text-amber-300 font-mono tracking-wide">
                      Agent DM
                    </span>
                    {/* Real-time Audio-Reactive Frequency Equalizer Bars */}
                    <div className="flex items-center gap-[2.5px] h-5 px-1">
                      {activeFrequencies.map((freq, idx) => {
                        const barHeight = Math.max(4, Math.min(22, Math.round(freq * 22)));
                        return (
                          <div
                            key={idx}
                            style={{ height: barHeight + 'px' }}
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
        <DialogContent className="bg-slate-950/95 border border-primary/30 text-white p-6 rounded-3xl backdrop-blur-2xl shadow-2xl sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 font-headline text-lg text-primary">
              <Sparkles className="w-5 h-5 text-primary" />
              Agent DM • Voice & Semantic Search HUD
            </DialogTitle>
            <DialogDescription className="text-slate-400 text-xs flex flex-wrap items-center justify-between gap-1">
              <span>Client-Side EmbeddingGemma & JEV TypeSafe Engine.</span>
              {isModelWarming ? (
                <span className="text-[10px] text-amber-300 font-mono flex items-center gap-1">
                  <span className="w-1.5 h-1.5 rounded-full bg-amber-400 animate-pulse" />
                  Warming in background
                </span>
              ) : isModelReady ? (
                <span className="text-[10px] text-emerald-400 font-mono flex items-center gap-1">
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-400" />
                  Neural Ready
                </span>
              ) : null}
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4 pt-2">
            {/* Live Transcript / Speech Feedback */}
            <div className="p-3.5 rounded-2xl bg-white/5 border border-white/10 space-y-2">
              <div className="flex items-center justify-between text-[11px] text-slate-400 uppercase font-mono tracking-wider">
                <span>Active Speech Status</span>
                <span className="text-primary font-bold">{agentState}</span>
              </div>
              <p className="text-sm font-medium text-slate-200 min-h-[24px] italic">
                {transcript ? '"' + transcript + '"' : detectedIntent?.speechFeedback || "Ready for voice or natural language command..."}
              </p>
            </div>

            {/* EmbeddingGemma Natural Language Command & Task Search */}
            <div className="space-y-2">
              <span className="text-[11px] font-bold uppercase tracking-wider text-primary/90 font-mono flex items-center gap-1.5">
                <Search className="w-3 h-3" />
                EmbeddingGemma Natural Language Search
              </span>
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  if (!nlQuery.trim()) return;
                  const cmd = nlQuery.trim();
                  setNlQuery("");
                  setModalOpen(false);
                  processTextCommand(cmd);
                }}
                className="flex gap-2"
              >
                <Input
                  value={nlQuery}
                  onChange={(e) => setNlQuery(e.target.value)}
                  placeholder="e.g. drink a glass of water, rest my eyes, meditate..."
                  className="bg-white/5 border-white/15 text-xs text-white placeholder:text-slate-500 h-9 rounded-xl focus-visible:ring-primary/50"
                />
                <Button
                  type="submit"
                  size="sm"
                  className="h-9 px-3 rounded-xl bg-primary hover:bg-primary/90 text-slate-950 font-bold text-xs gap-1"
                >
                  Run <CornerDownLeft className="w-3 h-3" />
                </Button>
              </form>

              {semanticMatches.length > 0 && (
                <div className="space-y-1.5 pt-1">
                  {semanticMatches.map((m, idx) => (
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
                      <div className="min-w-0">
                        <p className="text-xs font-bold text-amber-200 truncate">{m.label}</p>
                        <p className="text-[10px] text-slate-400 truncate">{m.intent.speechFeedback}</p>
                      </div>
                      <span className="text-[10px] font-mono text-primary bg-primary/10 px-2 py-0.5 rounded-full shrink-0 ml-2">
                        {Math.round(m.similarity * 100)}% match
                      </span>
                    </button>
                  ))}
                </div>
              )}
            </div>

            {/* Quick Action Chips */}
            <div className="space-y-2">
              <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400 font-mono">
                Instant Voice Commands
              </span>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {quickActions.map((action, i) => (
                  <Button
                    key={i}
                    variant="outline"
                    size="sm"
                    onClick={() => {
                      setModalOpen(false);
                      processTextCommand(action.phrase);
                    }}
                    className="justify-start gap-2 h-9 text-xs bg-white/5 border-white/10 hover:border-primary/50 hover:bg-primary/10 text-slate-200 hover:text-white"
                  >
                    <action.icon className="w-3.5 h-3.5 text-primary shrink-0" />
                    <span className="truncate">{action.label}</span>
                  </Button>
                ))}
              </div>
            </div>

            {/* Controller Action Buttons */}
            <div className="flex gap-2 pt-2">
              <Button
                onClick={() => {
                  if (isListening) stopListening();
                  else startListening();
                }}
                className={cn(
                  "flex-1 font-bold h-11 text-xs gap-2 rounded-xl transition-all",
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
                    <Mic className="w-4 h-4" /> Speak Command
                  </>
                )}
              </Button>
              <Button
                variant="outline"
                onClick={() => setModalOpen(false)}
                className="h-11 px-4 text-xs font-bold rounded-xl border-white/10 hover:bg-white/10"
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
