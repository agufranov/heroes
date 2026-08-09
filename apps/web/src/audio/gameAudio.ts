import { useEffect, useState } from "react";
import battleDefeat from "../assets/sounds/04 - Battle Defeat.mp3";
import battleRetreat from "../assets/sounds/05 - Battle Retreat.mp3";
import battleSurrender from "../assets/sounds/06 - Battle Surrender.mp3";
import battleVictory from "../assets/sounds/07 - Battle Victory.mp3";
import combatOne from "../assets/sounds/26 - Combat I.mp3";
import combatTwo from "../assets/sounds/27 - Combat II.mp3";
import combatThree from "../assets/sounds/28 - Combat III.mp3";
import combatFour from "../assets/sounds/29 - Combat IV.mp3";
import mainTheme from "../assets/sounds/33 - Main Theme.mp3";
import windowsError from "../assets/sounds/windows-98-error.mp3";

export type BattleConclusion = "victory" | "defeat" | "retreat" | "surrender";

const MUTE_KEY = "ironbound.audio-muted";
const COMBAT_TRACKS = [combatOne, combatTwo, combatThree, combatFour];
const CONCLUSION_TRACKS: Record<BattleConclusion, string> = {
  victory: battleVictory,
  defeat: battleDefeat,
  retreat: battleRetreat,
  surrender: battleSurrender,
};

interface MusicRequest {
  source: string;
  loop: boolean;
  volume: number;
}

let desiredMusic: MusicRequest | null = null;
let currentMusic: HTMLAudioElement | null = null;
let currentSource: string | null = null;
let menuPreparation: Promise<void> | null = null;
let effectsContext: AudioContext | null = null;
let iosMainThemeBuffer: AudioBuffer | null = null;
let iosMainThemeSource: AudioBufferSourceNode | null = null;
let iosMainThemeGain: GainNode | null = null;
let windowsErrorBuffer: AudioBuffer | null = null;
let windowsErrorStartOffset = 0;
let windowsErrorPreparation: Promise<void> | null = null;
let currentEffect: AudioBufferSourceNode | null = null;
let effectGeneration = 0;
let volumeRampId: number | null = null;
let muted = typeof window !== "undefined" && window.localStorage.getItem(MUTE_KEY) === "true";
const listeners = new Set<() => void>();

function removeUnlockListeners(): void {
  if (typeof document === "undefined") return;
  document.removeEventListener("pointerdown", retryMusic, true);
  document.removeEventListener("keydown", retryMusic, true);
}

function installUnlockListeners(): void {
  if (typeof document === "undefined") return;
  document.addEventListener("pointerdown", retryMusic, true);
  document.addEventListener("keydown", retryMusic, true);
}

function ensureMusicElement(source: string): HTMLAudioElement {
  if (!currentMusic || currentSource !== source) {
    currentMusic?.pause();
    currentMusic = new Audio();
    currentMusic.crossOrigin = "anonymous";
    currentMusic.preload = "auto";
    currentMusic.src = source;
    currentSource = source;
  }
  return currentMusic;
}

function ensureEffectsContext(): AudioContext {
  if (!effectsContext) effectsContext = new AudioContext({ latencyHint: "interactive" });
  return effectsContext;
}

function findAudibleStart(buffer: AudioBuffer): number {
  const threshold = 0.003;
  const sustainedFrames = Math.max(1, Math.floor(buffer.sampleRate * 0.002));
  let audibleRun = 0;

  for (let frame = 0; frame < buffer.length; frame += 1) {
    let amplitude = 0;
    for (let channel = 0; channel < buffer.numberOfChannels; channel += 1) {
      amplitude = Math.max(amplitude, Math.abs(buffer.getChannelData(channel)[frame]!));
    }
    audibleRun = amplitude >= threshold ? audibleRun + 1 : 0;
    if (audibleRun >= sustainedFrames) {
      const firstAudibleFrame = frame - sustainedFrames + 1;
      return Math.max(0, firstAudibleFrame / buffer.sampleRate - 0.008);
    }
  }

  return 0;
}

function isIosWebKit(): boolean {
  if (typeof navigator === "undefined") return false;
  return /iPad|iPhone|iPod/.test(navigator.userAgent)
    || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
}

function warmEffectsOutput(context: AudioContext): void {
  const frameCount = Math.max(1, Math.floor(context.sampleRate * 0.04));
  const buffer = context.createBuffer(1, frameCount, context.sampleRate);
  const samples = buffer.getChannelData(0);
  for (let frame = 0; frame < frameCount; frame += 1) {
    samples[frame] = Math.sin(2 * Math.PI * 440 * frame / context.sampleRate);
  }
  const source = context.createBufferSource();
  const gain = context.createGain();
  source.buffer = buffer;
  gain.gain.value = 0.00001;
  source.connect(gain).connect(context.destination);
  source.onended = () => { source.disconnect(); gain.disconnect(); };
  source.start(0);
}

