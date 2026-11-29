"use client";

import { useCallback } from "react";
import { closeAudioContext, createAudioContextWithGain, useSynthInstance } from "@/lib/audioSynthBase";

class HydrationSynth {
  private ctx: AudioContext | null = null;
  private noiseSource: AudioBufferSourceNode | null = null;
  private lfo: OscillatorNode | null = null;
  private masterGain: GainNode | null = null;
  private bubbleInterval: any = null;

  start() {
    if (this.ctx) return;
    const created = createAudioContextWithGain(0.08, "HydrationSynth");
    if (!created) return;
    try {
      this.ctx = created.ctx;
      this.masterGain = created.masterGain;

      const bufferSize = 2 * this.ctx.sampleRate;
      const noiseBuffer = this.ctx.createBuffer(1, bufferSize, this.ctx.sampleRate);
      const output = noiseBuffer.getChannelData(0);
      let lastOut = 0.0;
      for (let i = 0; i < bufferSize; i++) {
        output[i] = (lastOut + 0.02 * (Math.random() * 2 - 1)) / 1.02;
        lastOut = output[i];
        output[i] *= 3.5;
      }

      this.noiseSource = this.ctx.createBufferSource();
      this.noiseSource.buffer = noiseBuffer;
      this.noiseSource.loop = true;

      const makeBandpass = (freq: number, q: number) => {
        const f = this.ctx!.createBiquadFilter();
        f.type = "bandpass";
        f.Q.value = q;
        f.frequency.value = freq;
        return f;
      };
      const filter1 = makeBandpass(550, 1.8);
      const filter2 = makeBandpass(1100, 2.2);

      this.lfo = this.ctx.createOscillator();
      this.lfo.frequency.value = 0.4;
      const lfoGain = this.ctx.createGain();
      lfoGain.gain.value = 180;
      this.lfo.connect(lfoGain);
      lfoGain.connect(filter1.frequency);
      lfoGain.connect(filter2.frequency);

      const lpFilter = this.ctx.createBiquadFilter();
      lpFilter.type = "lowpass";
      lpFilter.frequency.value = 1600;

      this.noiseSource.connect(filter1);
      this.noiseSource.connect(filter2);
      filter1.connect(lpFilter);
      filter2.connect(lpFilter);
      lpFilter.connect(this.masterGain);

      this.noiseSource.start(0);
      this.lfo.start(0);
      this.bubbleInterval = setInterval(() => this.playBubble(), 250 + Math.random() * 200);
    } catch (e) {
      console.warn("Failed to start HydrationSynth:", e);
    }
  }

  private playBubble() {
    if (!this.ctx || this.ctx.state === "suspended") return;
    try {
      const time = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      const filter = this.ctx.createBiquadFilter();
      const startFreq = 500 + Math.random() * 500;
      const endFreq = startFreq + 250 + Math.random() * 150;
      const duration = 0.04 + Math.random() * 0.06;

      osc.type = "sine";
      osc.frequency.setValueAtTime(startFreq, time);
      osc.frequency.exponentialRampToValueAtTime(endFreq, time + duration);
      gain.gain.setValueAtTime(0.2, time);
      gain.gain.exponentialRampToValueAtTime(0.0001, time + duration);
      filter.type = "bandpass";
      filter.frequency.setValueAtTime(endFreq, time);
      filter.Q.value = 3.0;

      osc.connect(gain);
      gain.connect(filter);
      filter.connect(this.masterGain || this.ctx.destination);
      osc.start(time);
      osc.stop(time + duration);
    } catch {}
  }

  setVolume(volume: number) {
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(volume * 0.08, this.ctx.currentTime, 0.1);
    }
  }

  stop() {
    if (this.bubbleInterval) clearInterval(this.bubbleInterval);
    this.bubbleInterval = null;
    try { this.noiseSource?.stop(); } catch {}
    try { this.lfo?.stop(); } catch {}
    closeAudioContext(this.ctx);
    this.noiseSource = null;
    this.lfo = null;
    this.ctx = null;
  }
}

const createHydrationSynth = () => new HydrationSynth();
const HYDRATION_SENSOR_CONFIG = {
  sensorType: "water_sounds",
  actionOn: "AUDIO_WATER_ON",
  actionOff: "AUDIO_WATER_OFF",
  onEnable: (s: HydrationSynth) => s.start(),
};

export function useHydrationAudio() {
  const { synthRef, getSynth, stopSynth } = useSynthInstance(createHydrationSynth, HYDRATION_SENSOR_CONFIG);
  const startHydrationAudio = useCallback(() => getSynth().start(), [getSynth]);
  const setHydrationVolume = useCallback((vol: number) => synthRef.current?.setVolume(vol), [synthRef]);
  return { startHydrationAudio, stopHydrationAudio: stopSynth, setHydrationVolume };
}
