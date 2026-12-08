import type { NativeStackScreenProps } from "@react-navigation/native-stack";
import { useCallback, useEffect, useState } from "react";
import { Pressable, RefreshControl, SafeAreaView, ScrollView, StyleSheet, Text, View } from "react-native";
import { ErrorState } from "../components/ErrorState";
import { Card } from "../components/paceline/Card";
import { Chip } from "../components/paceline/Chip";
import { Jersey } from "../components/paceline/Jersey";
import type { RootStackParamList } from "../navigation/AppNavigator";
import { getRegionalLeaderboard, type RegionEntry, type RegionalLeaderboard } from "../services/regionsApi";
import { FONTS, PACE } from "../theme/paceline";

type Props = NativeStackScreenProps<RootStackParamList, "RegionsLeaderboard">;
type Period = "week" | "month" | "all";

export function RegionsLeaderboardScreen({ navigation }: Props) {
  const [period, setPeriod] = useState<Period>("week");
  const [data, setData] = useState<RegionalLeaderboard | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async (forPeriod: Period) => {
    setError(null);
    try {
      const next = await getRegionalLeaderboard(forPeriod);
      setData(next);
    } catch (err) {
      setError((err as Error).message || "load_failed");
    }
  }, []);

  useEffect(() => {
    load(period);
  }, [period, load]);

  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    await load(period);
    setRefreshing(false);
  }, [period, load]);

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
          <Chip kind="ghost">Tournament</Chip>
        </View>

        <Text style={styles.title}>Region <Text style={styles.titleAccent}>vs Region</Text>.</Text>
        <Text style={styles.subtitle}>
          Welches Bundesland ist am effizientesten beim Cell-Capture? Ranking nach Cells / km —
          mehr Cells pro Kilometer = bessere Strategie, nicht nur längere Strecken.
        </Text>

        <View style={styles.scopeRow}>
          {(["week", "month", "all"] as const).map((p) => (
            <Pressable
              key={p}
              style={[styles.scopeBtn, period === p && styles.scopeBtnActive]}
              onPress={() => setPeriod(p)}
            >
              <Text style={[styles.scopeLabel, period === p && styles.scopeLabelActive]}>
                {p === "week" ? "WOCHE" : p === "month" ? "MONAT" : "ALL"}
              </Text>
            </Pressable>
          ))}
        </View>

        {error && <ErrorState message={error} />}

        {data && data.entries.length === 0 && (
          <Card>
            <Text style={styles.muted}>
              Noch keine Aktivitäten in diesem Zeitraum. Starte einen Run, dein Bundesland ist
              dabei, sobald GPS-Daten ankommen.
            </Text>
          </Card>
        )}

        {data && data.me_region && (
          <View style={styles.meBadge}>
            <Text style={styles.meKicker}>DEINE REGION</Text>
            <Text style={styles.meValue}>
              {data.me ? `${data.me.name} · ${data.me.cells_per_km} cells/km · #${data.me.rank}` : data.me_region}
            </Text>
          </View>
        )}

        <View style={styles.list}>
          {(data?.entries ?? []).map((entry) => (
            <RegionRow
              key={entry.region_code}
              entry={entry}
              isMe={entry.region_code === data?.me_region}
            />
          ))}
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

function RegionRow({ entry, isMe }: { entry: RegionEntry; isMe: boolean }) {
  return (
    <View style={[styles.row, isMe && styles.rowMine]}>
      <Jersey size={22} color={entry.rank === 1 ? PACE.orange : isMe ? PACE.teal : PACE.text}>
        {`#${entry.rank}`}
      </Jersey>
      <View style={styles.rowBody}>
        <Text style={styles.rowName}>{entry.name}</Text>
        <Text style={styles.rowMeta}>
          {entry.distance_km.toFixed(1)} km · {entry.captures} caps · {entry.runners} runner
        </Text>
      </View>
      <View style={styles.rowRight}>
        <Text style={styles.rowMetric}>{entry.cells_per_km.toFixed(3)}</Text>
        <Text style={styles.rowMetricLabel}>cells/km</Text>
      </View>
    </View>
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
  subtitle: { color: PACE.textDim, fontFamily: FONTS.display, fontSize: 14, lineHeight: 20 },
  scopeRow: { flexDirection: "row", gap: 8 },
  scopeBtn: {
    flexGrow: 1,
    paddingVertical: 8,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: PACE.border,
    alignItems: "center",
  },
  scopeBtnActive: { backgroundColor: PACE.surface, borderColor: PACE.orange },
  scopeLabel: { color: PACE.textFaint, fontFamily: FONTS.monoBold, fontSize: 11, letterSpacing: 0.8 },
  scopeLabelActive: { color: PACE.orange },
  meBadge: {
    backgroundColor: "rgba(255,107,26,0.10)",
    borderColor: PACE.orange,
    borderWidth: 1,
    borderRadius: 16,
    padding: 12,
    gap: 4,
  },
  meKicker: { color: PACE.orange, fontFamily: FONTS.monoBold, fontSize: 10, letterSpacing: 1.2 },
  meValue: { color: PACE.text, fontFamily: FONTS.displaySemiBold, fontSize: 15 },
  list: { gap: 8 },
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    backgroundColor: PACE.surface,
    borderColor: PACE.border,
    borderWidth: 1,
    borderRadius: 14,
    padding: 12,
  },
  rowMine: { borderColor: PACE.teal },
  rowBody: { flex: 1, gap: 2 },
  rowName: { color: PACE.text, fontFamily: FONTS.displaySemiBold, fontSize: 14 },
  rowMeta: { color: PACE.textDim, fontFamily: FONTS.mono, fontSize: 11 },
  rowRight: { alignItems: "flex-end" },
  rowMetric: { color: PACE.text, fontFamily: FONTS.displayBlackItalic, fontSize: 18 },
  rowMetricLabel: { color: PACE.textFaint, fontFamily: FONTS.monoBold, fontSize: 9, letterSpacing: 0.8 },
  error: { color: PACE.danger, fontFamily: FONTS.displaySemiBold, fontSize: 13 },
  muted: { color: PACE.textDim, fontFamily: FONTS.display, fontSize: 13 },
});
