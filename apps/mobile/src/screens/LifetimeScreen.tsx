import type { NativeStackScreenProps } from "@react-navigation/native-stack";
import { useCallback, useEffect, useMemo, useState } from "react";
import { Pressable, RefreshControl, SafeAreaView, ScrollView, StyleSheet, Text, View } from "react-native";
import { ErrorState } from "../components/ErrorState";
import { Chip } from "../components/paceline/Chip";
import type { RootStackParamList } from "../navigation/AppNavigator";
import { getLifetimeDetail, type LifetimeDetail, type LifetimeYear } from "../services/fitnessApi";
import { FONTS, PACE } from "../theme/paceline";

type Props = NativeStackScreenProps<RootStackParamList, "Lifetime">;

export function LifetimeScreen({ navigation }: Props) {
  const [data, setData] = useState<LifetimeDetail | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async () => {
    setError(null);
    try {
      setData(await getLifetimeDetail());
    } catch (err) {
      setError((err as Error).message);
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    await load();
    setRefreshing(false);
  }, [load]);

  const maxDistance = useMemo(() => {
    if (!data || data.years.length === 0) return 0;
    return Math.max(...data.years.map((y) => y.distance_m));
  }, [data]);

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
          <Chip kind="ghost">Lifetime</Chip>
        </View>

        <Text style={styles.title}>All <Text style={styles.titleAccent}>time</Text>.</Text>

        {error && <ErrorState message={error} onRetry={load} />}

        {data && (
          <>
            <View style={styles.totalsGrid}>
              <BigStat label="km gesamt" value={(data.total_distance_m / 1000).toFixed(1)} accent />
              <BigStat label="Aktivitäten" value={String(data.total_activities)} />
              <BigStat label="Stunden" value={formatHours(data.total_duration_seconds)} />
              <BigStat label="Captures" value={String(data.total_captures)} />
            </View>

            {data.first_run_at && (
              <Text style={styles.sinceLabel}>
                Seit {new Date(data.first_run_at).toLocaleDateString()}
              </Text>
            )}

            <View style={styles.section}>
              <Text style={styles.sectionLabel}>BESTLEISTUNGEN</Text>
              <BestRow label="Längster Lauf" value={`${(data.best.longest_distance_m / 1000).toFixed(2)} km`} />
              <BestRow label="Längste Dauer" value={formatHmm(data.best.longest_duration_seconds)} />
              <BestRow label="Schnellster Pace" value={data.best.fastest_pace_sec_km ? formatPace(data.best.fastest_pace_sec_km) : "—"} />
              {data.best.most_active_year && (
                <BestRow label="Aktivstes Jahr" value={`${data.best.most_active_year} · ${data.best.most_active_year_count}`} />
              )}
            </View>

            {data.years.length > 0 && (
              <View style={styles.section}>
                <Text style={styles.sectionLabel}>JAHRES-VERGLEICH</Text>
                {data.years.slice().reverse().map((year) => (
                  <YearRow
                    key={year.year}
                    year={year}
                    maxDistance={maxDistance}
                    isPeak={year.distance_m === maxDistance && maxDistance > 0}
                  />
                ))}
              </View>
            )}
          </>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

function BigStat({ label, value, accent }: { label: string; value: string; accent?: boolean }) {
  return (
    <View style={styles.bigStat}>
      <Text style={[styles.bigStatValue, accent && styles.bigStatAccent]}>{value}</Text>
      <Text style={styles.bigStatLabel}>{label}</Text>
    </View>
  );
}

function BestRow({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.bestRow}>
      <Text style={styles.bestRowLabel}>{label}</Text>
      <Text style={styles.bestRowValue}>{value}</Text>
    </View>
  );
}

function YearRow({ year, maxDistance, isPeak }: { year: LifetimeYear; maxDistance: number; isPeak: boolean }) {
  const ratio = maxDistance > 0 ? year.distance_m / maxDistance : 0;
  return (
    <View style={styles.yearRow}>
      <Text style={styles.yearLabel}>{year.year}</Text>
      <View style={styles.yearBarTrack}>
        <View style={[styles.yearBarFill, { width: `${Math.round(ratio * 100)}%`, backgroundColor: isPeak ? PACE.yellow : PACE.orange }]} />
        {isPeak && (
          <View style={styles.peakBadge}>
            <Text style={styles.peakLabel}>PEAK</Text>
          </View>
        )}
      </View>
      <View style={styles.yearMeta}>
        <Text style={styles.yearKm}>{(year.distance_m / 1000).toFixed(0)} km</Text>
        <Text style={styles.yearCount}>{year.activities}× · {year.captures}c</Text>
      </View>
    </View>
  );
}

function formatHours(seconds: number): string {
  return (seconds / 3600).toFixed(0);
}

function formatHmm(seconds: number): string {
  const h = Math.floor(seconds / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  return `${h}:${m.toString().padStart(2, "0")}`;
}

function formatPace(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = (sec % 60).toString().padStart(2, "0");
  return `${m}:${s}/km`;
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: PACE.bg },
  content: { padding: 18, gap: 12 },
  headerRow: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  back: { paddingHorizontal: 12, paddingVertical: 6, borderRadius: 12, backgroundColor: PACE.surface, borderColor: PACE.border, borderWidth: 1 },
  backText: { color: PACE.text, fontFamily: FONTS.monoBold, fontSize: 11, letterSpacing: 0.5 },
  title: { color: PACE.text, fontFamily: FONTS.displayBlackItalic, fontSize: 44, lineHeight: 46, letterSpacing: -1.5, marginTop: 4 },
  titleAccent: { color: PACE.orange },
  error: { color: PACE.danger, fontFamily: FONTS.displaySemiBold, fontSize: 13 },
  totalsGrid: { flexDirection: "row", flexWrap: "wrap", gap: 10, marginTop: 4 },
  bigStat: { flexBasis: "47%", flexGrow: 1, backgroundColor: PACE.surface, borderColor: PACE.border, borderWidth: 1, borderRadius: 16, padding: 14 },
  bigStatValue: { color: PACE.text, fontFamily: FONTS.displayBlackItalic, fontSize: 32, lineHeight: 34, letterSpacing: -1 },
  bigStatAccent: { color: PACE.orange },
  bigStatLabel: { color: PACE.textFaint, fontFamily: FONTS.monoBold, fontSize: 10, letterSpacing: 1, marginTop: 2 },
  sinceLabel: { color: PACE.textDim, fontFamily: FONTS.monoBold, fontSize: 11, letterSpacing: 0.6 },
  section: { marginTop: 8, gap: 6, backgroundColor: PACE.surface, borderColor: PACE.border, borderWidth: 1, borderRadius: 16, padding: 14 },
  sectionLabel: { color: PACE.textFaint, fontFamily: FONTS.monoBold, fontSize: 10, letterSpacing: 1.2, marginBottom: 4 },
  bestRow: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", paddingVertical: 6 },
  bestRowLabel: { color: PACE.textDim, fontFamily: FONTS.display, fontSize: 13 },
  bestRowValue: { color: PACE.text, fontFamily: FONTS.displaySemiBold, fontSize: 14 },
  yearRow: { flexDirection: "row", alignItems: "center", gap: 8, paddingVertical: 4 },
  yearLabel: { width: 40, color: PACE.text, fontFamily: FONTS.displayBlackItalic, fontSize: 14 },
  yearBarTrack: { flex: 1, height: 14, backgroundColor: PACE.surface2, borderRadius: 7, overflow: "hidden", justifyContent: "center" },
  yearBarFill: { position: "absolute", left: 0, top: 0, bottom: 0, backgroundColor: PACE.orange, borderRadius: 7 },
  peakBadge: {
    position: "absolute",
    right: 6,
    paddingHorizontal: 4,
    paddingVertical: 1,
    borderRadius: 3,
    backgroundColor: "rgba(11,13,18,0.75)",
  },
  peakLabel: { color: PACE.yellow, fontFamily: FONTS.monoBold, fontSize: 8, letterSpacing: 0.8 },
  yearMeta: { width: 96, alignItems: "flex-end" },
  yearKm: { color: PACE.text, fontFamily: FONTS.monoBold, fontSize: 11 },
  yearCount: { color: PACE.textFaint, fontFamily: FONTS.monoBold, fontSize: 9, letterSpacing: 0.5, marginTop: 1 },
});
