import type { NativeStackScreenProps } from "@react-navigation/native-stack";
import { useCallback, useEffect, useState } from "react";
import { Pressable, RefreshControl, SafeAreaView, ScrollView, StyleSheet, Text, View } from "react-native";
import { ErrorState } from "../components/ErrorState";
import Svg, { Rect, Text as SvgText } from "react-native-svg";
import { Card, Row } from "../components/paceline/Card";
import { Chip } from "../components/paceline/Chip";
import { Jersey } from "../components/paceline/Jersey";
import type { RootStackParamList } from "../navigation/AppNavigator";
import { getPersonalStats, type PersonalStats } from "../services/statsApi";
import { FONTS, PACE } from "../theme/paceline";
import { formatDistance } from "../utils/distance";
import { formatPace } from "../utils/pace";
import { formatDuration } from "../utils/time";

type Props = NativeStackScreenProps<RootStackParamList, "Stats">;

const WEEKDAY_LABELS: Record<string, string> = {
  mon: "Mo", tue: "Di", wed: "Mi", thu: "Do", fri: "Fr", sat: "Sa", sun: "So",
};
const WEEKDAY_ORDER = ["mon", "tue", "wed", "thu", "fri", "sat", "sun"];

export function StatsScreen({ navigation }: Props) {
  const [data, setData] = useState<PersonalStats | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async () => {
    setError(null);
    try {
      setData(await getPersonalStats());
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
          <Chip kind="ghost">Stats</Chip>
        </View>

        <Text style={styles.title}>Your <Text style={styles.titleAccent}>numbers</Text>.</Text>

        {error && <ErrorState message={error} onRetry={load} />}

        {data && (
          <>
            <View style={styles.totalsGrid}>
              <TotalCell label="Runs" value={String(data.totals.activities)} color={PACE.orange} />
              <TotalCell label="Distanz" value={formatDistance(data.totals.distance_m)} color={PACE.teal} />
              <TotalCell label="Zeit" value={formatDuration(data.totals.duration_seconds)} color={PACE.violet} />
            </View>

            <Card title="Persönliche Bestleistungen">
              <Row label="Längster Run" value={data.records.longest_run_m > 0 ? formatDistance(data.records.longest_run_m) : "—"} />
              <Row label="Schnellste Pace" value={data.records.fastest_pace_sec_km ? formatPace(data.records.fastest_pace_sec_km) : "—"} />
              <Row label="Captures / Woche (Best)" value={String(data.records.most_captures_in_week)} />
              <Row label="Co-Captures · Group" value={String(data.records.group_co_captures ?? 0)} />
            </Card>

            <Pressable onPress={() => navigation.navigate("Achievements")} style={styles.achCta}>
              <Text style={styles.achCtaKicker}>BADGES</Text>
              <Text style={styles.achCtaTitle}>Achievements →</Text>
              <Text style={styles.achCtaSubtitle}>Persönliche Meilensteine, Streaks, Capture-Master</Text>
            </Pressable>

            <Pressable onPress={() => navigation.navigate("Recap")} style={styles.achCta}>
              <Text style={styles.achCtaKicker}>RECAP</Text>
              <Text style={styles.achCtaTitle}>Year in Review →</Text>
              <Text style={styles.achCtaSubtitle}>Längster Run, bester Monat, häufigster Tag, teilbar als Bild</Text>
            </Pressable>

            <Pressable onPress={() => navigation.navigate("WeeklyRecap")} style={styles.achCta}>
              <Text style={styles.achCtaKicker}>WOCHE</Text>
              <Text style={styles.achCtaTitle}>Wochen-Recap →</Text>
              <Text style={styles.achCtaSubtitle}>Rang, Zellen, Distanz, Bundesland-Battle der letzten Woche</Text>
            </Pressable>

            <Pressable onPress={() => navigation.navigate("MonthlyRecap")} style={styles.achCta}>
              <Text style={styles.achCtaKicker}>MONAT</Text>
              <Text style={styles.achCtaTitle}>Monats-Recap →</Text>
              <Text style={styles.achCtaSubtitle}>Rang, Prestige-Awards und Trend vs. Vormonat</Text>
            </Pressable>

            <Pressable onPress={() => navigation.navigate("Calendar")} style={styles.achCta}>
              <Text style={styles.achCtaKicker}>CALENDAR</Text>
              <Text style={styles.achCtaTitle}>Run history →</Text>
              <Text style={styles.achCtaSubtitle}>Monatsraster aller Aktivitäten, tap auf Tag öffnet Details</Text>
            </Pressable>

            <Card title="Distanz · 12 Wochen">
              <WeeklyBarChart weeks={data.weekly_distance} />
            </Card>

            <Card title="Wochentage">
              <WeekdayHeatmap weekdays={data.active_weekdays} />
              <Text style={styles.hint}>Wie oft du an welchem Wochentag aktiv warst (alle Zeit).</Text>
            </Card>
          </>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

function TotalCell({ label, value, color }: { label: string; value: string; color: string }) {
  return (
    <View style={styles.totalCell}>
      <Jersey size={20} color={color}>{value}</Jersey>
      <Text style={styles.totalLabel}>{label}</Text>
    </View>
  );
}

function WeeklyBarChart({ weeks }: { weeks: Array<{ week_start: string; distance_m: number }> }) {
  const width = 320;
  const height = 140;
  const padding = 16;
  const innerW = width - padding * 2;
  const innerH = height - padding * 2;
  const max = Math.max(1, ...weeks.map((w) => w.distance_m));
  const barW = innerW / weeks.length * 0.7;
  const step = innerW / weeks.length;
  return (
    <View style={{ alignItems: "center" }}>
      <Svg width={width} height={height}>
        {weeks.map((w, i) => {
          const h = (w.distance_m / max) * innerH;
          const x = padding + i * step + (step - barW) / 2;
          const y = padding + (innerH - h);
          const isLast = i === weeks.length - 1;
          return (
            <Rect
              key={w.week_start}
              x={x}
              y={y}
              width={barW}
              height={Math.max(h, 1)}
              rx={2}
              fill={isLast ? PACE.orange : PACE.teal}
              opacity={w.distance_m === 0 ? 0.25 : 1}
            />
          );
        })}
        <SvgText
          x={padding}
          y={height - 4}
          fontSize={9}
          fontFamily={FONTS.monoBold}
          fill={PACE.textFaint}
        >
          {`max ${(max / 1000).toFixed(1)} km`}
        </SvgText>
      </Svg>
    </View>
  );
}

function WeekdayHeatmap({ weekdays }: { weekdays: Record<string, number> }) {
  const max = Math.max(1, ...Object.values(weekdays));
  return (
    <View style={styles.weekdayRow}>
      {WEEKDAY_ORDER.map((key) => {
        const count = weekdays[key] ?? 0;
        const intensity = count / max;
        return (
          <View key={key} style={styles.weekdayCell}>
            <View
              style={[
                styles.weekdayBlock,
                {
                  backgroundColor: count === 0 ? PACE.surface2 : `rgba(255,107,26,${0.25 + intensity * 0.7})`,
                },
              ]}
            >
              <Text style={styles.weekdayCount}>{count}</Text>
            </View>
            <Text style={styles.weekdayLabel}>{WEEKDAY_LABELS[key]}</Text>
          </View>
        );
      })}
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
  totalsGrid: { flexDirection: "row", gap: 8 },
  totalCell: {
    flex: 1,
    backgroundColor: PACE.surface,
    borderColor: PACE.border,
    borderWidth: 1,
    borderRadius: 16,
    padding: 12,
  },
  totalLabel: { color: PACE.textFaint, fontFamily: FONTS.monoBold, fontSize: 10, letterSpacing: 1, textTransform: "uppercase", marginTop: 4 },
  weekdayRow: { flexDirection: "row", gap: 6 },
  weekdayCell: { flex: 1, alignItems: "center", gap: 4 },
  weekdayBlock: {
    width: "100%",
    aspectRatio: 1,
    borderRadius: 12,
    borderColor: PACE.border,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  weekdayCount: { color: PACE.text, fontFamily: FONTS.displayBlackItalic, fontSize: 14 },
  weekdayLabel: { color: PACE.textDim, fontFamily: FONTS.monoBold, fontSize: 10, letterSpacing: 0.6 },
  hint: { color: PACE.textDim, fontFamily: FONTS.display, fontSize: 12, marginTop: 8 },
  error: { color: PACE.danger, fontFamily: FONTS.displaySemiBold, fontSize: 13 },
  achCta: {
    backgroundColor: "rgba(255,107,26,0.10)",
    borderColor: PACE.orange,
    borderWidth: 1,
    borderRadius: 16,
    padding: 14,
    gap: 4,
  },
  achCtaKicker: { color: PACE.orange, fontFamily: FONTS.monoBold, fontSize: 10, letterSpacing: 1.2 },
  achCtaTitle: { color: PACE.text, fontFamily: FONTS.displayBlackItalic, fontSize: 22, letterSpacing: -0.6 },
  achCtaSubtitle: { color: PACE.textDim, fontFamily: FONTS.display, fontSize: 13, lineHeight: 18 },
});
