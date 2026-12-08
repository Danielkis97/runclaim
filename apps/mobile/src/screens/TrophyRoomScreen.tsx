import type { NativeStackScreenProps } from "@react-navigation/native-stack";
import { useCallback, useEffect, useState } from "react";
import { Pressable, RefreshControl, SafeAreaView, ScrollView, StyleSheet, Text, View } from "react-native";
import { ErrorState } from "../components/ErrorState";
import { Chip } from "../components/paceline/Chip";
import type { RootStackParamList } from "../navigation/AppNavigator";
import { getTrophies, type Trophy } from "../services/fitnessApi";
import { getRegionAwards, getSeasonAwards, type RegionAward, type SeasonAward } from "../services/statsApi";
import { FONTS, PACE } from "../theme/paceline";

const TIER_GLYPH = { champion: "🥇", podium: "🏅", top10: "⭐" } as const;
const BOARD_LABEL = { overall: "Gesamt", running: "Laufen", walking: "Gehen" } as const;

export function groupAwardsBySeason(
  awards: SeasonAward[],
): { season_id: number; season_name: string; awards: SeasonAward[] }[] {
  const map = new Map<number, { season_id: number; season_name: string; awards: SeasonAward[] }>();
  for (const aw of awards) {
    if (!map.has(aw.season_id)) {
      map.set(aw.season_id, { season_id: aw.season_id, season_name: aw.season_name, awards: [] });
    }
    map.get(aw.season_id)!.awards.push(aw);
  }
  // sort season groups newest-first (highest season_id first)
  return Array.from(map.values()).sort((a, b) => b.season_id - a.season_id);
}

type Props = NativeStackScreenProps<RootStackParamList, "TrophyRoom">;

const TIER_COLOR: Record<Trophy["tier"], string> = {
  bronze: "#CD7F32",
  silver: "#C0C0C0",
  gold: PACE.yellow,
  legendary: PACE.violet,
};

const KIND_LABEL: Record<Trophy["kind"], string> = {
  achievement: "BADGE",
  milestone: "MILESTONE",
  team_win: "TEAM-SIEG",
  challenge_win: "CREW-SIEG",
};

const KIND_ICON: Record<Trophy["kind"], string> = {
  achievement: "★",
  milestone: "⌬",
  team_win: "♛",
  challenge_win: "✦",
};

