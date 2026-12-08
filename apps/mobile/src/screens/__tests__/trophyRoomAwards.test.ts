import { describe, expect, it, vi } from "vitest";

// Mock React Native and native dependencies so the pure helper can be imported
// without a native runtime. The helper `groupAwardsBySeason` is a pure TS function.
vi.mock("react-native", () => ({
  StyleSheet: { create: (s: unknown) => s },
  View: "View",
  Text: "Text",
  ScrollView: "ScrollView",
  SafeAreaView: "SafeAreaView",
  Pressable: "Pressable",
  RefreshControl: "RefreshControl",
}));
vi.mock("../../components/ErrorState", () => ({ ErrorState: "ErrorState" }));
vi.mock("../../components/paceline/Chip", () => ({ Chip: "Chip" }));
vi.mock("../../navigation/AppNavigator", () => ({}));
vi.mock("../../services/fitnessApi", () => ({ getTrophies: vi.fn(async () => []) }));
vi.mock("../../services/statsApi", () => ({ getSeasonAwards: vi.fn(async () => ({ awards: [], limit: 50, offset: 0 })) }));
vi.mock("../../theme/paceline", () => ({
  FONTS: { display: "System", displaySemiBold: "System", displayBlackItalic: "System", monoBold: "System" },
  PACE: { bg: "#000", surface: "#111", text: "#fff", textFaint: "#999", textDim: "#888", border: "#333", orange: "#f60", yellow: "#ff0", violet: "#90f", danger: "#f00" },
}));

import { groupAwardsBySeason } from "../TrophyRoomScreen";
import type { SeasonAward } from "../../services/statsApi";

const a = (
  season_id: number,
  season_name: string,
  lt: SeasonAward["leaderboard_type"],
  rank: number,
  tier: SeasonAward["tier"],
): SeasonAward => ({
  season_id,
  season_name,
  leaderboard_type: lt,
  rank,
  tier,
  points_snapshot: 0,
  created_at: "",
});

describe("groupAwardsBySeason", () => {
  it("groups by season, newest first", () => {
    const groups = groupAwardsBySeason([
      a(4, "Month 2026-04", "overall", 1, "champion"),
      a(5, "Month 2026-05", "overall", 1, "champion"),
      a(5, "Month 2026-05", "running", 3, "podium"),
    ]);
    expect(groups.map((g) => g.season_id)).toEqual([5, 4]);
    expect(groups[0].awards).toHaveLength(2);
  });

  it("returns empty array for no awards", () => {
    const groups = groupAwardsBySeason([]);
    expect(groups).toHaveLength(0);
  });

  it("preserves within-season order from server", () => {
    const groups = groupAwardsBySeason([
      a(5, "Month 2026-05", "overall", 1, "champion"),
      a(5, "Month 2026-05", "running", 3, "podium"),
      a(5, "Month 2026-05", "walking", 2, "podium"),
    ]);
    expect(groups).toHaveLength(1);
    expect(groups[0].awards.map((aw) => aw.leaderboard_type)).toEqual([
      "overall",
      "running",
      "walking",
    ]);
  });
});
