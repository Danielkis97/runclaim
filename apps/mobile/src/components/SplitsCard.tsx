import { useEffect, useState } from "react";
import { StyleSheet, Text, View } from "react-native";
import { getActivitySplits, type Split, type SplitsResponse } from "../services/routesApi";
import { FONTS, PACE } from "../theme/paceline";

// Pace zone colours — 1 (slowest) -> 5 (fastest). Mirror the route-trail
// gradient so the user can visually match a split row to a polyline segment.
export const ZONE_COLOR: Record<1 | 2 | 3 | 4 | 5, string> = {
  1: PACE.violet,
  2: PACE.teal,
  3: PACE.textDim,
  4: PACE.yellow,
  5: PACE.orange,
};

export function SplitsCard({ activityId }: { activityId: string }) {
  const [data, setData] = useState<SplitsResponse | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    getActivitySplits(activityId).then(setData).catch((err) => setError((err as Error).message));
  }, [activityId]);

  if (error) {
    return <Text style={styles.error}>Splits konnten nicht geladen werden.</Text>;
  }

  if (!data) return null;
  if (data.splits.length === 0) {
    return (
      <View style={styles.card}>
        <Text style={styles.kicker}>SPLITS</Text>
        <Text style={styles.empty}>Zu kurz für km-Splits.</Text>
      </View>
    );
  }

  const longestDuration = Math.max(...data.splits.map((s) => s.duration_s));

  return (
    <View style={styles.card}>
      <Text style={styles.kicker}>SPLITS · ZONE 1-5</Text>
      {data.splits.map((s) => (
        <SplitRow
          key={s.index}
          split={s}
          fastest={data.fastest_index === s.index}
          maxDuration={longestDuration}
        />
      ))}
    </View>
  );
}

function SplitRow({ split, fastest, maxDuration }: { split: Split; fastest: boolean; maxDuration: number }) {
  const color = ZONE_COLOR[split.pace_zone];
  const ratio = split.duration_s / maxDuration;
  return (
    <View style={styles.row}>
      <View style={styles.indexCol}>
        <Text style={[styles.indexLabel, fastest && { color }]}>
          {split.partial ? `${(split.distance_m / 1000).toFixed(2)}` : split.index}
          {fastest ? " ★" : ""}
        </Text>
      </View>
      <View style={styles.barCol}>
        <View style={styles.barTrack}>
          <View style={[styles.barFill, { width: `${Math.round(ratio * 100)}%`, backgroundColor: color }]} />
        </View>
      </View>
      <View style={styles.metaCol}>
        <Text style={[styles.paceLabel, fastest && { color }]}>{formatPace(split.avg_pace_sec_km)}</Text>
        <Text style={styles.zoneLabel}>Z{split.pace_zone}</Text>
      </View>
    </View>
  );
}

function formatPace(secPerKm: number): string {
  if (!secPerKm) return "—";
  const m = Math.floor(secPerKm / 60);
  const s = Math.round(secPerKm % 60).toString().padStart(2, "0");
  return `${m}:${s}/km`;
}

const styles = StyleSheet.create({
  card: { backgroundColor: PACE.surface, borderColor: PACE.border, borderWidth: 1, borderRadius: 16, padding: 14, gap: 8 },
  kicker: { color: PACE.textFaint, fontFamily: FONTS.monoBold, fontSize: 10, letterSpacing: 1, marginBottom: 4 },
  error: { color: PACE.danger, fontFamily: FONTS.displaySemiBold, fontSize: 12 },
  empty: { color: PACE.textDim, fontFamily: FONTS.display, fontSize: 13 },
  row: { flexDirection: "row", alignItems: "center", gap: 10 },
  indexCol: { width: 36 },
  indexLabel: { color: PACE.text, fontFamily: FONTS.displayBlackItalic, fontSize: 18, lineHeight: 20 },
  barCol: { flex: 1 },
  barTrack: { height: 12, borderRadius: 6, backgroundColor: PACE.surface2, overflow: "hidden" },
  barFill: { height: "100%", borderRadius: 6 },
  metaCol: { width: 88, alignItems: "flex-end" },
  paceLabel: { color: PACE.text, fontFamily: FONTS.monoBold, fontSize: 12, letterSpacing: 0.5 },
  zoneLabel: { color: PACE.textFaint, fontFamily: FONTS.monoBold, fontSize: 9, letterSpacing: 0.8, marginTop: 2 },
});