function rampMusicVolume(target: number, duration: number): void {
  if (iosMainThemeGain && effectsContext) {
    const now = effectsContext.currentTime;
    iosMainThemeGain.gain.cancelScheduledValues(now);
    iosMainThemeGain.gain.setValueAtTime(iosMainThemeGain.gain.value, now);
    iosMainThemeGain.gain.linearRampToValueAtTime(target, now + duration / 1000);
    return;
  }
  if (!currentMusic || typeof window === "undefined") return;
  if (volumeRampId !== null) window.cancelAnimationFrame(volumeRampId);
  const music = currentMusic;
  const initial = music.volume;
  const startedAt = performance.now();

  const tick = (now: number) => {
    if (music !== currentMusic) return;
    const progress = Math.min(1, (now - startedAt) / duration);
    music.volume = initial + (target - initial) * (1 - Math.pow(1 - progress, 3));
    if (progress < 1) volumeRampId = window.requestAnimationFrame(tick);
    else volumeRampId = null;
  };

  volumeRampId = window.requestAnimationFrame(tick);
}

function startDesiredMusic(): void {
  if (!desiredMusic || muted || typeof Audio === "undefined") return;

  const music = ensureMusicElement(desiredMusic.source);
  music.loop = desiredMusic.loop;
  music.volume = desiredMusic.volume;
  installUnlockListeners();
  void music.play().then(removeUnlockListeners).catch(() => {
    // Autoplay is expected to fail before a user gesture; the listeners are already armed.
  });
}

function retryMusic(): void {
  startDesiredMusic();
}

function requestMusic(request: MusicRequest): void {
  desiredMusic = request;
  if (isIosWebKit() && request.source === mainTheme && iosMainThemeSource) {
    rampMusicVolume(muted ? 0 : request.volume, 80);
    return;
  }
  startDesiredMusic();
}

export function playMenuTheme(): void {
  requestMusic({ source: mainTheme, loop: true, volume: 0.42 });
}

export function prepareMenuTheme(): Promise<void> {
  if (isIosWebKit()) {
    if (iosMainThemeBuffer) return Promise.resolve();
    if (menuPreparation) return menuPreparation;
    menuPreparation = (async () => {
      try {
        const response = await fetch(mainTheme);
        if (!response.ok) throw new Error(`Menu theme request failed: ${response.status}`);
        iosMainThemeBuffer = await ensureEffectsContext().decodeAudioData(await response.arrayBuffer());
      } catch (error) {
        menuPreparation = null;
        throw error;
      }
    })();
    return menuPreparation;
  }
  if (typeof Audio === "undefined") return Promise.resolve();
  const music = ensureMusicElement(mainTheme);
  music.loop = true;
  music.volume = 0.42;
  if (music.readyState >= HTMLMediaElement.HAVE_FUTURE_DATA) return Promise.resolve();
  if (menuPreparation) return menuPreparation;

  menuPreparation = new Promise<void>((resolve, reject) => {
    const cleanup = () => {
      music.removeEventListener("canplay", handleReady);
      music.removeEventListener("error", handleError);
    };
    const handleReady = () => {
      cleanup();
      resolve();
    };
    const handleError = () => {
      cleanup();
      menuPreparation = null;
      reject(new Error("Menu theme could not be loaded."));
    };
    music.addEventListener("canplay", handleReady, { once: true });
    music.addEventListener("error", handleError, { once: true });
    music.load();
  });
  return menuPreparation;
}

export function prepareWindowsError(): Promise<void> {
  if (typeof AudioContext === "undefined") return Promise.reject(new Error("Web Audio is not available."));
  if (windowsErrorBuffer) return Promise.resolve();
  if (windowsErrorPreparation) return windowsErrorPreparation;

  windowsErrorPreparation = (async () => {
    try {
      const response = await fetch(windowsError);
      if (!response.ok) throw new Error(`Windows error effect request failed: ${response.status}`);
      const encodedAudio = await response.arrayBuffer();
      windowsErrorBuffer = await ensureEffectsContext().decodeAudioData(encodedAudio);
      windowsErrorStartOffset = findAudibleStart(windowsErrorBuffer);
    } catch (error) {
      windowsErrorPreparation = null;
      throw error;
    }
  })();
  return windowsErrorPreparation;
}

