import type { NativeStackScreenProps } from "@react-navigation/native-stack";
import { useCallback, useEffect, useState } from "react";
import { Pressable, RefreshControl, SafeAreaView, ScrollView, StyleSheet, Text, View } from "react-native";
import { ErrorState } from "../components/ErrorState";
import { Chip } from "../components/paceline/Chip";
import { Jersey } from "../components/paceline/Jersey";
import { teamColorHex } from "../components/TeamColorPicker";
import type { RootStackParamList } from "../navigation/AppNavigator";
import { getTeamLeaderboard, type TeamEntry, type TeamLeaderboard } from "../services/teamsApi";
import { FONTS, PACE } from "../theme/paceline";

type Props = NativeStackScreenProps<RootStackParamList, "TeamLeaderboard">;
type Period = "week" | "month" | "all";

export function TeamLeaderboardScreen({ navigation }: Props) {
  const [period, setPeriod] = useState<Period>("week");
  const [data, setData] = useState<TeamLeaderboard | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async (forPeriod: Period) => {
    setError(null);
    try {
      const next = await getTeamLeaderboard(forPeriod);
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
          <Chip kind="ghost">Teams</Chip>
        </View>

        <Text style={styles.title}>Team <Text style={styles.titleAccent}>vs Team</Text>.</Text>
        <Text style={styles.subtitle}>
          4 Farben, ein Wettkampf. Sortiert nach Cells / km, Effizienz statt Brute-Force-Kilometer.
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

        {data && data.me_color && (
          <View style={[styles.meBadge, { borderColor: teamColorHex(data.me_color) ?? PACE.orange }]}>
            <Text style={[styles.meKicker, { color: teamColorHex(data.me_color) ?? PACE.orange }]}>DEIN TEAM</Text>
            <Text style={styles.meValue}>
              {data.me ? `${data.me.team_color.toUpperCase()} · ${data.me.cells_per_km} cells/km · #${data.me.rank}` : data.me_color}
            </Text>
          </View>
        )}

        <View style={styles.list}>
          {(data?.entries ?? []).map((entry) => (
            <TeamRow key={entry.team_color} entry={entry} isMe={entry.team_color === data?.me_color} />
          ))}
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

function TeamRow({ entry, isMe }: { entry: TeamEntry; isMe: boolean }) {
  const color = teamColorHex(entry.team_color) ?? PACE.text;
  return (
    <View style={[styles.row, { borderColor: isMe ? color : PACE.border }]}>
      <Jersey size={22} color={color}>{`#${entry.rank}`}</Jersey>
      <View style={[styles.colorBar, { backgroundColor: color }]} />
      <View style={styles.rowBody}>
        <Text style={[styles.rowName, { color }]}>{entry.team_color.toUpperCase()}</Text>
        <Text style={styles.rowMeta}>
          {entry.distance_km.toFixed(1)} km · {entry.captures} caps · {entry.members} runner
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
  scopeBtn: { flexGrow: 1, paddingVertical: 8, borderRadius: 12, borderWidth: 1, borderColor: PACE.border, alignItems: "center" },
  scopeBtnActive: { backgroundColor: PACE.surface, borderColor: PACE.orange },
  scopeLabel: { color: PACE.textFaint, fontFamily: FONTS.monoBold, fontSize: 11, letterSpacing: 0.8 },
  scopeLabelActive: { color: PACE.orange },
  meBadge: { borderWidth: 1, borderRadius: 16, padding: 12, gap: 4, backgroundColor: PACE.surface },
  meKicker: { fontFamily: FONTS.monoBold, fontSize: 10, letterSpacing: 1.2 },
  meValue: { color: PACE.text, fontFamily: FONTS.displaySemiBold, fontSize: 15 },
  list: { gap: 8 },
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    backgroundColor: PACE.surface,
    borderWidth: 1,
    borderRadius: 14,
    padding: 12,
  },
  colorBar: { width: 4, height: 28, borderRadius: 2 },
  rowBody: { flex: 1, gap: 2 },
  rowName: { fontFamily: FONTS.displayBlackItalic, fontSize: 16, letterSpacing: -0.4 },
  rowMeta: { color: PACE.textDim, fontFamily: FONTS.mono, fontSize: 11 },
  rowRight: { alignItems: "flex-end" },
  rowMetric: { color: PACE.text, fontFamily: FONTS.displayBlackItalic, fontSize: 18 },
  rowMetricLabel: { color: PACE.textFaint, fontFamily: FONTS.monoBold, fontSize: 9, letterSpacing: 0.8 },
  error: { color: PACE.danger, fontFamily: FONTS.displaySemiBold, fontSize: 13 },
});
