import type { NativeStackScreenProps } from "@react-navigation/native-stack";
import { useCallback, useEffect, useState } from "react";
import { Pressable, RefreshControl, SafeAreaView, ScrollView, StyleSheet, Text, View } from "react-native";
import { ErrorState } from "../components/ErrorState";
import Svg, { Polygon, Text as SvgText } from "react-native-svg";
import { AchievementUnlockModal, subtitleForCategory, type AchievementUnlockPayload } from "../components/AchievementUnlockModal";
import { Chip } from "../components/paceline/Chip";
import { Jersey } from "../components/paceline/Jersey";
import type { RootStackParamList } from "../navigation/AppNavigator";
import { getAchievements, type Achievement, type AchievementCategory, type AchievementsResponse } from "../services/statsApi";
import { FONTS, PACE } from "../theme/paceline";

type Props = NativeStackScreenProps<RootStackParamList, "Achievements">;

const TIER_COLOR: Record<Achievement["tier"], string> = {
  bronze: "#CD7F32",
  silver: "#C0C0C0",
  gold: PACE.yellow,
  legendary: PACE.violet,
};

type FilterKey = "all" | AchievementCategory;

const FILTERS: Array<{ key: FilterKey; label: string }> = [
  { key: "all", label: "Alle" },
  { key: "distance", label: "Distanz" },
  { key: "capture", label: "Capture" },
  { key: "touch", label: "Touch" },
  { key: "team", label: "Team" },
  { key: "region", label: "Region" },
  { key: "group", label: "Group" },
  { key: "streak", label: "Streak" },
  { key: "prestige", label: "Prestige" },
];

export function AchievementsScreen({ navigation }: Props) {
  const [data, setData] = useState<AchievementsResponse | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [filter, setFilter] = useState<FilterKey>("all");
  // Tapping any unlocked badge replays the cinematic AchievementUnlockModal
  // (`paceline-fun.jsx` PaceAchievementUnlock). Locked badges are inert.
  const [replay, setReplay] = useState<AchievementUnlockPayload | null>(null);

  const load = useCallback(async () => {
    setError(null);
    try {
      setData(await getAchievements());
    } catch (err) {
      setError((err as Error).message || "load_failed");
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    await load();
    setRefreshing(false);
  }, [load]);

  return (
    <SafeAreaView style={styles.safe}>
      <ScrollView
        contentContainerStyle={styles.content}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={PACE.orange} colors={[PACE.orange]} />}
      >
        <View style={styles.headerRow}>
          <Pressable onPress={() => navigation.goBack()} style={styles.back}>
            <Text style={styles.backText}>← Back</Text>
          </Pressable>
          <Chip kind="ghost">Badges</Chip>
        </View>

        <Text style={styles.title}>Your <Text style={styles.titleAccent}>badges</Text>.</Text>

        {data && (
          <View style={styles.summaryRow}>
            <Jersey size={28} color={PACE.orange}>{`${data.unlocked} / ${data.total}`}</Jersey>
            <Text style={styles.summaryLabel}>Unlocked</Text>
          </View>
        )}

        {error && <ErrorState message={error} onRetry={load} />}

        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.filterRow}>
          {FILTERS.map((opt) => {
            const active = filter === opt.key;
            return (
              <Pressable
                key={opt.key}
                onPress={() => setFilter(opt.key)}
                style={[styles.filterChip, active && styles.filterChipActive]}
              >
                <Text style={[styles.filterLabel, active && styles.filterLabelActive]}>
                  {opt.label.toUpperCase()}
                </Text>
              </Pressable>
            );
          })}
        </ScrollView>

        <View style={styles.list}>
          {sortByProgress(
            (data?.items ?? []).filter(
              (item) => filter === "all" || (item.category ?? "general") === filter,
            ),
          ).map((item) => (
            <BadgeRow
              key={item.key}
              item={item}
              onPress={item.unlocked ? () => setReplay(toUnlockPayload(item)) : undefined}
            />
          ))}
        </View>
      </ScrollView>
      <AchievementUnlockModal payload={replay} onDismiss={() => setReplay(null)} />
    </SafeAreaView>
  );
}

function toUnlockPayload(item: Achievement): AchievementUnlockPayload {
  return {
    key: item.key,
    title: item.title,
    description: item.description,
    tier: item.tier,
    milestone: deriveMilestone(item),
    subtitle: subtitleForCategory(item.category),
  };
}

function deriveMilestone(item: Achievement): string | undefined {
  if (!item.progress || item.progress.target <= 0) return undefined;
  const t = item.progress.target;
  // Distance targets are stored in metres but read as kilometres on the
  // badge ("100" for the 100 km club).
  if (item.category === "distance" && t >= 1000) return `${Math.round(t / 1000)}`;
  return `${t}`;
}

// Sort: unlocked last, then "nearly there" first (highest fraction). Boolean
// badges without a progress field land between the two — they're either
// 100% (in unlocked) or 0% (unknown progress).
function sortByProgress(items: Achievement[]): Achievement[] {
  const score = (item: Achievement): number => {
    if (item.unlocked) return -1;
    if (!item.progress || item.progress.target <= 0) return 0;
    return item.progress.current / item.progress.target;
  };
  return [...items].sort((a, b) => {
    if (a.unlocked !== b.unlocked) return a.unlocked ? 1 : -1;
    return score(b) - score(a);
  });
}

function formatProgress(current: number, target: number): string {
  // Pretty-print metres as km for any target >= 1000 m, otherwise raw int.
  if (target >= 1000) {
    return `${(current / 1000).toFixed(current >= 10_000 ? 0 : 1)} / ${(target / 1000).toFixed(0)} km`;
  }
  return `${Math.floor(current)} / ${target}`;
}

