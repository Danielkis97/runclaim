import * as Speech from "expo-speech";
import { formatPace } from "../utils/pace";

// Kilometer-marker announcements. Tracks the last km we already announced
// so the recorder can call `maybeAnnounce` on every metrics update without
// triggering repeated speech for the same threshold.

type VoiceCueState = {
  lastAnnouncedKm: number;
  enabled: boolean;
  language: "de" | "en";
};

export function createVoiceCueState(enabled: boolean, language: "de" | "en"): VoiceCueState {
  return { lastAnnouncedKm: 0, enabled, language };
}

export type MetricsForCue = {
  distanceM: number;
  avgPaceSecKm: number;
};

export function maybeAnnounceKilometer(state: VoiceCueState, metrics: MetricsForCue): boolean {
  if (!state.enabled) return false;
  const km = Math.floor(metrics.distanceM / 1000);
  if (km <= state.lastAnnouncedKm) return false;
  state.lastAnnouncedKm = km;
  speak(buildKilometerMessage(km, metrics.avgPaceSecKm, state.language), state.language);
  return true;
}

export function announceStart(state: VoiceCueState) {
  if (!state.enabled) return;
  speak(state.language === "de" ? "Los geht's. Viel Spaß beim Lauf." : "Let's go. Enjoy your run.", state.language);
}

export function announceFinish(state: VoiceCueState, distanceM: number, durationSeconds: number, avgPaceSecKm: number) {
  if (!state.enabled) return;
  const km = (distanceM / 1000).toFixed(2);
  const pace = formatPace(avgPaceSecKm);
  const minutes = Math.floor(durationSeconds / 60);
  const seconds = durationSeconds % 60;
  const time = `${minutes}:${String(seconds).padStart(2, "0")}`;
  speak(
    state.language === "de"
      ? `Stark gelaufen. ${km} Kilometer in ${time}, Schnitt ${pace}.`
      : `Nicely done. ${km} kilometers in ${time}, average pace ${pace}.`,
    state.language,
  );
}

export function announcePause(state: VoiceCueState) {
  if (!state.enabled) return;
  speak(state.language === "de" ? "Pause." : "Paused.", state.language);
}

export function announceResume(state: VoiceCueState) {
  if (!state.enabled) return;
  speak(state.language === "de" ? "Weiter geht's." : "And we're back.", state.language);
}

export function setLanguage(state: VoiceCueState, language: "de" | "en") {
  state.language = language;
}

export function setEnabled(state: VoiceCueState, enabled: boolean) {
  state.enabled = enabled;
  if (!enabled) Speech.stop();
}

function buildKilometerMessage(km: number, paceSecKm: number, language: "de" | "en"): string {
  const pace = formatPace(paceSecKm);
  if (language === "de") {
    return `${km} Kilometer. Pace ${pace}.`;
  }
  return `${km} kilometers. Pace ${pace}.`;
}

// Cache the best available voice id per language. The default system voice is
// often the low-quality "compact" one that sounds flat and robotic; OS devices
// usually also ship an "enhanced"/"premium"/"neural" voice that sounds far more
// natural. We resolve the best one once and reuse it.
const preferredVoice: { de?: string | null; en?: string | null } = {};

function rank(v: Speech.Voice): number {
  const id = (v.identifier || "").toLowerCase();
  const name = (v.name || "").toLowerCase();
  let score = 0;
  // expo-speech exposes quality on iOS; Enhanced is the good one.
  if (v.quality && v.quality === Speech.VoiceQuality?.Enhanced) score += 100;
  if (/premium|enhanced|neural|natural/.test(id + name)) score += 80;
  if (/compact|eloquence/.test(id + name)) score -= 50;
  return score;
}

async function resolvePreferredVoice(language: "de" | "en"): Promise<void> {
  if (preferredVoice[language] !== undefined) return;
  preferredVoice[language] = null; // mark in-flight so we only query once
  try {
    const prefix = language === "de" ? "de" : "en";
    const voices = await Speech.getAvailableVoicesAsync();
    const matches = voices.filter((v) => (v.language || "").toLowerCase().startsWith(prefix));
    if (matches.length) {
      matches.sort((a, b) => rank(b) - rank(a));
      // Only override the system default if we actually found a better-than-flat voice.
      if (rank(matches[0]) > 0) preferredVoice[language] = matches[0].identifier;
    }
  } catch {
    // getAvailableVoicesAsync unsupported (e.g. web) — fall back to default voice.
  }
}

function speak(message: string, language: "de" | "en") {
  // Expo-speech's web fallback throws unless we wrap; on iOS / Android it's
  // a no-op when audio focus is denied which is acceptable behaviour.
  void resolvePreferredVoice(language);
  try {
    const voice = preferredVoice[language] || undefined;
    Speech.speak(message, {
      language: language === "de" ? "de-DE" : "en-US",
      voice,
      // Slightly slower + marginally higher pitch reads as warmer and more
      // human than the default flat 1.0/1.0 cadence.
      rate: 0.94,
      pitch: 1.04,
    });
  } catch {
    // Best-effort; voice cues are non-critical.
  }
}
