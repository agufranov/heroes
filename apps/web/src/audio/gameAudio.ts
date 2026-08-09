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

function startDesiredMusic(): void {
  if (!desiredMusic || muted || typeof Audio === "undefined") return;

  if (!currentMusic || currentSource !== desiredMusic.source) {
    currentMusic?.pause();
    currentMusic = new Audio();
    currentSource = desiredMusic.source;
    currentMusic.preload = "auto";
    currentMusic.src = desiredMusic.source;
  }

  currentMusic.loop = desiredMusic.loop;
  currentMusic.volume = desiredMusic.volume;
  installUnlockListeners();
  void currentMusic.play().then(removeUnlockListeners).catch(() => {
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
