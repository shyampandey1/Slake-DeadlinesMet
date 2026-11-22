"use client";

import React from "react";
import { Mic, MicOff, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { useVoiceController } from "@/hooks/useVoiceController";

export default function VoiceInput({ className }: { className?: string }) {
  const { isOpen, isListening, isModelWarming, isModelReady, toggleAgentDM } = useVoiceController();

  const titleText = isModelWarming
    ? "Agent DM Warming Up • Click for Instant Voice & Tasks"
    : isOpen
    ? "Agent DM Active • Click to Toggle Off"
    : "Toggle Agent DM (Hands-Free Voice & AI Control)";

  return (
    <Button
      type="button"
      variant="ghost"
      size="icon"
      onClick={toggleAgentDM}
      className={cn(
        "relative h-11 w-11 rounded-full transition-all duration-300 hover:scale-105 active:scale-95 shadow-sm group",
        isOpen
          ? "bg-primary text-slate-950 border border-primary/60 shadow-[0_0_20px_rgba(245,197,66,0.35)] scale-105"
          : isModelWarming
          ? "bg-primary/20 hover:bg-primary/30 text-primary border border-primary/40 backdrop-blur-md shadow-[0_0_12px_rgba(245,197,66,0.2)]"
          : "bg-primary/15 hover:bg-primary/25 text-primary border border-primary/30 backdrop-blur-md",
        className
      )}
      title={titleText}
      aria-label={titleText}
    >
      {/* Background warming indicator pulse ring */}
      {isModelWarming && !isOpen && (
        <span className="absolute -inset-0.5 rounded-full bg-primary/20 animate-ping pointer-events-none" />
      )}

      {isOpen ? (
        <>
          {isListening ? (
            <Mic className="h-5 w-5 relative z-10 animate-pulse text-slate-950" />
          ) : (
            <MicOff className="h-5 w-5 relative z-10 text-slate-950" />
          )}
        </>
      ) : (
        <div className="relative flex items-center justify-center">
          <Mic className="h-5 w-5 relative z-10" />
          {isModelWarming && (
            <span
              className="absolute -top-1 -right-1 flex h-2.5 w-2.5"
              title="EmbeddingGemma loading in background..."
            >
              <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-primary opacity-75" />
              <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-primary" />
            </span>
          )}
        </div>
      )}
    </Button>
  );
}
