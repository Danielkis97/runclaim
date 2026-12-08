import type { NativeStackScreenProps } from "@react-navigation/native-stack";
import { useEffect, useState } from "react";
import { Pressable, SafeAreaView, ScrollView, StyleSheet, Text, View } from "react-native";
import { ErrorState } from "../components/ErrorState";
import { Chip } from "../components/paceline/Chip";
import { Jersey } from "../components/paceline/Jersey";
import { SplitsCard } from "../components/SplitsCard";
import type { RootStackParamList } from "../navigation/AppNavigator";
import { getActivitySplits, type Split, type SplitsResponse } from "../services/routesApi";
import { FONTS, PACE } from "../theme/paceline";

type Props = NativeStackScreenProps<RootStackParamList, "Splits">;

// Dedicated splits deep-dive: 3-tile summary (fastest / slowest / mean
// pace) on top, then the full SplitsCard below. Reached from RouteDetail
// "Open splits →".
export function SplitsScreen({ navigation, route }: Props) {
  const { activityId } = route.params;
  const [data, setData] = useState<SplitsResponse | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    getActivitySplits(activityId)
      .then(setData)
      .catch((err) => setError((err as Error).message || "load_failed"));
  }, [activityId]);

  const summary = data ? deriveSummary(data.splits) : null;

  return (
    <SafeAreaView style={styles.safe}>
      <ScrollView contentContainerStyle={styles.content}>
        <View style={styles.headerRow}>
          <Pressable onPress={() => navigation.goBack()} style={styles.back}>
            <Text style={styles.backText}>← Back</Text>
          </Pressable>
          <Chip kind="ghost">Splits</Chip>
        </View>

        <Text style={styles.title}>Per-km <Text style={styles.titleAccent}>splits</Text>.</Text>

        {error && <ErrorState message={error} />}

        {summary && (
          <View style={styles.summaryRow}>
            <SummaryTile
              label="FASTEST"
              value={summary.fastest != null ? formatPace(summary.fastest) : "—"}
              color={PACE.orange}
            />
            <SummaryTile
              label="MEAN"
              value={summary.mean != null ? formatPace(summary.mean) : "—"}
              color={PACE.text}
            />
            <SummaryTile
              label="SLOWEST"
              value={summary.slowest != null ? formatPace(summary.slowest) : "—"}
              color={PACE.violet}
            />
          </View>
        )}

        <SplitsCard activityId={activityId} />
      </ScrollView>
    </SafeAreaView>
  );
}

function SummaryTile({ label, value, color }: { label: string; value: string; color: string }) {
  return (
    <View style={styles.tile}>
      <Jersey size={22} color={color}>{value}</Jersey>
      <Text style={styles.tileLabel}>{label}</Text>
    </View>
  );
}

function deriveSummary(splits: Split[]): { fastest: number | null; slowest: number | null; mean: number | null } {
  // Exclude partial trailing splits from the fastest/slowest derivation
  // so a 200 m sprint at the end doesn't dominate the "fastest" tile.
  const full = splits.filter((s) => !s.partial && s.avg_pace_sec_km > 0);
  if (full.length === 0) return { fastest: null, slowest: null, mean: null };
  const paces = full.map((s) => s.avg_pace_sec_km);
  return {
    fastest: Math.min(...paces),
    slowest: Math.max(...paces),
    mean: paces.reduce((a, b) => a + b, 0) / paces.length,
  };
}

function formatPace(secPerKm: number): string {
  const m = Math.floor(secPerKm / 60);
  const s = Math.round(secPerKm % 60).toString().padStart(2, "0");
  return `${m}:${s}`;
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: PACE.bg },
  content: { padding: 18, gap: 14 },
  headerRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  back: { paddingHorizontal: 12, paddingVertical: 6, borderRadius: 12, backgroundColor: PACE.surface, borderColor: PACE.border, borderWidth: 1 },
  backText: { color: PACE.text, fontFamily: FONTS.monoBold, fontSize: 11, letterSpacing: 0.5 },
  title: { color: PACE.text, fontFamily: FONTS.displayBlackItalic, fontSize: 40, lineHeight: 42, letterSpacing: -1.3, marginTop: 4 },
  titleAccent: { color: PACE.orange },
  error: { color: PACE.danger, fontFamily: FONTS.displaySemiBold, fontSize: 13 },

  summaryRow: { flexDirection: "row", gap: 8 },
  tile: {
    flex: 1,
    backgroundColor: PACE.surface,
    borderColor: PACE.border, borderWidth: 1,
    borderRadius: 16,
    paddingVertical: 14, paddingHorizontal: 12,
    gap: 4,
  },
  tileLabel: {
    color: PACE.textFaint,
    fontFamily: FONTS.monoBold,
    fontSize: 9,
    letterSpacing: 0.9,
  },
});
