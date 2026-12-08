import type { NativeStackScreenProps } from "@react-navigation/native-stack";
import { useCallback, useEffect, useRef, useState } from "react";
import { Pressable, SafeAreaView, ScrollView, Share, StyleSheet, Text, View } from "react-native";
import { ErrorState } from "../components/ErrorState";
import Svg, { Rect, Text as SvgText } from "react-native-svg";
import { Card, Row } from "../components/paceline/Card";
import { Chip } from "../components/paceline/Chip";
import { Confetti } from "../components/paceline/Confetti";
import { CounterText } from "../components/paceline/CounterText";
import { Jersey } from "../components/paceline/Jersey";
import { Sparkles } from "../components/paceline/Sparkles";
import { PrimaryButton } from "../components/PrimaryButton";
import { shareActivityCard } from "../services/activityShare";
import type { RootStackParamList } from "../navigation/AppNavigator";
import { getRecap, type Recap } from "../services/statsApi";
import { useUserStore } from "../store/userStore";
import { FONTS, PACE } from "../theme/paceline";
import { formatDistance } from "../utils/distance";
import { formatDuration } from "../utils/time";

type Props = NativeStackScreenProps<RootStackParamList, "Recap">;

const MONTHS_DE = ["Jan", "Feb", "Mär", "Apr", "Mai", "Jun", "Jul", "Aug", "Sep", "Okt", "Nov", "Dez"];
const WEEKDAY_LABEL: Record<string, string> = {
  mon: "Montag", tue: "Dienstag", wed: "Mittwoch", thu: "Donnerstag",
  fri: "Freitag", sat: "Samstag", sun: "Sonntag",
};