export function TrophyRoomScreen({ navigation }: Props) {
  const [items, setItems] = useState<Trophy[] | null>(null);
  const [awards, setAwards] = useState<SeasonAward[] | null>(null);
  const [regionAwards, setRegionAwards] = useState<RegionAward[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async () => {
    setError(null);
    try {
      setItems(await getTrophies());
    } catch (err) {
      setError((err as Error).message);
    }
    try {
      setAwards((await getSeasonAwards()).awards);
    } catch {
      // season awards are non-critical; silently ignore
    }
    try {
      setRegionAwards((await getRegionAwards()).awards);
    } catch {
      // region awards are non-critical; silently ignore
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    await load();
    setRefreshing(false);
  }, [load]);

  const grouped = (items ?? []).reduce<Record<Trophy["kind"], Trophy[]>>((acc, t) => {
    if (!acc[t.kind]) acc[t.kind] = [];
    acc[t.kind].push(t);
    return acc;
  }, {} as Record<Trophy["kind"], Trophy[]>);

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
          <Chip kind="ghost">Trophies</Chip>
        </View>

        <Text style={styles.title}>Hall of <Text style={styles.titleAccent}>Fame</Text>.</Text>

        {error && <ErrorState message={error} onRetry={load} />}
        {items !== null && items.length === 0 && (
          <Text style={styles.empty}>Noch keine Trophäen. Erster Run = erste Badge.</Text>
        )}

        {items && items.length > 0 && (
          <View style={styles.tilesRow}>
            <View style={styles.tile}>
              <Text style={[styles.tileValue, { color: PACE.orange }]}>{(grouped.achievement ?? []).length}</Text>
              <Text style={styles.tileLabel}>BADGES</Text>
            </View>
            <View style={styles.tile}>
              <Text style={[styles.tileValue, { color: PACE.yellow }]}>{(grouped.milestone ?? []).length}</Text>
              <Text style={styles.tileLabel}>MILESTONES</Text>
            </View>
            <View style={styles.tile}>
              <Text style={[styles.tileValue, { color: PACE.violet }]}>
                {((grouped.team_win ?? []).length + (grouped.challenge_win ?? []).length)}
              </Text>
              <Text style={styles.tileLabel}>WINS</Text>
            </View>
          </View>
        )}

        {(["achievement", "milestone", "team_win", "challenge_win"] as Trophy["kind"][]).map((kind) => {
          const list = grouped[kind] ?? [];
          if (list.length === 0) return null;
          return (
            <View key={kind} style={styles.section}>
              <Text style={styles.sectionLabel}>
                {KIND_LABEL[kind]} · {list.length}
              </Text>
              {list.map((t) => (
                <TrophyRow key={t.kind + "-" + t.key} trophy={t} />
              ))}
            </View>
          );
        })}

        {awards !== null && (
          <View style={styles.section}>
            <Text style={styles.sectionLabel}>VERGANGENE SEASONS{awards.length > 0 ? ` · ${awards.length}` : ""}</Text>
            {awards.length === 0 ? (
              <Text style={styles.empty}>Noch keine Season-Awards. Bleib dran – der nächste Monat wartet!</Text>
            ) : (
              groupAwardsBySeason(awards).map((g) => (
                <View key={g.season_id} style={{ gap: 4 }}>
                  <Text style={styles.sectionLabel}>{g.season_name}</Text>
                  {g.awards.map((aw) => (
                    <Text key={aw.leaderboard_type} style={{ color: PACE.text, fontFamily: FONTS.display }}>
                      {TIER_GLYPH[aw.tier]} {BOARD_LABEL[aw.leaderboard_type]} #{aw.rank}
                    </Text>
                  ))}
                </View>
              ))
            )}
          </View>
        )}

        {regionAwards !== null && regionAwards.length > 0 && (
          <View style={styles.section}>
            <Text style={styles.sectionLabel}>BUNDESLAND-TITEL · {regionAwards.length}</Text>
            {regionAwards.map((a) => (
              <Text key={a.period_label} style={{ color: PACE.text, fontFamily: FONTS.display }}>
                🏅 {a.region_name} · Monats-Champion {a.period_label}
              </Text>
            ))}
          </View>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

function TrophyRow({ trophy }: { trophy: Trophy }) {
  const color = TIER_COLOR[trophy.tier];
  return (
    <View style={[styles.row, { borderColor: color }]}>
      <View style={[styles.iconBox, { backgroundColor: color }]}>
        <Text style={styles.iconText}>{KIND_ICON[trophy.kind]}</Text>
      </View>
      <View style={styles.rowBody}>
        <Text style={[styles.rowTitle, { color }]}>{trophy.title}</Text>
        <Text style={styles.rowSub}>{trophy.subtitle}</Text>
        {trophy.earned_at && (
          <Text style={styles.rowDate}>{new Date(trophy.earned_at).toLocaleDateString()}</Text>
        )}
      </View>
      <Text style={[styles.tierLabel, { color }]}>{trophy.tier.toUpperCase()}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: PACE.bg },
  content: { padding: 18, gap: 12 },
  headerRow: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  back: { paddingHorizontal: 12, paddingVertical: 6, borderRadius: 12, backgroundColor: PACE.surface, borderColor: PACE.border, borderWidth: 1 },
  backText: { color: PACE.text, fontFamily: FONTS.monoBold, fontSize: 11, letterSpacing: 0.5 },
  title: { color: PACE.text, fontFamily: FONTS.displayBlackItalic, fontSize: 40, lineHeight: 42, letterSpacing: -1.3, marginTop: 4 },
  titleAccent: { color: PACE.orange },
  error: { color: PACE.danger, fontFamily: FONTS.displaySemiBold, fontSize: 13 },
  empty: { color: PACE.textFaint, fontFamily: FONTS.display, fontSize: 14, marginTop: 12 },
  tilesRow: { flexDirection: "row", gap: 8 },
  tile: {
    flex: 1,
    backgroundColor: PACE.surface,
    borderColor: PACE.border, borderWidth: 1,
    borderRadius: 16,
    paddingVertical: 14, paddingHorizontal: 12,
    alignItems: "flex-start",
    gap: 4,
  },
  tileValue: { fontFamily: FONTS.displayBlackItalic, fontSize: 36, lineHeight: 38, letterSpacing: -1.2 },
  tileLabel: { color: PACE.textFaint, fontFamily: FONTS.monoBold, fontSize: 10, letterSpacing: 0.9 },
  section: { gap: 6, marginTop: 4 },
  sectionLabel: { color: PACE.textFaint, fontFamily: FONTS.monoBold, fontSize: 10, letterSpacing: 1.2, marginTop: 8 },
  row: { flexDirection: "row", alignItems: "center", gap: 12, backgroundColor: PACE.surface, borderWidth: 1, borderRadius: 16, padding: 12 },
  iconBox: { width: 38, height: 38, borderRadius: 19, alignItems: "center", justifyContent: "center" },
  iconText: { color: "#0B0D12", fontFamily: FONTS.displayBlackItalic, fontSize: 20 },
  rowBody: { flex: 1, gap: 2 },
  rowTitle: { fontFamily: FONTS.displaySemiBold, fontSize: 14 },
  rowSub: { color: PACE.textDim, fontFamily: FONTS.display, fontSize: 12, lineHeight: 16 },
  rowDate: { color: PACE.textFaint, fontFamily: FONTS.monoBold, fontSize: 9, letterSpacing: 0.6, marginTop: 2 },
  tierLabel: { fontFamily: FONTS.monoBold, fontSize: 9, letterSpacing: 0.8 },
});
