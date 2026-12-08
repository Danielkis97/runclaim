import type { NativeStackScreenProps } from "@react-navigation/native-stack";
import { useCallback, useEffect, useMemo, useState } from "react";
import { Pressable, RefreshControl, SafeAreaView, ScrollView, StyleSheet, Text, View } from "react-native";
import { ErrorState } from "../components/ErrorState";
import { Card, Row } from "../components/paceline/Card";
import { Chip } from "../components/paceline/Chip";
import { Jersey } from "../components/paceline/Jersey";
import type { RootStackParamList } from "../navigation/AppNavigator";
import { listRoutes, type RouteListItem } from "../services/routesApi";
import { FONTS, PACE } from "../theme/paceline";
import { formatDistance } from "../utils/distance";
import { formatDuration } from "../utils/time";

type Props = NativeStackScreenProps<RootStackParamList, "Calendar">;

const MONTHS_DE = [
  "Januar", "Februar", "März", "April", "Mai", "Juni",
  "Juli", "August", "September", "Oktober", "November", "Dezember",
];
const WEEKDAYS_SHORT = ["Mo", "Di", "Mi", "Do", "Fr", "Sa", "So"];

export function CalendarScreen({ navigation }: Props) {
  const today = new Date();
  const [year, setYear] = useState(today.getFullYear());
  const [month, setMonth] = useState(today.getMonth()); // 0-indexed
  const [allRoutes, setAllRoutes] = useState<RouteListItem[]>([]);
  const [selectedDayKey, setSelectedDayKey] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setError(null);
    try {
      // Pull a generous chunk so the user can step back through months
      // without a re-fetch per nav. 200 covers ~10 months of daily runs.
      setAllRoutes(await listRoutes(200, 0));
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

  // Group by local YYYY-MM-DD key for fast lookup per grid cell.
  const byDay = useMemo(() => {
    const map: Record<string, RouteListItem[]> = {};
    for (const route of allRoutes) {
      if (!route.started_at) continue;
      const d = new Date(route.started_at);
      const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
      (map[key] ??= []).push(route);
    }
    return map;
  }, [allRoutes]);

  const grid = useMemo(() => buildMonthGrid(year, month), [year, month]);

  const selectedDay = selectedDayKey ? byDay[selectedDayKey] ?? [] : [];

  function stepMonth(delta: number) {
    let m = month + delta;
    let y = year;
    if (m < 0) { m = 11; y -= 1; }
    if (m > 11) { m = 0; y += 1; }
    setMonth(m);
    setYear(y);
    setSelectedDayKey(null);
  }

  // Month totals — runs and km within the displayed month.
  const monthTotals = useMemo(() => {
    let runs = 0;
    let distance_m = 0;
    for (const cell of grid) {
      if (!cell.inMonth) continue;
      const day = byDay[cell.key] ?? [];
      runs += day.length;
      for (const route of day) distance_m += route.distance_m ?? 0;
    }
    return { runs, distance_m };
  }, [grid, byDay]);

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
          <Chip kind="ghost">Calendar</Chip>
        </View>

        <Text style={styles.title}>Run <Text style={styles.titleAccent}>history</Text>.</Text>

        <View style={styles.monthHeader}>
          <Pressable onPress={() => stepMonth(-1)} style={styles.stepBtn}>
            <Text style={styles.stepGlyph}>‹</Text>
          </Pressable>
          <Text style={styles.monthLabel}>{MONTHS_DE[month]} {year}</Text>
          <Pressable onPress={() => stepMonth(1)} style={styles.stepBtn}>
            <Text style={styles.stepGlyph}>›</Text>
          </Pressable>
        </View>

        <View style={styles.weekdayRow}>
          {WEEKDAYS_SHORT.map((w) => (
            <Text key={w} style={styles.weekdayLabel}>{w}</Text>
          ))}
        </View>

        <View style={styles.grid}>
          {grid.map((cell) => {
            const runsToday = byDay[cell.key] ?? [];
            const runs = runsToday.length;
            const dayKm = runsToday.reduce((sum, r) => sum + (r.distance_m ?? 0), 0) / 1000;
            // 4-tier intensity. Thresholds picked to match the design:
            //   rest:    0 km  (no run)
            //   small:   < 4 km
            //   normal:  < 10 km
            //   big:    >= 10 km  → also shows a "LONG" label
            const intensity = runs === 0 ? null : dayKm < 4 ? "small" : dayKm < 10 ? "normal" : "big";
            const isSelected = cell.key === selectedDayKey;
            const isToday = cell.key === todayKey();
            return (
              <Pressable
                key={cell.key + (cell.inMonth ? "" : "-out")}
                onPress={() => cell.inMonth && setSelectedDayKey(isSelected ? null : cell.key)}
                disabled={!cell.inMonth}
                style={[
                  styles.cell,
                  cell.inMonth ? styles.cellInMonth : styles.cellOutMonth,
                  intensity === "small" && styles.cellSmall,
                  intensity === "normal" && styles.cellNormal,
                  intensity === "big" && styles.cellBig,
                  isSelected && styles.cellSelected,
                  isToday && styles.cellToday,
                ]}
              >
                <Text style={[styles.cellDay, !cell.inMonth && styles.cellDayOut]}>{cell.day}</Text>
                {intensity === "big" && cell.inMonth && (
                  <Text style={styles.longLabel}>LONG</Text>
                )}
              </Pressable>
            );
          })}
        </View>

        {/* Intensity legend */}
        <View style={styles.legend}>
          <Text style={styles.legendLabel}>LESS</Text>
          <View style={[styles.legendSwatch, styles.cellInMonth]} />
          <View style={[styles.legendSwatch, styles.cellSmall]} />
          <View style={[styles.legendSwatch, styles.cellNormal]} />
          <View style={[styles.legendSwatch, styles.cellBig]} />
          <Text style={styles.legendLabel}>MORE</Text>
        </View>

        <Card title={`${MONTHS_DE[month]} ${year}`}>
          <Row label="Runs" value={String(monthTotals.runs)} />
          <Row label="Distanz" value={formatDistance(monthTotals.distance_m)} />
        </Card>

        {selectedDayKey && (
          <Card title={selectedDayKey}>
            {selectedDay.length === 0 ? (
              <Text style={styles.muted}>Kein Run an diesem Tag.</Text>
            ) : (
              selectedDay.map((route) => (
                <Pressable
                  key={route.id}
                  onPress={() => navigation.navigate("RouteDetail", { activityId: route.id })}
                  style={styles.routeRow}
                >
                  <Jersey size={18} color={PACE.orange}>{formatDistance(route.distance_m)}</Jersey>
                  <View style={{ flex: 1, marginLeft: 12 }}>
                    <Text style={styles.routeName}>{(route.type ?? "run").replace("_", " ")}</Text>
                    <Text style={styles.routeMeta}>
                      {formatDuration(route.duration_seconds)} · {(route.avg_speed_kmh ?? 0).toFixed(1)} km/h
                    </Text>
                  </View>
                </Pressable>
              ))
            )}
          </Card>
        )}

        {error && <ErrorState message={error} onRetry={load} />}
      </ScrollView>
    </SafeAreaView>
  );
}

