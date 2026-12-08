// Interval-workout presets. Each phase is a duration in seconds + a label.
// The screen advances through phases on elapsed-time and announces phase
// transitions via the existing voice-cue engine. Adding a new preset is a
// single entry in PRESETS — no other code needs to change.
//
// Speech is deliberately NOT imported here so vitest (which doesn't have a
// react-native runtime) can exercise the phase-advance maths. The screen
// owns the announcement side-effects via announcePhase / announceFinish.

export type WorkoutPhase = {
  durationSec: number;
  label: string;           // "Schnell", "Locker", "Aufwärmen", "Cooldown"
  intensity: "easy" | "tempo" | "hard";
};

export type WorkoutPreset = {
  id: string;
  title: string;
  description: string;
  phases: WorkoutPhase[];
};

export const WORKOUT_PRESETS: WorkoutPreset[] = [
  {
    id: "easy20",
    title: "Lockere 20",
    description: "20 Min ruhiges Joggen",
    phases: [
      { durationSec: 5 * 60, label: "Aufwärmen", intensity: "easy" },
      { durationSec: 10 * 60, label: "Locker", intensity: "easy" },
      { durationSec: 5 * 60, label: "Cooldown", intensity: "easy" },
    ],
  },
  {
    id: "intervals_5x400",
    title: "5 × 1 min hart / 2 min locker",
    description: "Intervalle für Pace",
    phases: [
      { durationSec: 5 * 60, label: "Aufwärmen", intensity: "easy" },
      ...Array.from({ length: 5 }).flatMap((_, i) => [
        { durationSec: 60, label: `Schnell ${i + 1}/5`, intensity: "hard" as const },
        { durationSec: 120, label: `Locker ${i + 1}/5`, intensity: "easy" as const },
      ]),
      { durationSec: 5 * 60, label: "Cooldown", intensity: "easy" },
    ],
  },
  {
    id: "tempo_15",
    title: "Tempo 15",
    description: "5 Min easy / 10 Min Tempo / 5 Min easy",
    phases: [
      { durationSec: 5 * 60, label: "Aufwärmen", intensity: "easy" },
      { durationSec: 10 * 60, label: "Tempo", intensity: "tempo" },
      { durationSec: 5 * 60, label: "Cooldown", intensity: "easy" },
    ],
  },
];

export function totalDurationSec(preset: WorkoutPreset): number {
  return preset.phases.reduce((sum, p) => sum + p.durationSec, 0);
}

export type WorkoutRunState = {
  presetId: string;
  currentIndex: number;     // phase index
  phaseStartedAt: number;   // ms (Date.now())
};

export function makeRunState(preset: WorkoutPreset): WorkoutRunState {
  return { presetId: preset.id, currentIndex: 0, phaseStartedAt: Date.now() };
}

export type PhaseTransition = {
  next: WorkoutPhase | null;       // null = workout finished
  message: string;                 // pre-built de-DE TTS string
};

// Advances the run state if the current phase has elapsed. Returns a
// transition descriptor (or null if no transition fired). The screen
// hands `message` to its existing voice-cue engine.
export function maybeAdvancePhase(
  preset: WorkoutPreset,
  state: WorkoutRunState,
  now: number = Date.now(),
): PhaseTransition | null {
  const phase = preset.phases[state.currentIndex];
  if (!phase) return null;
  const elapsed = (now - state.phaseStartedAt) / 1000;
  if (elapsed < phase.durationSec) return null;
  state.currentIndex += 1;
  state.phaseStartedAt = now;
  const next = preset.phases[state.currentIndex] ?? null;
  return { next, message: buildMessage(next) };
}

function buildMessage(next: WorkoutPhase | null): string {
  if (!next) return "Workout fertig. Stark gemacht.";
  if (next.intensity === "hard") return `${next.label}. Push.`;
  if (next.intensity === "tempo") return `${next.label}. Halten.`;
  return `${next.label}. Locker durchatmen.`;
}

export function findPreset(presetId: string | null | undefined): WorkoutPreset | null {
  if (!presetId) return null;
  return WORKOUT_PRESETS.find((p) => p.id === presetId) ?? null;
}