function BadgeRow({ item, onPress }: { item: Achievement; onPress?: () => void }) {
  const color = TIER_COLOR[item.tier];
  const hasProgress = !item.unlocked && item.progress && item.progress.target > 0;
  const ratio = hasProgress ? Math.min(1, item.progress!.current / item.progress!.target) : 0;
  const nearlyThere = hasProgress && ratio >= 0.75;
  // 48px pointy hex glyph filled with the tier color (or muted when locked).
  const hex = (size: number): string => {
    const r = size / 2;
    const points: string[] = [];
    for (let i = 0; i < 6; i++) {
      const a = (Math.PI / 3) * i - Math.PI / 2;
      points.push(`${(r + Math.cos(a) * r * 0.92).toFixed(1)},${(r + Math.sin(a) * r * 0.92).toFixed(1)}`);
    }
    return points.join(" ");
  };
  return (
    <Pressable
      onPress={onPress}
      disabled={!onPress}
      style={[styles.row, item.unlocked ? { backgroundColor: "rgba(255,107,26,0.06)" } : null]}
    >
      <Svg width={48} height={48} viewBox="0 0 48 48">
        <Polygon
          points={hex(48)}
          fill={item.unlocked ? color : PACE.surface2}
          stroke={item.unlocked ? color : PACE.border}
          strokeWidth={1.5}
        />
        {item.unlocked && (
          <SvgText
            x={24}
            y={31}
            textAnchor="middle"
            fontSize={18}
            fontFamily={FONTS.displayBlack}
            fill={PACE.bg}
          >
            ✓
          </SvgText>
        )}
      </Svg>
      <View style={{ flex: 1, gap: 4 }}>
        <View style={styles.rowHeader}>
          <Text style={[styles.rowTitle, item.unlocked && { color }]}>{item.title}</Text>
          {nearlyThere && (
            <View style={styles.nearlyChip}>
              <Text style={styles.nearlyLabel}>NEARLY THERE</Text>
            </View>
          )}
        </View>
        <Text style={styles.rowDesc}>{item.description}</Text>
        {hasProgress && (
          <View style={styles.progressWrap}>
            <View style={styles.progressTrack}>
              <View style={[styles.progressFill, { width: `${Math.round(ratio * 100)}%`, backgroundColor: color }]} />
            </View>
            <Text style={styles.progressLabel}>
              {formatProgress(item.progress!.current, item.progress!.target)}
            </Text>
          </View>
        )}
      </View>
      <Text style={[styles.rowTier, { color: item.unlocked ? color : PACE.textFaint }]}>
        {item.tier.slice(0, 1).toUpperCase()}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: PACE.bg },
  content: { padding: 18, gap: 14 },
  headerRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  back: { paddingHorizontal: 12, paddingVertical: 6, borderRadius: 12, backgroundColor: PACE.surface, borderColor: PACE.border, borderWidth: 1 },
  backText: { color: PACE.text, fontFamily: FONTS.monoBold, fontSize: 11, letterSpacing: 0.5, textTransform: "uppercase" },
  title: { color: PACE.text, fontFamily: FONTS.displayBlackItalic, fontSize: 40, lineHeight: 42, letterSpacing: -1.3, marginTop: 6 },
  titleAccent: { color: PACE.orange },
  summaryRow: { flexDirection: "row", alignItems: "baseline", gap: 12 },
  summaryLabel: { color: PACE.textFaint, fontFamily: FONTS.monoBold, fontSize: 10, letterSpacing: 1, textTransform: "uppercase" },
  list: { gap: 8 },
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingVertical: 12,
    paddingHorizontal: 14,
    backgroundColor: PACE.surface,
    borderColor: PACE.border,
    borderWidth: 1,
    borderRadius: 16,
  },
  rowHeader: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    flexWrap: "wrap",
  },
  rowTitle: { color: PACE.text, fontFamily: FONTS.displaySemiBold, fontSize: 14 },
  rowDesc: { color: PACE.textDim, fontFamily: FONTS.display, fontSize: 12, lineHeight: 16 },
  rowTier: {
    fontFamily: FONTS.displayBlackItalic,
    fontSize: 18,
    letterSpacing: 0.5,
  },
  nearlyChip: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
    borderWidth: 1,
    borderColor: "rgba(255,217,61,0.5)",
    backgroundColor: "rgba(255,217,61,0.12)",
  },
  nearlyLabel: {
    color: PACE.yellow,
    fontFamily: FONTS.monoBold,
    fontSize: 9,
    letterSpacing: 0.8,
  },
  progressWrap: { gap: 4, marginTop: 4 },
  progressTrack: { height: 4, borderRadius: 2, backgroundColor: PACE.surface2, overflow: "hidden" },
  progressFill: { height: "100%", borderRadius: 2 },
  progressLabel: { color: PACE.textFaint, fontFamily: FONTS.monoBold, fontSize: 9, letterSpacing: 0.6 },
  error: { color: PACE.danger, fontFamily: FONTS.displaySemiBold, fontSize: 13 },
  filterRow: { gap: 6, paddingRight: 8 },
  filterChip: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 12,
    backgroundColor: PACE.surface,
    borderColor: PACE.border,
    borderWidth: 1,
  },
  filterChipActive: { backgroundColor: PACE.orange, borderColor: PACE.orange },
  filterLabel: { color: PACE.text, fontFamily: FONTS.monoBold, fontSize: 11, letterSpacing: 0.8 },
  filterLabelActive: { color: "#0B0D12" },
});
