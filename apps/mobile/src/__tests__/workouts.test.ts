import { describe, expect, it } from "vitest";
import { findPreset, makeRunState, maybeAdvancePhase, totalDurationSec, WORKOUT_PRESETS } from "../services/workouts";

describe("workouts", () => {
  it("ships with at least three presets", () => {
    expect(WORKOUT_PRESETS.length).toBeGreaterThanOrEqual(3);
  });

  it("totalDurationSec sums phase durations", () => {
    const preset = WORKOUT_PRESETS[0];
    const total = totalDurationSec(preset);
    expect(total).toBe(preset.phases.reduce((s, p) => s + p.durationSec, 0));
  });

  it("maybeAdvancePhase returns null before the phase elapses", () => {
    const preset = WORKOUT_PRESETS[0];
    const state = makeRunState(preset);
    const result = maybeAdvancePhase(preset, state, state.phaseStartedAt + 1000);
    expect(result).toBeNull();
    expect(state.currentIndex).toBe(0);
  });

  it("maybeAdvancePhase advances and returns the next phase", () => {
    const preset = WORKOUT_PRESETS[0];
    const state = makeRunState(preset);
    const longAfter = state.phaseStartedAt + (preset.phases[0].durationSec + 1) * 1000;
    const transition = maybeAdvancePhase(preset, state, longAfter);
    expect(transition?.next).toBe(preset.phases[1]);
    expect(transition?.message).toContain(preset.phases[1].label);
    expect(state.currentIndex).toBe(1);
  });

  it("maybeAdvancePhase signals workout finish when no more phases", () => {
    const preset = WORKOUT_PRESETS[0];
    const state = makeRunState(preset);
    state.currentIndex = preset.phases.length - 1;
    const last = preset.phases[state.currentIndex];
    const longAfter = state.phaseStartedAt + (last.durationSec + 1) * 1000;
    const transition = maybeAdvancePhase(preset, state, longAfter);
    expect(transition?.next).toBeNull();
    expect(transition?.message).toMatch(/fertig|finish|Workout/i);
  });

  it("findPreset returns null for unknown id", () => {
    expect(findPreset("does-not-exist")).toBeNull();
    expect(findPreset(null)).toBeNull();
  });
});