export async function unlockPreparedWindowsError(): Promise<void> {
  if (!windowsErrorBuffer) throw new Error("Windows error effect is not prepared.");
  const context = ensureEffectsContext();
  if (!isIosWebKit()) warmEffectsOutput(context);
  if (context.state === "suspended") await context.resume();
  if (context.state !== "running") throw new Error(`Web Audio context is ${context.state}.`);
}

export async function startPreparedMenuTheme(): Promise<void> {
  desiredMusic = { source: mainTheme, loop: true, volume: 0.42 };
  if (isIosWebKit()) {
    if (!iosMainThemeBuffer) throw new Error("iOS main theme is not prepared.");
    const context = ensureEffectsContext();
    if (!iosMainThemeSource) {
      const source = context.createBufferSource();
      const gain = context.createGain();
      source.buffer = iosMainThemeBuffer;
      source.loop = true;
      gain.gain.value = muted ? 0 : 0.42;
      source.connect(gain).connect(context.destination);
      iosMainThemeSource = source;
      iosMainThemeGain = gain;
      source.start(0);
    }
    if (context.state === "suspended") await context.resume();
    if (context.state !== "running") throw new Error(`Web Audio context is ${context.state}.`);
    return;
  }
  if (muted || typeof Audio === "undefined") return;
  const music = ensureMusicElement(mainTheme);
  music.loop = true;
  music.volume = 0.42;
  await music.play();
  removeUnlockListeners();
}

export function playWindowsError(): void {
  if (muted || !windowsErrorBuffer) return;

  const generation = ++effectGeneration;
  try { currentEffect?.stop(); } catch { /* The previous one-shot has already ended. */ }
  rampMusicVolume((desiredMusic?.volume ?? 0.42) * 0.18, 180);

  const finish = () => {
    if (generation !== effectGeneration) return;
    currentEffect = null;
    if (!muted) rampMusicVolume(desiredMusic?.volume ?? 0.42, 420);
  };

  if (!effectsContext) { finish(); return; }

  const startEffect = () => {
    if (!windowsErrorBuffer || !effectsContext || generation !== effectGeneration) return;
    const source = effectsContext.createBufferSource();
    const gain = effectsContext.createGain();
    source.buffer = windowsErrorBuffer;
    gain.gain.value = 0.9;
    source.connect(gain).connect(effectsContext.destination);
    source.onended = () => {
      source.disconnect();
      gain.disconnect();
      finish();
    };
    currentEffect = source;
    source.start(0, windowsErrorStartOffset);
  };

  startEffect();
  if (effectsContext.state !== "running") void effectsContext.resume().catch(finish);
}

export function playCombatTheme(): void {
  const source = COMBAT_TRACKS[Math.floor(Math.random() * COMBAT_TRACKS.length)]!;
  requestMusic({ source, loop: true, volume: 0.38 });
}

export function playBattleConclusion(conclusion: BattleConclusion): void {
  requestMusic({ source: CONCLUSION_TRACKS[conclusion], loop: false, volume: 0.52 });
}

export function stopMusic(): void {
  desiredMusic = null;
  try { iosMainThemeSource?.stop(); } catch { /* The looping source is already stopped. */ }
  iosMainThemeSource?.disconnect();
  iosMainThemeGain?.disconnect();
  iosMainThemeSource = null;
  iosMainThemeGain = null;
  currentMusic?.pause();
  currentMusic = null;
  currentSource = null;
  removeUnlockListeners();
}

export function setAudioMuted(nextMuted: boolean): void {
  muted = nextMuted;
  if (typeof window !== "undefined") window.localStorage.setItem(MUTE_KEY, String(muted));
  if (muted) {
    effectGeneration += 1;
    try { currentEffect?.stop(); } catch { /* The one-shot may already be stopped. */ }
    currentEffect = null;
    if (iosMainThemeGain && effectsContext) iosMainThemeGain.gain.setValueAtTime(0, effectsContext.currentTime);
    currentMusic?.pause();
    removeUnlockListeners();
  } else {
    if (iosMainThemeGain && effectsContext) {
      iosMainThemeGain.gain.setValueAtTime(desiredMusic?.volume ?? 0.42, effectsContext.currentTime);
    } else startDesiredMusic();
  }
  listeners.forEach((listener) => listener());
}

export function useAudioMuted(): [boolean, () => void] {
  const [value, setValue] = useState(muted);

  useEffect(() => {
    const listener = () => setValue(muted);
    listeners.add(listener);
    return () => {
      listeners.delete(listener);
    };
  }, []);

  return [value, () => setAudioMuted(!muted)];
}