export function RecapScreen({ navigation, route }: Props) {
  const initialYear = route.params?.year ?? new Date().getFullYear();
  const [year, setYear] = useState<number>(initialYear);
  const [data, setData] = useState<Recap | null>(null);
  const [error, setError] = useState<string | null>(null);
  const username = useUserStore((s) => s.authUser?.username ?? "runner");
  const shareRef = useRef<View>(null);

  const load = useCallback(async (forYear: number) => {
    setError(null);
    try {
      setData(await getRecap(forYear));
    } catch (err) {
      setError((err as Error).message || "load_failed");
    }
  }, []);

  useEffect(() => { load(year); }, [year, load]);

  function bestMonthLabel(key: string | undefined): string {
    if (!key) return "—";
    const [, monthStr] = key.split("-");
    const idx = Math.max(0, Math.min(11, parseInt(monthStr ?? "0", 10) - 1));
    return MONTHS_DE[idx];
  }

  async function shareRecap() {
    await shareActivityCard(shareRef.current);
  }

  return (
    <SafeAreaView style={styles.safe}>
      <ScrollView contentContainerStyle={styles.content}>
        <View style={styles.headerRow}>
          <Pressable onPress={() => navigation.goBack()} style={styles.back}>
            <Text style={styles.backText}>← Back</Text>
          </Pressable>
          <Chip kind="ghost">Recap</Chip>
        </View>

        <Text style={styles.title}>
          {year} <Text style={styles.titleAccent}>in review</Text>.
        </Text>

        <View style={styles.yearRow}>
          <Pressable onPress={() => setYear(year - 1)} style={styles.yearBtn}>
            <Text style={styles.yearGlyph}>‹</Text>
          </Pressable>
          <Text style={styles.yearLabel}>{year}</Text>
          <Pressable onPress={() => setYear(year + 1)} style={styles.yearBtn}>
            <Text style={styles.yearGlyph}>›</Text>
          </Pressable>
        </View>

        {error && <ErrorState message={error} />}

        {data && (
          <>
            {/* Cinematic year hero */}
            <View style={styles.cinematic}>
              <View style={styles.cinematicGlow1} pointerEvents="none" />
              <View style={styles.cinematicGlow2} pointerEvents="none" />
              <View style={styles.sparkleHost} pointerEvents="none">
                <Sparkles count={18} color={PACE.yellow} width={300} height={260} />
              </View>
              <View style={styles.confettiHost} pointerEvents="none">
                <Confetti count={40} originX={50} originY={30} trigger={year} />
              </View>

              <Chip kind="orange" size="sm">Dein Jahr</Chip>
              <Text style={styles.yearGiant}>{year}</Text>

              <View style={styles.youRan}>
                <Text style={styles.youRanIntro}>You ran </Text>
                <CounterText
                  to={data.totals.distance_m / 1000}
                  duration={1600}
                  format={(n) => `${Math.round(n).toLocaleString()} km`}
                  style={styles.youRanKm}
                  deps={[year]}
                />
              </View>
              <View style={styles.youRanSubRow}>
                <CounterText
                  to={data.totals.activities}
                  duration={1400}
                  format={(n) => String(Math.round(n))}
                  style={styles.youRanSub}
                  deps={[year]}
                />
                <Text style={styles.youRanSub}> runs · </Text>
                <CounterText
                  to={data.totals.duration_seconds / 3600}
                  duration={1400}
                  format={(n) => String(Math.round(n))}
                  style={styles.youRanSub}
                  deps={[year]}
                />
                <Text style={styles.youRanSub}> hours · </Text>
                <CounterText
                  to={data.totals.captures}
                  duration={1600}
                  format={(n) => String(Math.round(n))}
                  style={styles.youRanSub}
                  deps={[year]}
                />
                <Text style={styles.youRanSub}> blocks</Text>
              </View>
            </View>

            {/* 2x2 highlight grid */}
            <View style={styles.highlightGrid}>
              <Highlight
                label="Bester Monat"
                value={data.best_month ? bestMonthLabel(data.best_month.key) : "—"}
                sub={data.best_month ? formatDistance(data.best_month.distance_m) : ""}
                color={PACE.yellow}
              />
              <Highlight
                label="Längster Run"
                value={data.longest_run ? formatDistance(data.longest_run.distance_m) : "—"}
                sub={data.longest_run?.started_at ? new Date(data.longest_run.started_at).toLocaleDateString() : ""}
                color={PACE.orange}
              />
              <Highlight
                label="Häufigster Tag"
                value={data.heaviest_weekday ? (WEEKDAY_LABEL[data.heaviest_weekday.key] ?? data.heaviest_weekday.key) : "—"}
                sub={data.heaviest_weekday ? `${data.heaviest_weekday.count}×` : ""}
                color={PACE.teal}
              />
              <Highlight
                label="Regions"
                value={String(data.totals.distinct_regions)}
                sub={`${data.totals.touch_captures} touch · ${data.totals.group_co_captures} group`}
                color={PACE.violet}
              />
            </View>

            {(data.prestige.season_award_count > 0 || data.prestige.region_title_count > 0) && (
              <View style={styles.prestigeCard}>
                <Text style={styles.prestigeTitle}>PRESTIGE {data.year}</Text>
                {data.prestige.season_champion_count > 0 && (
                  <Text style={styles.prestigeLine}>🥇 {data.prestige.season_champion_count}× Champion · {data.prestige.season_award_count} Saison-Auszeichnungen</Text>
                )}
                {data.prestige.season_champion_count === 0 && data.prestige.season_award_count > 0 && (
                  <Text style={styles.prestigeLine}>🏅 {data.prestige.season_award_count} Saison-Auszeichnungen</Text>
                )}
                {data.prestige.region_title_count > 0 && (
                  <Text style={styles.prestigeLine}>
                    🗺️ Bundesland-Champion ({data.prestige.region_title_count}):{" "}
                    {data.prestige.region_titles.map((r) => `${r.region_name} ${r.period_label}`).join(" · ")}
                  </Text>
                )}
              </View>
            )}

            <PrimaryButton variant="secondary" onPress={shareRecap}>
              Share recap →
            </PrimaryButton>

            <View ref={shareRef} pointerEvents="none" style={styles.offscreen} collapsable={false}>
              <RecapShareCard data={data} username={username} />
            </View>
          </>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

function TotalCell({ label, value, color }: { label: string; value: string; color: string }) {
  return (
    <View style={styles.totalCell}>
      <Jersey size={22} color={color}>{value}</Jersey>
      <Text style={styles.totalLabel}>{label}</Text>
    </View>
  );
}

function Highlight({ label, value, sub, color }: { label: string; value: string; sub: string; color: string }) {
  return (
    <View style={styles.highlightCell}>
      <Text style={styles.highlightLabel}>{label.toUpperCase()}</Text>
      <Text style={[styles.highlightValue, { color }]}>{value}</Text>
      {sub && <Text style={styles.highlightSub}>{sub}</Text>}
    </View>
  );
}

function RecapShareCard({ data, username }: { data: Recap; username: string }) {
  const width = 360;
  const months = MONTHS_DE.map((label, i) => {
    const key = `${data.year}-${String(i + 1).padStart(2, "0")}`;
    const distance = data.best_month?.key === key ? data.best_month.distance_m : 0;
    return { label, distance };
  });
  // Bar chart of the best month — we only have one month's km from the
  // backend payload right now, but the visual is intentionally minimal:
  // headline number, totals trio, footer.
  return (
    <View style={styles.card} collapsable={false}>
      <View style={styles.cardHeader}>
        <Text style={styles.cardBrand}>RUNCLAIM · {data.year}</Text>
        <Text style={styles.cardKicker}>RECAP</Text>
      </View>

      <Text style={styles.cardHero}>{formatDistance(data.totals.distance_m)}</Text>
      <Text style={styles.cardHeroLabel}>Lifetime distance ({data.year})</Text>

      <View style={styles.cardStatsRow}>
        <View style={styles.cardStat}>
          <Text style={styles.cardStatValue}>{data.totals.activities}</Text>
          <Text style={styles.cardStatLabel}>RUNS</Text>
        </View>
        <View style={styles.cardStat}>
          <Text style={styles.cardStatValue}>{data.totals.captures}</Text>
          <Text style={styles.cardStatLabel}>CAPTURES</Text>
        </View>
        <View style={styles.cardStat}>
          <Text style={styles.cardStatValue}>{data.totals.distinct_regions}</Text>
          <Text style={styles.cardStatLabel}>REGIONS</Text>
        </View>
      </View>

      {data.best_month && (
        <View style={styles.cardBestMonth}>
          <Text style={styles.cardBestMonthLabel}>BESTER MONAT</Text>
          <Text style={styles.cardBestMonthValue}>
            {(() => {
              const monthIdx = parseInt(data.best_month.key.split("-")[1] ?? "0", 10) - 1;
              return `${MONTHS_DE[Math.max(0, monthIdx)] ?? "—"} · ${formatDistance(data.best_month.distance_m)}`;
            })()}
          </Text>
        </View>
      )}

      <View style={styles.cardFooter}>
        <Text style={styles.cardUsername}>@{username}</Text>
        <Text style={styles.cardTag}>runclaim.app</Text>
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
  yearRow: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 18 },
  yearBtn: {
    width: 36, height: 36, borderRadius: 18,
    backgroundColor: PACE.surface, borderColor: PACE.border, borderWidth: 1,
    alignItems: "center", justifyContent: "center",
  },
  yearGlyph: { color: PACE.text, fontFamily: FONTS.displayBlack, fontSize: 20 },
  yearLabel: { color: PACE.orange, fontFamily: FONTS.displayBlackItalic, fontSize: 28, letterSpacing: -0.8 },
  totalsGrid: { flexDirection: "row", gap: 8 },
  totalCell: { flex: 1, backgroundColor: PACE.surface, borderColor: PACE.border, borderWidth: 1, borderRadius: 16, padding: 12 },
  totalLabel: { color: PACE.textFaint, fontFamily: FONTS.monoBold, fontSize: 10, letterSpacing: 1, textTransform: "uppercase", marginTop: 4 },

  cinematic: {
    position: "relative",
    paddingVertical: 14,
    paddingHorizontal: 4,
    overflow: "hidden",
    gap: 8,
  },
  cinematicGlow1: {
    position: "absolute",
    right: -100, top: -100,
    width: 280, height: 280, borderRadius: 140,
    backgroundColor: "rgba(255,107,26,0.18)",
  },
  cinematicGlow2: {
    position: "absolute",
    left: -80, bottom: -60,
    width: 220, height: 220, borderRadius: 110,
    backgroundColor: "rgba(255,217,61,0.10)",
  },
  sparkleHost: {
    position: "absolute",
    top: 0, left: 0, right: 0, height: 280,
  },
  confettiHost: {
    position: "absolute",
    top: 0, left: 0, right: 0, height: 280,
  },
  yearGiant: {
    color: PACE.orange,
    fontFamily: FONTS.displayBlackItalic,
    fontSize: 110,
    lineHeight: 104,
    letterSpacing: -6,
    marginTop: -8,
    textShadowColor: "rgba(255,107,26,0.55)",
    textShadowRadius: 18,
    textShadowOffset: { width: 0, height: 0 },
  },
  youRan: { flexDirection: "row", alignItems: "baseline", flexWrap: "wrap", marginTop: 6 },
  youRanIntro: {
    color: PACE.text,
    fontFamily: FONTS.displayBlackItalic,
    fontSize: 26,
    letterSpacing: -0.5,
  },
  youRanKm: {
    color: PACE.orange,
    fontFamily: FONTS.displayBlackItalic,
    fontSize: 26,
    letterSpacing: -0.5,
  },
  youRanSubRow: { flexDirection: "row", alignItems: "baseline", flexWrap: "wrap", marginTop: 4 },
  youRanSub: {
    color: PACE.textDim,
    fontFamily: FONTS.monoBold,
    fontSize: 11,
    letterSpacing: 0.6,
  },

  highlightGrid: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  highlightCell: {
    flexBasis: "47%",
    flexGrow: 1,
    backgroundColor: PACE.surface,
    borderColor: PACE.border, borderWidth: 1,
    borderRadius: 16,
    paddingVertical: 14, paddingHorizontal: 14,
    gap: 4,
  },
  highlightLabel: {
    color: PACE.textFaint,
    fontFamily: FONTS.monoBold,
    fontSize: 9,
    letterSpacing: 1,
  },
  highlightValue: {
    fontFamily: FONTS.displayBlackItalic,
    fontSize: 24,
    letterSpacing: -0.6,
    lineHeight: 26,
  },
  highlightSub: {
    color: PACE.textDim,
    fontFamily: FONTS.monoBold,
    fontSize: 10,
    letterSpacing: 0.6,
    marginTop: 2,
  },
  prestigeCard: { backgroundColor: PACE.surface, borderColor: PACE.border, borderWidth: 1, borderRadius: 16, padding: 14, gap: 6 },
  prestigeTitle: { color: PACE.textFaint, fontFamily: FONTS.monoBold, fontSize: 10, letterSpacing: 1.2 },
  prestigeLine: { color: PACE.text, fontFamily: FONTS.displaySemiBold, fontSize: 14, letterSpacing: -0.2 },
  error: { color: PACE.danger, fontFamily: FONTS.displaySemiBold, fontSize: 13 },
  offscreen: { position: "absolute", left: -9999, top: 0, opacity: 0 },
  // Share card styles
  card: { width: 360, backgroundColor: PACE.bg, padding: 22, borderRadius: 18, gap: 14 },
  cardHeader: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  cardBrand: { color: PACE.orange, fontFamily: FONTS.displayBlackItalic, fontSize: 18, letterSpacing: 1.0 },
  cardKicker: { color: PACE.textDim, fontFamily: FONTS.monoBold, fontSize: 11, letterSpacing: 1 },
  cardHero: { color: PACE.text, fontFamily: FONTS.displayBlackItalic, fontSize: 56, lineHeight: 60, letterSpacing: -2 },
  cardHeroLabel: { color: PACE.textFaint, fontFamily: FONTS.monoBold, fontSize: 10, letterSpacing: 1.2 },
  cardStatsRow: { flexDirection: "row", gap: 12 },
  cardStat: { flex: 1, backgroundColor: PACE.surface, borderRadius: 14, padding: 10 },
  cardStatValue: { color: PACE.text, fontFamily: FONTS.displayBlackItalic, fontSize: 26, letterSpacing: -0.8 },
  cardStatLabel: { color: PACE.textFaint, fontFamily: FONTS.monoBold, fontSize: 10, letterSpacing: 1, marginTop: 2 },
  cardBestMonth: { backgroundColor: "rgba(255,107,26,0.10)", borderColor: PACE.orange, borderWidth: 1, borderRadius: 14, padding: 12 },
  cardBestMonthLabel: { color: PACE.orange, fontFamily: FONTS.monoBold, fontSize: 10, letterSpacing: 1.2 },
  cardBestMonthValue: { color: PACE.text, fontFamily: FONTS.displaySemiBold, fontSize: 16, marginTop: 4 },
  cardFooter: { flexDirection: "row", justifyContent: "space-between", marginTop: 4 },
  cardUsername: { color: PACE.text, fontFamily: FONTS.displayBold, fontSize: 14 },
  cardTag: { color: PACE.orange, fontFamily: FONTS.monoBold, fontSize: 12 },
});
