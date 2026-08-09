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
let windowsErrorEffect: HTMLAudioElement | null = null;
let windowsErrorPreparation: Promise<void> | null = null;
let currentEffect: HTMLAudioElement | null = null;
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

function ensureWindowsErrorElement(): HTMLAudioElement {
  if (!windowsErrorEffect) {
    windowsErrorEffect = new Audio();
    windowsErrorEffect.crossOrigin = "anonymous";
    windowsErrorEffect.preload = "auto";
    windowsErrorEffect.src = windowsError;
    windowsErrorEffect.volume = 0.9;
  }
  return windowsErrorEffect;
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
  if (typeof Audio === "undefined") return Promise.resolve();
  const effect = ensureWindowsErrorElement();
  if (effect.readyState >= HTMLMediaElement.HAVE_FUTURE_DATA) return Promise.resolve();
  if (windowsErrorPreparation) return windowsErrorPreparation;

  windowsErrorPreparation = new Promise<void>((resolve, reject) => {
    const cleanup = () => {
      effect.removeEventListener("canplay", handleReady);
      effect.removeEventListener("error", handleError);
    };
    const handleReady = () => {
      cleanup();
      resolve();
    };
    const handleError = () => {
      cleanup();
      windowsErrorPreparation = null;
      reject(new Error("Windows error effect could not be loaded."));
    };
    effect.addEventListener("canplay", handleReady, { once: true });
    effect.addEventListener("error", handleError, { once: true });
    effect.load();
  });
  return windowsErrorPreparation;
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
  if (muted || typeof Audio === "undefined") return;

  const generation = ++effectGeneration;
  currentEffect?.pause();
  rampMusicVolume((desiredMusic?.volume ?? 0.42) * 0.18, 180);

  const effect = ensureWindowsErrorElement();
  effect.pause();
  effect.currentTime = 0;
  currentEffect = effect;

  const finish = () => {
    if (generation !== effectGeneration) return;
    currentEffect = null;
    if (!muted) rampMusicVolume(desiredMusic?.volume ?? 0.42, 420);
  };

  effect.addEventListener("ended", finish, { once: true });
  effect.addEventListener("error", finish, { once: true });
  void effect.play().catch(finish);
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
    currentEffect?.pause();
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
