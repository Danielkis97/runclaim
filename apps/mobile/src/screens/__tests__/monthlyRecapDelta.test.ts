import { describe, it, expect, vi } from "vitest";

// Mock React Native and native dependencies so the pure helper can be imported
// without a native runtime.
vi.mock("react-native", () => ({
  StyleSheet: { create: (s: unknown) => s },
  View: "View",
  Text: "Text",
  ScrollView: "ScrollView",
  SafeAreaView: "SafeAreaView",
  Pressable: "Pressable",
  ActivityIndicator: "ActivityIndicator",
}));
vi.mock("../../components/ErrorState", () => ({ ErrorState: "ErrorState" }));
vi.mock("../../navigation/AppNavigator", () => ({}));
vi.mock("../../services/statsApi", () => ({ getMonthlyRecap: vi.fn(async () => null) }));
vi.mock("../../theme/paceline", () => ({
  FONTS: { display: "System", displaySemiBold: "System", displayBlackItalic: "System", monoBold: "System", mono: "System" },
  PACE: { bg: "#000", surface: "#111", text: "#fff", textFaint: "#999", textDim: "#888", border: "#333", orange: "#f60" },
}));

import { formatSignedDelta } from "../MonthlyRecapScreen";

describe("formatSignedDelta", () => {
  it("formats sign with arrows", () => {
    expect(formatSignedDelta(5)).toBe("↑5");
    expect(formatSignedDelta(-3)).toBe("↓3");
    expect(formatSignedDelta(0)).toBe("±0");
  });
});
