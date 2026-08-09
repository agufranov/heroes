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
let windowsErrorBuffer: AudioBuffer | null = null;
let windowsErrorStartOffset = 0;
let windowsErrorPreparation: Promise<void> | null = null;
let iosWindowsErrorEffect: HTMLAudioElement | null = null;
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

function encodeTrimmedWave(buffer: AudioBuffer, startOffset: number): Blob {
  const channelCount = Math.min(2, buffer.numberOfChannels);
  const startFrame = Math.min(buffer.length - 1, Math.floor(startOffset * buffer.sampleRate));
  const frameCount = buffer.length - startFrame;
  const bytesPerSample = 2;
  const blockAlign = channelCount * bytesPerSample;
  const pcmBytes = frameCount * blockAlign;
  const wave = new ArrayBuffer(44 + pcmBytes);
  const view = new DataView(wave);
  const writeText = (offset: number, value: string) => {
    for (let index = 0; index < value.length; index += 1) view.setUint8(offset + index, value.charCodeAt(index));
  };

  writeText(0, "RIFF");
  view.setUint32(4, 36 + pcmBytes, true);
  writeText(8, "WAVE");
  writeText(12, "fmt ");
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, channelCount, true);
  view.setUint32(24, buffer.sampleRate, true);
  view.setUint32(28, buffer.sampleRate * blockAlign, true);
  view.setUint16(32, blockAlign, true);
  view.setUint16(34, 16, true);
  writeText(36, "data");
  view.setUint32(40, pcmBytes, true);

  const channels = Array.from({ length: channelCount }, (_, channel) => buffer.getChannelData(channel));
  let outputOffset = 44;
  for (let frame = startFrame; frame < buffer.length; frame += 1) {
    for (let channel = 0; channel < channelCount; channel += 1) {
      const sample = Math.max(-1, Math.min(1, channels[channel]![frame]!));
      view.setInt16(outputOffset, sample < 0 ? sample * 0x8000 : sample * 0x7fff, true);
      outputOffset += bytesPerSample;
    }
  }

  return new Blob([wave], { type: "audio/wav" });
}

function prepareIosWindowsError(buffer: AudioBuffer): Promise<void> {
  if (!isIosWebKit()) return Promise.resolve();
  if (iosWindowsErrorEffect?.readyState && iosWindowsErrorEffect.readyState >= HTMLMediaElement.HAVE_FUTURE_DATA) return Promise.resolve();

  const effect = new Audio();
  iosWindowsErrorEffect = effect;
  effect.preload = "auto";
  effect.setAttribute("playsinline", "");
  effect.src = URL.createObjectURL(encodeTrimmedWave(buffer, windowsErrorStartOffset));

  return new Promise<void>((resolve, reject) => {
    const cleanup = () => {
      effect.removeEventListener("canplay", handleReady);
      effect.removeEventListener("error", handleError);
    };
    const handleReady = () => { cleanup(); resolve(); };
    const handleError = () => { cleanup(); reject(new Error("iOS Windows error effect could not be loaded.")); };
    effect.addEventListener("canplay", handleReady, { once: true });
    effect.addEventListener("error", handleError, { once: true });
    effect.load();
  });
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
  startDesiredMusic();
}

export function playMenuTheme(): void {
  requestMusic({ source: mainTheme, loop: true, volume: 0.42 });
}

export function prepareMenuTheme(): Promise<void> {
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
      await prepareIosWindowsError(windowsErrorBuffer);
    } catch (error) {
      windowsErrorPreparation = null;
      throw error;
    }
  })();
  return windowsErrorPreparation;
}

export async function unlockPreparedWindowsError(): Promise<void> {
  if (!windowsErrorBuffer) throw new Error("Windows error effect is not prepared.");
  if (iosWindowsErrorEffect) {
    iosWindowsErrorEffect.muted = true;
    iosWindowsErrorEffect.currentTime = 0;
    await iosWindowsErrorEffect.play();
    iosWindowsErrorEffect.pause();
    iosWindowsErrorEffect.currentTime = 0;
    iosWindowsErrorEffect.muted = false;
    return;
  }
  const context = ensureEffectsContext();
  warmEffectsOutput(context);
  if (context.state === "suspended") await context.resume();
  if (context.state !== "running") throw new Error(`Web Audio context is ${context.state}.`);
}

export async function startPreparedMenuTheme(): Promise<void> {
  desiredMusic = { source: mainTheme, loop: true, volume: 0.42 };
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
  iosWindowsErrorEffect?.pause();
  rampMusicVolume((desiredMusic?.volume ?? 0.42) * 0.18, 180);

  const finish = () => {
    if (generation !== effectGeneration) return;
    currentEffect = null;
    if (!muted) rampMusicVolume(desiredMusic?.volume ?? 0.42, 420);
  };

  if (iosWindowsErrorEffect) {
    iosWindowsErrorEffect.currentTime = 0;
    iosWindowsErrorEffect.onended = finish;
    iosWindowsErrorEffect.onerror = finish;
    void iosWindowsErrorEffect.play().catch(finish);
    return;
  }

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
    iosWindowsErrorEffect?.pause();
    currentEffect = null;
    currentMusic?.pause();
    removeUnlockListeners();
  } else {
    startDesiredMusic();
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
