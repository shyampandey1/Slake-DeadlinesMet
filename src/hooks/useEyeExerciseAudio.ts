"use client";

import { useCallback } from "react";
import { closeAudioContext, createAudioContextWithGain, useSynthInstance } from "@/lib/audioSynthBase";

interface EyeCueSpec {
  baseFreq: number;
  duration: number;
  ramps?: Array<[number, number]>;
  pan?: number | Array<[number, number, "set" | "linear"]>;
  drone?: boolean;
}

const EYE_CUE_SPECS: Record<string, EyeCueSpec> = {
  "look-up": { baseFreq: 576, duration: 1.2, ramps: [[1.25, 0.6]] },
  "look-down": { baseFreq: 384, duration: 1.2, ramps: [[0.8, 0.6]] },
  "look-left": { baseFreq: 432, duration: 1.1, pan: -0.85 },
  "look-right": { baseFreq: 432, duration: 1.1, pan: 0.85 },
  roll: { baseFreq: 432, duration: 1.6, pan: [[-0.8, 0, "set"], [0.8, 0.7, "linear"], [-0.8, 1.4, "linear"]] },
  "close-eyes": { baseFreq: 216, duration: 2.0, drone: true },
  blink: { baseFreq: 648, duration: 0.55, ramps: [[1.1, 0.08]] },
  "focus-near-far": { baseFreq: 324, duration: 1.5, ramps: [[1.5, 0.5], [1, 1.2]] },
};

class EyeExerciseSynth {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private droneOsc: OscillatorNode | null = null;
  private droneGain: GainNode | null = null;

  init() {
    if (this.ctx) return;
    const created = createAudioContextWithGain(0.85, "EyeExerciseSynth");
    if (created) {
      this.ctx = created.ctx;
      this.masterGain = created.masterGain;
    }
  }

  playChime(type: string) {
    this.init();
    if (!this.ctx || this.ctx.state === "suspended") return;
    this.stopDrone();

    try {
      const time = this.ctx.currentTime;
      const spec = EYE_CUE_SPECS[type];
      const baseFreq = spec?.baseFreq ?? 432;
      const duration = spec?.duration ?? 1.4;
      const panner = typeof this.ctx.createStereoPanner === "function" ? this.ctx.createStereoPanner() : null;

      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = "sine";
      osc.frequency.setValueAtTime(baseFreq, time);
      spec?.ramps?.forEach(([mult, offset]) => osc.frequency.exponentialRampToValueAtTime(baseFreq * mult, time + offset));

      if (panner && spec?.pan !== undefined) {
        if (typeof spec.pan === "number") {
          panner.pan.setValueAtTime(spec.pan, time);
        } else {
          spec.pan.forEach(([val, offset, mode]) =>
            mode === "set" ? panner.pan.setValueAtTime(val, time + offset) : panner.pan.linearRampToValueAtTime(val, time + offset)
          );
        }
      }
      if (spec?.drone) this.startDrone();

      const overtone = this.ctx.createOscillator();
      const overtoneGain = this.ctx.createGain();
      overtone.type = "sine";
      overtone.frequency.setValueAtTime(baseFreq * 2.01, time);

      gain.gain.setValueAtTime(0.001, time);
      gain.gain.exponentialRampToValueAtTime(0.25, time + 0.05);
      gain.gain.exponentialRampToValueAtTime(0.0001, time + duration);

      overtoneGain.gain.setValueAtTime(0.001, time);
      overtoneGain.gain.exponentialRampToValueAtTime(0.08, time + 0.03);
      overtoneGain.gain.exponentialRampToValueAtTime(0.0001, time + duration * 0.7);

      const dest: AudioNode = panner || this.masterGain!;
      osc.connect(gain);
      overtone.connect(overtoneGain);
      gain.connect(dest);
      overtoneGain.connect(dest);
      if (panner) panner.connect(this.masterGain!);

      osc.start(time);
      overtone.start(time);
      osc.stop(time + duration + 0.15);
      overtone.stop(time + duration + 0.15);
    } catch (e) {
      console.warn("Chime playback error:", e);
    }
  }

  startDrone() {
    if (!this.ctx || this.ctx.state === "suspended") return;
    try {
      const time = this.ctx.currentTime;
      this.droneOsc = this.ctx.createOscillator();
      this.droneGain = this.ctx.createGain();
      this.droneOsc.type = "sine";
      this.droneOsc.frequency.setValueAtTime(144, time);
      this.droneGain.gain.setValueAtTime(0.001, time);
      this.droneGain.gain.linearRampToValueAtTime(0.18, time + 1.2);
      this.droneOsc.connect(this.droneGain);
      this.droneGain.connect(this.masterGain!);
      this.droneOsc.start(time);
    } catch (e) {
      console.warn("Failed to start drone:", e);
    }
  }

  stopDrone() {
    if (!this.droneOsc || !this.droneGain || !this.ctx) return;
    try {
      const time = this.ctx.currentTime;
      this.droneGain.gain.cancelScheduledValues(time);
      this.droneGain.gain.setValueAtTime(this.droneGain.gain.value, time);
      this.droneGain.gain.linearRampToValueAtTime(0.001, time + 0.3);
      const oscToStop = this.droneOsc;
      setTimeout(() => { try { oscToStop.stop(); } catch {} }, 350);
    } catch {}
    this.droneOsc = null;
    this.droneGain = null;
  }

  stop() {
    this.stopDrone();
    closeAudioContext(this.ctx);
    this.ctx = null;
  }
}

const createEyeSynth = () => new EyeExerciseSynth();

export function useEyeExerciseAudio() {
  const { getSynth, stopSynth } = useSynthInstance(createEyeSynth);
  const initEyeAudio = useCallback(() => getSynth().init(), [getSynth]);
  const playEyeChime = useCallback((type: string) => getSynth().playChime(type), [getSynth]);
  return { initEyeAudio, playEyeChime, stopEyeAudio: stopSynth };
}
