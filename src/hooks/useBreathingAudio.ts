"use client";

import { useCallback } from "react";
import { closeAudioContext, createAudioContextWithGain, useSynthInstance } from "@/lib/audioSynthBase";

type BreathPhase = "inhale" | "hold" | "exhale";

class BreathingSynth {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;

  init() {
    if (this.ctx) return;
    const created = createAudioContextWithGain(0.85, "BreathingSynth");
    if (created) {
      this.ctx = created.ctx;
      this.masterGain = created.masterGain;
    }
  }

  private getNoiseBuffer(): AudioBuffer {
    if (this.noiseBuffer) return this.noiseBuffer;
    if (!this.ctx) return {} as AudioBuffer;
    const bufferSize = this.ctx.sampleRate * 4;
    const buffer = this.ctx.createBuffer(1, bufferSize, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) data[i] = Math.random() * 2 - 1;
    return (this.noiseBuffer = buffer);
  }

  playChime(type: BreathPhase) {
    this.init();
    if (!this.ctx || this.ctx.state === "suspended") return;
    try {
      const time = this.ctx.currentTime;
      const duration = 4.0;
      const osc1 = this.ctx.createOscillator();
      const osc2 = this.ctx.createOscillator();
      const toneGain = this.ctx.createGain();
      toneGain.connect(this.masterGain!);

      const noise = this.ctx.createBufferSource();
      noise.buffer = this.getNoiseBuffer();
      noise.loop = true;
      const noiseFilter = this.ctx.createBiquadFilter();
      const noiseGain = this.ctx.createGain();
      noiseGain.connect(this.masterGain!);

      if (type === "hold") {
        osc1.type = "sine";
        osc1.frequency.setValueAtTime(440, time);
        osc2.type = "sine";
        osc2.frequency.setValueAtTime(554.37, time);
        toneGain.gain.setValueAtTime(0.14, time);
        toneGain.gain.setValueAtTime(0.14, time + duration - 0.3);
        toneGain.gain.exponentialRampToValueAtTime(0.001, time + duration);
        noiseGain.gain.setValueAtTime(0, time);
      } else {
        const up = type === "inhale";
        osc1.type = up ? "sine" : "triangle";
        osc1.frequency.setValueAtTime(up ? 220 : 440, time);
        osc1.frequency[up ? "exponentialRampToValueAtTime" : "linearRampToValueAtTime"](up ? 440 : 220, time + duration);

        osc2.type = up ? "triangle" : "sine";
        osc2.frequency.setValueAtTime(up ? 330 : 587.33, time);
        osc2.frequency[up ? "exponentialRampToValueAtTime" : "linearRampToValueAtTime"](up ? 660 : 293.66, time + duration);

        toneGain.gain.setValueAtTime(up ? 0.001 : 0.18, time);
        if (up) {
          toneGain.gain.exponentialRampToValueAtTime(0.18, time + duration - 0.1);
          toneGain.gain.setValueAtTime(0.18, time + duration);
        } else {
          toneGain.gain.exponentialRampToValueAtTime(0.001, time + duration);
        }

        noiseFilter.type = up ? "bandpass" : "lowpass";
        noiseFilter.Q.value = up ? 3.0 : 1.5;
        noiseFilter.frequency.setValueAtTime(up ? 250 : 1000, time);
        noiseFilter.frequency[up ? "exponentialRampToValueAtTime" : "linearRampToValueAtTime"](up ? 950 : 180, time + duration);

        noiseGain.gain.setValueAtTime(up ? 0.001 : 0.25, time);
        if (up) {
          noiseGain.gain.exponentialRampToValueAtTime(0.25, time + duration - 0.1);
          noiseGain.gain.setValueAtTime(0.25, time + duration);
        } else {
          noiseGain.gain.exponentialRampToValueAtTime(0.001, time + duration);
        }

        noise.connect(noiseFilter);
        noiseFilter.connect(noiseGain);
      }

      osc1.start(time);
      osc2.start(time);
      osc1.stop(time + duration);
      osc2.stop(time + duration);
      if (type !== "hold") {
        noise.start(time);
        noise.stop(time + duration);
      }
    } catch (e) {
      console.warn("Error playing breathing synth phase:", e);
    }
  }

  stop() {
    closeAudioContext(this.ctx);
    this.ctx = null;
  }
}

const createBreathingSynth = () => new BreathingSynth();
const BREATHING_SENSOR_CONFIG = {
  sensorType: "breathing_chimes",
  actionOn: "AUDIO_BREATHE_ON",
  actionOff: "AUDIO_BREATHE_OFF",
  onEnable: (s: BreathingSynth) => {
    s.init();
    s.playChime("inhale");
  },
};

export function useBreathingAudio() {
  const { getSynth, stopSynth } = useSynthInstance(createBreathingSynth, BREATHING_SENSOR_CONFIG);
  const initBreathingAudio = useCallback(() => getSynth().init(), [getSynth]);
  const playBreathingChime = useCallback((type: BreathPhase) => getSynth().playChime(type), [getSynth]);
  return { initBreathingAudio, playBreathingChime, stopBreathingAudio: stopSynth };
}
