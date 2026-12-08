import type { NativeStackScreenProps } from "@react-navigation/native-stack";
import { useCallback, useEffect, useState } from "react";
import { ActivityIndicator, Pressable, SafeAreaView, ScrollView, StyleSheet, Text, View } from "react-native";
import { ErrorState } from "../components/ErrorState";
import type { RootStackParamList } from "../navigation/AppNavigator";
import { getWeeklyRecap, type WeeklyRecap } from "../services/statsApi";
import { FONTS, PACE } from "../theme/paceline";

type Props = NativeStackScreenProps<RootStackParamList, "WeeklyRecap">;

export function WeeklyRecapScreen({ navigation, route }: Props) {
  const initialWeek: string = route?.params?.week ?? "last";
  const [week, setWeek] = useState<string>(initialWeek);
  const [recap, setRecap] = useState<WeeklyRecap | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setError(null);
    try {
      setRecap(await getWeeklyRecap(week));
    } catch (e) {
      setError((e as Error).message || "load_failed");
    }
  }, [week]);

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
          Wochen<Text style={styles.titleAccent}>Recap</Text>.
        </Text>

        {/* current / last toggle — only shown for the standard aliases */}
        <View style={styles.toggle}>
          <Pressable onPress={() => setWeek("last")} style={[styles.tabBtn, week === "last" && styles.tabBtnActive]}>
            <Text style={week === "last" ? styles.tabActive : styles.tab}>Letzte Woche</Text>
          </Pressable>
          <Pressable onPress={() => setWeek("current")} style={[styles.tabBtn, week === "current" && styles.tabBtnActive]}>
            <Text style={week === "current" ? styles.tabActive : styles.tab}>Diese Woche</Text>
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
                ? `#${recap.leaderboard_rank} im Wochen-Board`
                : recap.week_label}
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

            {recap.bundesland ? (
              <View style={styles.bundeslandCard}>
                <Text style={styles.bundeslandLabel}>BUNDESLAND-BATTLE</Text>
                <Text style={styles.bundeslandName}>{recap.bundesland.name}</Text>
                <Text style={styles.bundeslandSub}>
                  Platz {recap.bundesland.rank ?? "–"}
                  {recap.bundesland.champion_name ? ` · Champion: ${recap.bundesland.champion_name}` : ""}
                </Text>
              </View>
            ) : (
              <View style={styles.bundeslandCard}>
                <Text style={styles.bundeslandLabel}>BUNDESLAND-BATTLE</Text>
                <Text style={styles.hint}>
                  Wähle dein Heimat-Bundesland, um beim Bundesland-Battle mitzumachen.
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
  bundeslandCard: {
    backgroundColor: PACE.surface,
    borderColor: PACE.border,
    borderWidth: 1,
    borderRadius: 16,
    padding: 14,
    gap: 4,
  },
  bundeslandLabel: {
    color: PACE.textFaint,
    fontFamily: FONTS.monoBold,
    fontSize: 9,
    letterSpacing: 1,
  },
  bundeslandName: {
    color: PACE.text,
    fontFamily: FONTS.displayBlackItalic,
    fontSize: 22,
    letterSpacing: -0.5,
  },
  bundeslandSub: {
    color: PACE.textDim,
    fontFamily: FONTS.monoBold,
    fontSize: 11,
    letterSpacing: 0.4,
  },
  hint: { color: PACE.textFaint, fontFamily: FONTS.mono, fontSize: 11, lineHeight: 16, letterSpacing: 0.4 },
});
