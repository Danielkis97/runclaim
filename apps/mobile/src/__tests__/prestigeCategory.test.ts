import { describe, it, expect, vi } from "vitest";

vi.mock("react-native", () => ({
  StyleSheet: { create: (s: unknown) => s, absoluteFillObject: {} },
  View: "View", Text: "Text", Modal: "Modal", Pressable: "Pressable",
  Animated: { View: "View", timing: () => ({ start: () => {} }), Value: class {} },
  Easing: { out: () => () => 0, ease: () => 0 },
}));

vi.mock("react-native-svg", () => ({
  default: "Svg",
  Svg: "Svg",
  Polygon: "Polygon",
  Defs: "Defs",
  LinearGradient: "LinearGradient",
  Stop: "Stop",
  Text: "Text",
}));

vi.mock("../components/paceline/Confetti", () => ({ Confetti: "Confetti" }));
vi.mock("../components/paceline/PulseRing", () => ({ PulseRing: "PulseRing" }));
vi.mock("../components/paceline/Sparkles", () => ({ Sparkles: "Sparkles" }));
vi.mock("../theme/paceline", () => ({
  FONTS: { display: "System", displaySemiBold: "System", displayBlackItalic: "System", monoBold: "System" },
  PACE: { bg: "#000", surface: "#111", surface2: "#222", text: "#fff", textFaint: "#999", textDim: "#888", border: "#333", borderHi: "#444", orange: "#f60", yellow: "#ff0", violet: "#90f", danger: "#f00" },
}));

import { subtitleForCategory } from "../components/AchievementUnlockModal";

describe("prestige category", () => {
  it("subtitleForCategory has a prestige case", () => {
    expect(subtitleForCategory("prestige")).toMatch(/Saison|Prestige/i);
  });
  it("unknown category falls back to default", () => {
    expect(subtitleForCategory("totally_unknown")).toBe("Achievement unlocked");
  });
});
