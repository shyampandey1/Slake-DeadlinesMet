"use client";

import { useState, useEffect, useCallback, useRef } from 'react';
import { Howl } from 'howler';

const LS_KEYS = {
  audioEnabled: 'timerAudioEnabled',
  sound: 'timerSelectedSound',
  volume: 'timerVolume',
  ambEnabled: 'timerAmbientEnabled',
  ambSound: 'timerSelectedAmbient',
  ambVolume: 'timerAmbientVolume',
  stEnabled: 'timerSoundtrackEnabled',
  stSound: 'timerSelectedSoundtrack',
  stVolume: 'timerSoundtrackVolume',
} as const;

const finishSounds = [
  { name: 'Premium Chime', src: 'synthesized' },
  { name: 'Vintage Bell', src: 'https://actions.google.com/sounds/v1/alarms/dinner_bell_triangle.ogg' },
  { name: 'Digital Alarm', src: 'synthesized_digital' },
  { name: 'Bugle Chime', src: 'https://actions.google.com/sounds/v1/alarms/bugle_tune.ogg' },
];

export const ambientSounds = [
  { name: 'Rain', src: 'https://actions.google.com/sounds/v1/weather/rain_heavy_loud.ogg' },
  { name: 'Forest', src: 'https://actions.google.com/sounds/v1/ambiences/forest_morning_with_birds.ogg' },
  { name: 'Cafe', src: 'https://actions.google.com/sounds/v1/ambiences/coffee_shop.ogg' },
];

export const soundtracks = [
  { name: 'Deep Focus (Ocean)', src: 'https://actions.google.com/sounds/v1/water/waves_crashing_on_rock_beach.ogg' },
];

const readLS = (key: string): string | null => {
  try { return localStorage.getItem(key); } catch { return null; }
};

const writeLS = (key: string, val: string) => {
  try { localStorage.setItem(key, val); } catch { /* ignore storage errors */ }
};

const getAudioCtx = () => {
  const Ctx = (window as any).AudioContext || (window as any).webkitAudioContext;
  return Ctx ? new Ctx() as AudioContext : null;
};

function playSynthesizedChime(vol: number) {
  try {
    const ctx = getAudioCtx();
    if (!ctx) return;
    const masterGain = ctx.createGain();
    masterGain.gain.setValueAtTime(vol, ctx.currentTime);
    masterGain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + 4);
    masterGain.connect(ctx.destination);

    [880, 1320, 1760, 2200].forEach((f, i) => {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(f, ctx.currentTime);
      osc.frequency.exponentialRampToValueAtTime(f * 0.99, ctx.currentTime + 4);
      g.gain.setValueAtTime(0.3 / (i + 1), ctx.currentTime);
      g.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + 4);
      osc.connect(g).connect(masterGain);
      osc.start();
      osc.stop(ctx.currentTime + 4);
    });
    setTimeout(() => ctx.close(), 5000);
  } catch (e) { console.warn("Chime synthesis failed", e); }
}

function playSynthesizedTick(vol: number) {
  try {
    const ctx = getAudioCtx();
    if (!ctx) return;
    const playClick = (time: number) => {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(2000, time);
      osc.frequency.exponentialRampToValueAtTime(500, time + 0.03);
      g.gain.setValueAtTime(vol * 0.4, time);
      g.gain.exponentialRampToValueAtTime(0.0001, time + 0.03);
      osc.connect(g).connect(ctx.destination);
      osc.start(time);
      osc.stop(time + 0.03);
    };
    playClick(ctx.currentTime);
    playClick(ctx.currentTime + 0.08);
    setTimeout(() => ctx.close(), 200);
  } catch (e) { console.warn("Tick synthesis failed", e); }
}

function playSynthesizedDigitalAlarm(vol: number) {
  try {
    const ctx = getAudioCtx();
    if (!ctx) return;
    const adjustedVol = Math.min(vol * 1.5, 1.0);
    const playBeep = (time: number) => {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'square';
      osc.frequency.setValueAtTime(1000, time);
      g.gain.setValueAtTime(0, time);
      g.gain.linearRampToValueAtTime(adjustedVol, time + 0.02);
      g.gain.setValueAtTime(adjustedVol, time + 0.15);
      g.gain.exponentialRampToValueAtTime(0.0001, time + 0.2);
      osc.connect(g).connect(ctx.destination);
      osc.start(time);
      osc.stop(time + 0.25);
    };
    for (let i = 0; i < 4; i++) {
      const t = ctx.currentTime + i;
      playBeep(t);
      playBeep(t + 0.25);
      playBeep(t + 0.5);
    }
    setTimeout(() => ctx.close(), 4500);
  } catch (e) { console.warn("Digital alarm synthesis failed", e); }
}

