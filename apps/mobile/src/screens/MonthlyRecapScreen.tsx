import type { NativeStackScreenProps } from "@react-navigation/native-stack";
import { useCallback, useEffect, useState } from "react";
import { ActivityIndicator, Pressable, SafeAreaView, ScrollView, StyleSheet, Text, View } from "react-native";
import { ErrorState } from "../components/ErrorState";
import type { RootStackParamList } from "../navigation/AppNavigator";
import { getMonthlyRecap, type MonthlyRecap } from "../services/statsApi";
import { FONTS, PACE } from "../theme/paceline";

type Props = NativeStackScreenProps<RootStackParamList, "MonthlyRecap">;

const TIER_GLYPH = { champion: "🥇", podium: "🏅", top10: "⭐" } as const;
const BOARD_LABEL = { overall: "Gesamt", running: "Laufen", walking: "Gehen" } as const;

export function formatSignedDelta(n: number): string {
  if (n > 0) return `↑${n}`;
  if (n < 0) return `↓${Math.abs(n)}`;
  return "±0";
}

export function MonthlyRecapScreen({ navigation, route }: Props) {
  const initialMonth: string = route?.params?.month ?? "last";
  const [month, setMonth] = useState<string>(initialMonth);
  const [recap, setRecap] = useState<MonthlyRecap | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setError(null);
    try {
      setRecap(await getMonthlyRecap(month));
    } catch (e) {
      setError((e as Error).message || "load_failed");
    }
  }, [month]);

  useEffect(() => { load(); }, [load]);

  const km = recap ? (recap.distance_m / 1000).toFixed(1).replace(".", ",") : "0,0";

  return (
    <SafeAreaView style={styles.safe}>
      <ScrollView contentContainerStyle={styles.content}>
        <View style={styles.headerRow}>
          <Pressable onPress={() => navigation.goBack()} style={styles.back}>
            <Text style={styles.backText}>← Back</Text>
          </Pressable>
        </View>

        <Text style={styles.title}>
          Monats<Text style={styles.titleAccent}>Recap</Text>.
        </Text>

        {/* current / last toggle */}
        <View style={styles.toggle}>
          <Pressable onPress={() => setMonth("last")} style={[styles.tabBtn, month === "last" && styles.tabBtnActive]}>
            <Text style={month === "last" ? styles.tabActive : styles.tab}>Letzter Monat</Text>
          </Pressable>
          <Pressable onPress={() => setMonth("current")} style={[styles.tabBtn, month === "current" && styles.tabBtnActive]}>
            <Text style={month === "current" ? styles.tabActive : styles.tab}>Dieser Monat</Text>
          </Pressable>
        </View>

        {error && <ErrorState message={error} />}

        {!recap && !error && <ActivityIndicator style={{ marginTop: 40 }} color={PACE.orange} />}

        {recap && (
          <>
            {!recap.is_final && (
              <View style={styles.liveBadge}>
                <Text style={styles.liveText}>Läuft noch</Text>
              </View>
            )}

            <Text style={styles.hero}>
              {recap.leaderboard_rank != null
                ? recap.is_final
                  ? `#${recap.leaderboard_rank} im Monats-Board`
                  : `Aktuell #${recap.leaderboard_rank} – bisher`
                : recap.month_label}
            </Text>

            <View style={styles.statsRow}>
              <View style={styles.statCell}>
                <Text style={styles.statValue}>{recap.captures}</Text>
                <Text style={styles.statLabel}>ZELLEN</Text>
              </View>
              <View style={styles.statCell}>
                <Text style={styles.statValue}>{km}</Text>
                <Text style={styles.statLabel}>KM</Text>
              </View>
              <View style={styles.statCell}>
                <Text style={styles.statValue}>{recap.run_count}</Text>
                <Text style={styles.statLabel}>LÄUFE</Text>
              </View>
              <View style={styles.statCell}>
                <Text style={styles.statValue}>{recap.streak_days}</Text>
                <Text style={styles.statLabel}>SERIE</Text>
              </View>
            </View>

            {recap.prestige.length > 0 && (
              <View style={styles.prestigeCard}>
                <Text style={styles.sectionLabel}>PRESTIGE</Text>
                {recap.prestige.map((p, i) => (
                  <Text key={i} style={styles.prestigeRow}>
                    {TIER_GLYPH[p.tier]} {BOARD_LABEL[p.leaderboard_type]} #{p.rank}
                  </Text>
                ))}
              </View>
            )}

            {recap.bundesland ? (
              <View style={styles.bundeslandCard}>
                <Text style={styles.sectionLabel}>BUNDESLAND-BATTLE</Text>
                <Text style={styles.bundeslandName}>{recap.bundesland.name}</Text>
                <Text style={styles.bundeslandSub}>
                  Platz {recap.bundesland.rank ?? "–"}
                  {recap.bundesland.champion_name ? ` · Champion: ${recap.bundesland.champion_name}` : ""}
                </Text>
              </View>
            ) : (
              <View style={styles.bundeslandCard}>
                <Text style={styles.sectionLabel}>BUNDESLAND-BATTLE</Text>
                <Text style={styles.hint}>
                  Wähle dein Heimat-Bundesland, um beim Bundesland-Battle mitzumachen.
                </Text>
              </View>
            )}

            {recap.deltas && (
              <View style={styles.deltaCard}>
                <Text style={styles.sectionLabel}>VS. VORMONAT</Text>
                {recap.deltas.rank_delta != null && (
                  <Text style={styles.deltaRow}>
                    Rang: {formatSignedDelta(recap.deltas.rank_delta)}
                  </Text>
                )}
                <Text style={styles.deltaRow}>
                  Distanz: {formatSignedDelta(Math.round(recap.deltas.distance_delta_m))} m
                  {recap.deltas.distance_delta_pct != null
                    ? ` (${formatSignedDelta(recap.deltas.distance_delta_pct)}%)`
                    : ""}
                </Text>
                <Text style={styles.deltaRow}>
                  Zellen: {formatSignedDelta(recap.deltas.captures_delta)}
                </Text>
              </View>
            )}
          </>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: PACE.bg },
  content: { padding: 18, gap: 14 },
  headerRow: { flexDirection: "row", alignItems: "center" },
  back: {
    paddingHorizontal: 12, paddingVertical: 6, borderRadius: 12,
    backgroundColor: PACE.surface, borderColor: PACE.border, borderWidth: 1,
  },
  backText: { color: PACE.text, fontFamily: FONTS.monoBold, fontSize: 11, letterSpacing: 0.5, textTransform: "uppercase" },
  title: {
    color: PACE.text,
    fontFamily: FONTS.displayBlackItalic,
    fontSize: 40,
    lineHeight: 42,
    letterSpacing: -1.3,
    marginTop: 6,
  },
  titleAccent: { color: PACE.orange },
  toggle: { flexDirection: "row", gap: 8 },
  tabBtn: {
    flex: 1,
    paddingVertical: 8,
    alignItems: "center",
    borderRadius: 10,
    backgroundColor: PACE.surface,
    borderColor: PACE.border,
    borderWidth: 1,
  },
  tabBtnActive: { borderColor: PACE.orange },
  tab: { color: PACE.textFaint, fontFamily: FONTS.monoBold, fontSize: 11, letterSpacing: 0.5 },
  tabActive: { color: PACE.orange, fontFamily: FONTS.monoBold, fontSize: 11, letterSpacing: 0.5 },
  liveBadge: {
    alignSelf: "flex-start",
    backgroundColor: "rgba(255,107,26,0.15)",
    borderColor: PACE.orange,
    borderWidth: 1,
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  liveText: { color: PACE.orange, fontFamily: FONTS.monoBold, fontSize: 11, letterSpacing: 0.5 },
  hero: {
    color: PACE.text,
    fontFamily: FONTS.displayBlackItalic,
    fontSize: 32,
    lineHeight: 34,
    letterSpacing: -1,
    marginTop: 4,
  },
  statsRow: { flexDirection: "row", gap: 8 },
  statCell: {
    flex: 1,
    backgroundColor: PACE.surface,
    borderColor: PACE.border,
    borderWidth: 1,
    borderRadius: 16,
    paddingVertical: 14,
    paddingHorizontal: 10,
    alignItems: "center",
    gap: 4,
  },
  statValue: {
    color: PACE.orange,
    fontFamily: FONTS.displayBlackItalic,
    fontSize: 24,
    letterSpacing: -0.6,
    lineHeight: 26,
  },
  statLabel: {
    color: PACE.textFaint,
    fontFamily: FONTS.monoBold,
    fontSize: 9,
    letterSpacing: 1,
  },
  sectionLabel: {
    color: PACE.textFaint,
    fontFamily: FONTS.monoBold,
    fontSize: 9,
    letterSpacing: 1,
  },
  prestigeCard: {
    backgroundColor: PACE.surface,
    borderColor: PACE.border,
    borderWidth: 1,
    borderRadius: 16,
    padding: 14,
    gap: 6,
  },
  prestigeRow: {
    color: PACE.text,
    fontFamily: FONTS.monoBold,
    fontSize: 13,
    letterSpacing: 0.3,
  },
  bundeslandCard: {
    backgroundColor: PACE.surface,
    borderColor: PACE.border,
    borderWidth: 1,
    borderRadius: 16,
    padding: 14,
    gap: 4,
  },
  bundeslandName: {
    color: PACE.text,
    fontFamily: FONTS.displayBlackItalic,
    fontSize: 22,
    letterSpacing: -0.5,
  },
  bundeslandSub: {
    color: PACE.textFaint,
    fontFamily: FONTS.monoBold,
    fontSize: 11,
    letterSpacing: 0.4,
  },
  hint: { color: PACE.textFaint, fontFamily: FONTS.mono, fontSize: 11, lineHeight: 16, letterSpacing: 0.4 },
  deltaCard: {
    backgroundColor: PACE.surface,
    borderColor: PACE.border,
    borderWidth: 1,
    borderRadius: 16,
    padding: 14,
    gap: 6,
  },
  deltaRow: {
    color: PACE.text,
    fontFamily: FONTS.monoBold,
    fontSize: 12,
    letterSpacing: 0.3,
  },
});
