"use client";

import { useEffect, useRef, useCallback } from "react";

export function createAudioContextWithGain(
  gainValue: number,
  label = "AudioSynth"
): { ctx: AudioContext; masterGain: GainNode } | null {
  try {
    const AudioContextClass = window.AudioContext || (window as any).webkitAudioContext;
    const ctx: AudioContext = new AudioContextClass();
    const masterGain = ctx.createGain();
    masterGain.gain.value = gainValue;
    masterGain.connect(ctx.destination);
    return { ctx, masterGain };
  } catch (e) {
    console.warn(`Failed to initialize ${label} AudioContext:`, e);
    return null;
  }
}

export function closeAudioContext(ctx: AudioContext | null) {
  if (!ctx) return;
  try {
    ctx.close();
  } catch {}
}

export interface SynthSensorConfig<T> {
  sensorType: string;
  actionOn: string;
  actionOff: string;
  onEnable: (synth: T) => void;
}

export function useSynthInstance<T extends { stop: () => void }>(
  factory: () => T,
  sensorConfig?: SynthSensorConfig<T>
) {
  const synthRef = useRef<T | null>(null);

  const getSynth = useCallback(() => {
    if (!synthRef.current) synthRef.current = factory();
    return synthRef.current;
  }, [factory]);

  const stopSynth = useCallback(() => {
    if (synthRef.current) {
      synthRef.current.stop();
      synthRef.current = null;
    }
  }, []);

  useEffect(() => {
    if (!sensorConfig) return;
    const { sensorType, actionOn, actionOff, onEnable } = sensorConfig;
    const handleToggle = (e: Event) => {
      const d = (e as CustomEvent).detail || {};
      if (d.actionType === actionOn || d.actionType === "UNMUTE_ALL" || (d.sensorType === sensorType && d.sensorState === "on")) {
        onEnable(getSynth());
      } else if (
        d.actionType === actionOff ||
        d.actionType === "AUDIO_MUTE" ||
        d.actionType === "MUTE_ALL" ||
        (d.sensorType === sensorType && d.sensorState === "off") ||
        (d.sensorType === "ambient_noise" && d.sensorState === "off")
      ) {
        stopSynth();
      }
    };
    window.addEventListener("slake-sensor-toggle", handleToggle);
    return () => window.removeEventListener("slake-sensor-toggle", handleToggle);
  }, [sensorConfig, getSynth, stopSynth]);

  useEffect(() => {
    return () => {
      synthRef.current?.stop();
    };
  }, []);

  return { synthRef, getSynth, stopSynth };
}