/** Manages finish chime, ambient loop, and focus soundtrack preferences + Howler playback. */
export function useAudioSettings() {
  const [isAudioEnabled, setIsAudioEnabled] = useState(true);
  const [selectedSound, setSelectedSoundState] = useState(finishSounds[0].name);
  const [volume, setVolumeState] = useState([1.0]);

  const [isAmbientEnabled, setIsAmbientEnabled] = useState(false);
  const [selectedAmbient, setSelectedAmbientState] = useState(ambientSounds[0].name);
  const [ambientVolume, setAmbientVolumeState] = useState([0.5]);

  const [isSoundtrackEnabled, setIsSoundtrackEnabled] = useState(false);
  const [selectedSoundtrack, setSelectedSoundtrackState] = useState(soundtracks[0].name);
  const [soundtrackVolume, setSoundtrackVolumeState] = useState([0.3]);

  const [isPreviewingAmbient, setIsPreviewingAmbient] = useState(false);
  const [isPreviewingSoundtrack, setIsPreviewingSoundtrack] = useState(false);
  const [isInitialized, setIsInitialized] = useState(false);

  const soundInstances = useRef<{ [key: string]: Howl }>({});
  const ambientInstances = useRef<{ [key: string]: Howl }>({});
  const soundtrackInstances = useRef<{ [key: string]: Howl }>({});

  useEffect(() => {
    const pickSound = (key: string, list: { name: string }[], fallback: string) => {
      const s = readLS(key);
      return s && list.some(item => item.name === s) ? s : fallback;
    };
    const readBool = (key: string, fallback: boolean) => {
      const v = readLS(key);
      try { return v !== null ? Boolean(JSON.parse(v)) : fallback; } catch { return fallback; }
    };
    const readNum = (key: string, fallback: number) => {
      const v = readLS(key);
      const parsed = v !== null ? parseFloat(v) : NaN;
      return Number.isFinite(parsed) ? parsed : fallback;
    };

    const initVol = readNum(LS_KEYS.volume, 1.0);
    const initAmbVol = readNum(LS_KEYS.ambVolume, 0.5);
    const initStVol = readNum(LS_KEYS.stVolume, 0.3);

    setIsAudioEnabled(readBool(LS_KEYS.audioEnabled, true));
    setSelectedSoundState(pickSound(LS_KEYS.sound, finishSounds, 'Digital Alarm'));
    setVolumeState([initVol]);
    setIsAmbientEnabled(readBool(LS_KEYS.ambEnabled, false));
    setSelectedAmbientState(pickSound(LS_KEYS.ambSound, ambientSounds, ambientSounds[0].name));
    setAmbientVolumeState([initAmbVol]);
    setIsSoundtrackEnabled(readBool(LS_KEYS.stEnabled, false));
    setSelectedSoundtrackState(pickSound(LS_KEYS.stSound, soundtracks, soundtracks[0].name));
    setSoundtrackVolumeState([initStVol]);

    const mountHowls = (list: { name: string; src: string }[], vol: number, loop: boolean) => {
      const map: { [key: string]: Howl } = {};
      list.forEach(s => {
        if (s.src !== 'synthesized') {
          map[s.name] = new Howl({ src: [s.src], html5: true, volume: vol, loop, preload: true });
        }
      });
      return map;
    };

    soundInstances.current = mountHowls(finishSounds, initVol, false);
    ambientInstances.current = mountHowls(ambientSounds, initAmbVol, true);
    soundtrackInstances.current = mountHowls(soundtracks, initStVol, true);
    setIsInitialized(true);

    return () => {
      [soundInstances.current, ambientInstances.current, soundtrackInstances.current].forEach(map => {
        Object.values(map).forEach(h => h.unload());
      });
    };
  }, []);

  const setAudioEnabled = useCallback((v: boolean) => { setIsAudioEnabled(v); writeLS(LS_KEYS.audioEnabled, JSON.stringify(v)); }, []);
  const setSelectedSound = useCallback((v: string) => { setSelectedSoundState(v); writeLS(LS_KEYS.sound, v); }, []);
  const setVolume = useCallback((v: number[]) => {
    setVolumeState([v[0]]);
    Object.values(soundInstances.current).forEach(h => h.volume(v[0]));
    writeLS(LS_KEYS.volume, JSON.stringify(v[0]));
  }, []);

  const setAmbientEnabled = useCallback((v: boolean) => { setIsAmbientEnabled(v); writeLS(LS_KEYS.ambEnabled, JSON.stringify(v)); }, []);
  const setSelectedAmbient = useCallback((v: string) => { setSelectedAmbientState(v); writeLS(LS_KEYS.ambSound, v); }, []);
  const setAmbientVolume = useCallback((v: number[]) => {
    setAmbientVolumeState([v[0]]);
    Object.values(ambientInstances.current).forEach(h => h.volume(v[0]));
    writeLS(LS_KEYS.ambVolume, JSON.stringify(v[0]));
  }, []);

  const setSoundtrackEnabled = useCallback((v: boolean) => { setIsSoundtrackEnabled(v); writeLS(LS_KEYS.stEnabled, JSON.stringify(v)); }, []);
  const setSelectedSoundtrack = useCallback((v: string) => { setSelectedSoundtrackState(v); writeLS(LS_KEYS.stSound, v); }, []);
  const setSoundtrackVolume = useCallback((v: number[]) => {
    setSoundtrackVolumeState([v[0]]);
    Object.values(soundtrackInstances.current).forEach(h => h.volume(v[0]));
    writeLS(LS_KEYS.stVolume, JSON.stringify(v[0]));
  }, []);

  const triggerSelectedSound = useCallback((restartHowl: boolean) => {
    if (!isInitialized) return;
    if (selectedSound === 'Premium Chime') playSynthesizedChime(volume[0]);
    else if (selectedSound === 'Digital Alarm') playSynthesizedDigitalAlarm(volume[0]);
    else {
      const sound = soundInstances.current[selectedSound];
      if (sound) {
        if (restartHowl) sound.stop();
        sound.play();
      }
    }
  }, [isInitialized, selectedSound, volume]);

  const playFinish = useCallback(() => { if (isAudioEnabled) triggerSelectedSound(false); }, [isAudioEnabled, triggerSelectedSound]);
  const testSound = useCallback(() => triggerSelectedSound(true), [triggerSelectedSound]);
  const playTick = useCallback(() => { if (isAudioEnabled && isInitialized) playSynthesizedTick(volume[0]); }, [isAudioEnabled, isInitialized, volume]);

  const toggleBgPreview = useCallback((targetMap: { [k: string]: Howl }, name: string, setActive: (b: boolean) => void) => {
    if (!isInitialized) return;
    const track = targetMap[name];
    if (!track) return;
    if (track.playing()) {
      track.stop();
      setActive(false);
    } else {
      Object.values(ambientInstances.current).forEach(h => h.stop());
      Object.values(soundtrackInstances.current).forEach(h => h.stop());
      setIsPreviewingAmbient(false);
      setIsPreviewingSoundtrack(false);
      track.play();
      setActive(true);
    }
  }, [isInitialized]);

  const testAmbient = useCallback(() => toggleBgPreview(ambientInstances.current, selectedAmbient, setIsPreviewingAmbient), [toggleBgPreview, selectedAmbient]);
  const testSoundtrack = useCallback(() => toggleBgPreview(soundtrackInstances.current, selectedSoundtrack, setIsPreviewingSoundtrack), [toggleBgPreview, selectedSoundtrack]);

  const controlBackgroundAudio = useCallback((isPlaying: boolean) => {
    if (!isInitialized) return;
    if (isPlaying) {
      if (isAmbientEnabled) {
        const amb = ambientInstances.current[selectedAmbient];
        if (amb && !amb.playing()) amb.play();
      }
      if (isSoundtrackEnabled) {
        const st = soundtrackInstances.current[selectedSoundtrack];
        if (st && !st.playing()) st.play();
      }
    } else {
      Object.values(ambientInstances.current).forEach(h => h.pause());
      Object.values(soundtrackInstances.current).forEach(h => h.pause());
    }
  }, [isInitialized, isAmbientEnabled, selectedAmbient, isSoundtrackEnabled, selectedSoundtrack]);

  return {
    isAudioEnabled, setAudioEnabled,
    sounds: finishSounds, selectedSound, setSelectedSound,
    volume, setVolume,
    isAmbientEnabled, setAmbientEnabled,
    ambientSounds, selectedAmbient, setSelectedAmbient,
    ambientVolume, setAmbientVolume,
    isSoundtrackEnabled, setSoundtrackEnabled,
    soundtracks, selectedSoundtrack, setSelectedSoundtrack,
    soundtrackVolume, setSoundtrackVolume,
    playFinish, playTick, testSound,
    testAmbient, testSoundtrack,
    isPreviewingAmbient, isPreviewingSoundtrack,
    controlBackgroundAudio,
  };
}