type GridCell = { key: string; day: number; inMonth: boolean };

function buildMonthGrid(year: number, month: number): GridCell[] {
  // First Monday on or before the 1st of the month → six-row grid covering
  // the whole month plus the leading / trailing days of the adjacent ones.
  const first = new Date(year, month, 1);
  const dayOfWeek = (first.getDay() + 6) % 7; // 0=Mon … 6=Sun
  const start = new Date(year, month, 1 - dayOfWeek);
  const out: GridCell[] = [];
  for (let i = 0; i < 42; i++) {
    const d = new Date(start);
    d.setDate(start.getDate() + i);
    const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
    out.push({ key, day: d.getDate(), inMonth: d.getMonth() === month });
  }
  return out;
}

function todayKey(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: PACE.bg },
  content: { padding: 18, gap: 14 },
  headerRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  back: { paddingHorizontal: 12, paddingVertical: 6, borderRadius: 12, backgroundColor: PACE.surface, borderColor: PACE.border, borderWidth: 1 },
  backText: { color: PACE.text, fontFamily: FONTS.monoBold, fontSize: 11, letterSpacing: 0.5, textTransform: "uppercase" },
  title: { color: PACE.text, fontFamily: FONTS.displayBlackItalic, fontSize: 40, lineHeight: 42, letterSpacing: -1.3, marginTop: 6 },
  titleAccent: { color: PACE.orange },
  monthHeader: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  monthLabel: { color: PACE.text, fontFamily: FONTS.displayBlackItalic, fontSize: 24, letterSpacing: -0.6 },
  stepBtn: { width: 36, height: 36, borderRadius: 18, backgroundColor: PACE.surface, borderColor: PACE.border, borderWidth: 1, alignItems: "center", justifyContent: "center" },
  stepGlyph: { color: PACE.text, fontFamily: FONTS.displayBlack, fontSize: 20 },
  weekdayRow: { flexDirection: "row" },
  weekdayLabel: {
    flex: 1, textAlign: "center",
    color: PACE.textFaint, fontFamily: FONTS.monoBold, fontSize: 10, letterSpacing: 0.6,
  },
  grid: { flexDirection: "row", flexWrap: "wrap" },
  cell: {
    width: `${100 / 7}%`,
    aspectRatio: 1,
    alignItems: "center",
    justifyContent: "center",
    borderColor: PACE.border,
    borderWidth: 0.5,
    backgroundColor: PACE.bg,
    gap: 2,
  },
  cellInMonth: { backgroundColor: PACE.surface },
  cellOutMonth: { backgroundColor: PACE.bg, opacity: 0.45 },
  // 4-tier intensity heatmap matching paceline-planning.jsx:111-118.
  cellSmall: { backgroundColor: "rgba(255,107,26,0.14)" },
  cellNormal: { backgroundColor: "rgba(255,107,26,0.32)" },
  cellBig: { backgroundColor: "rgba(255,107,26,0.55)" },
  cellSelected: { borderColor: PACE.orange, borderWidth: 2 },
  cellToday: { borderColor: PACE.teal },
  cellDay: { color: PACE.text, fontFamily: FONTS.displaySemiBold, fontSize: 14 },
  cellDayOut: { color: PACE.textFaint },
  longLabel: {
    color: "#0B0D12",
    fontFamily: FONTS.monoBold,
    fontSize: 7,
    letterSpacing: 0.5,
  },
  legend: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    marginTop: 6,
    alignSelf: "center",
  },
  legendLabel: {
    color: PACE.textFaint,
    fontFamily: FONTS.monoBold,
    fontSize: 9,
    letterSpacing: 0.8,
  },
  legendSwatch: {
    width: 14,
    height: 14,
    borderRadius: 3,
    borderColor: PACE.border,
    borderWidth: 0.5,
  },
  dot: { width: 6, height: 6, borderRadius: 3, backgroundColor: PACE.orange },
  dotMulti: { backgroundColor: PACE.yellow },
  routeRow: { flexDirection: "row", alignItems: "center", paddingVertical: 6 },
  routeName: { color: PACE.text, fontFamily: FONTS.displaySemiBold, fontSize: 14, textTransform: "capitalize" },
  routeMeta: { color: PACE.textDim, fontFamily: FONTS.mono, fontSize: 11, marginTop: 2 },
  muted: { color: PACE.textDim, fontFamily: FONTS.display, fontSize: 13 },
  error: { color: PACE.danger, fontFamily: FONTS.displaySemiBold, fontSize: 13 },
});
