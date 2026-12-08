import type { NativeStackScreenProps } from "@react-navigation/native-stack";
import { useEffect, useState } from "react";
import { ActivityIndicator, SafeAreaView, ScrollView, StyleSheet, Text, View } from "react-native";
import { Card } from "../components/paceline/Card";
import { Chip } from "../components/paceline/Chip";
import { TagsCard } from "../components/TagsCard";
import { SplitsCard } from "../components/SplitsCard";
import { Jersey } from "../components/paceline/Jersey";
import { PrimaryButton } from "../components/PrimaryButton";
import { RoutePreviewMap } from "../components/RoutePreviewMap";
import { useToast } from "../components/Toast";
import { shareActivityGpx, shareActivityTcx } from "../services/gpxShare";
import type { RootStackParamList } from "../navigation/AppNavigator";
import { getRoute, type RouteDetail } from "../services/routesApi";
import { saveRouteFromActivity } from "../services/savedRoutesApi";
import { FONTS, PACE } from "../theme/paceline";
import type { GpsPoint } from "../types/gps";
import { formatDistance } from "../utils/distance";
import { formatDuration } from "../utils/time";

type Props = NativeStackScreenProps<RootStackParamList, "RouteDetail">;

export function RouteDetailScreen({ navigation, route }: Props) {
  const { activityId } = route.params;
  const { showToast } = useToast();
  const [data, setData] = useState<RouteDetail | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [exporting, setExporting] = useState(false);
  const [savingRoute, setSavingRoute] = useState(false);

  async function saveAsRoute() {
    if (savingRoute || !data) return;
    setSavingRoute(true);
    try {
      const name = data.type === "walk"
        ? `Walk ${new Date(data.started_at ?? "").toLocaleDateString()}`
        : `${data.type.toUpperCase()} ${new Date(data.started_at ?? "").toLocaleDateString()}`;
      await saveRouteFromActivity(activityId, name);
      showToast("Als Route gespeichert.", "success");
    } catch (err) {
      showToast(`Speichern fehlgeschlagen: ${(err as Error).message}`, "error");
    } finally {
      setSavingRoute(false);
    }
  }

  async function exportGpx() { await runExport("gpx"); }
  async function exportTcx() { await runExport("tcx"); }

  async function runExport(format: "gpx" | "tcx") {
    if (exporting) return;
    setExporting(true);
    try {
      const result = format === "tcx"
        ? await shareActivityTcx(activityId)
        : await shareActivityGpx(activityId);
      if (!result.shared && result.reason === "unsupported_platform") {
        showToast(`${format.toUpperCase()}-Export ist nur auf dem Gerät verfügbar.`, "info");
      } else if (!result.shared && result.reason && result.reason !== "no_view") {
        showToast(`Export fehlgeschlagen: ${result.reason}`, "error");
      }
    } finally {
      setExporting(false);
    }
  }

  useEffect(() => {
    getRoute(activityId)
      .then(setData)
      .catch((err: Error) => setError(err.message || "load_failed"));
  }, [activityId]);

  if (error) {
    return (
      <SafeAreaView style={styles.safe}>
        <View style={styles.content}>
          <Card>
            <Text style={styles.error}>{error}</Text>
          </Card>
        </View>
      </SafeAreaView>
    );
  }

  if (!data) {
    return (
      <SafeAreaView style={styles.safe}>
        <View style={styles.center}>
          <ActivityIndicator color={PACE.orange} />
        </View>
      </SafeAreaView>
    );
  }

  const points: GpsPoint[] = data.points.map((p) => ({
    lat: p.lat,
    lng: p.lng,
    timestamp: p.timestamp ?? new Date().toISOString(),
    accuracy_m: p.accuracy_m ?? undefined,
    speed_mps: p.speed_mps ?? undefined,
  }));

  return (
    <SafeAreaView style={styles.safe}>
      <ScrollView contentContainerStyle={styles.content}>
        <Chip kind="ghost">Route</Chip>
        <Text style={styles.title}>{data.type.replace("_", " ")}</Text>
        <Text style={styles.subtitle}>{formatDateFull(data.started_at)}</Text>

        <RoutePreviewMap points={points} height={320} />

        <View style={styles.stats}>
          <Stat label="Distanz" value={formatDistance(data.distance_m)} />
          <Stat label="Duration" value={formatDuration(data.duration_seconds)} />
          <Stat label="Ø Pace" value={`${data.avg_speed_kmh.toFixed(1)} km/h`} />
          <Stat label="Anti-cheat" value={String(data.anti_cheat_score)} />
        </View>

        <Card>
          <Text style={styles.statusLabel}>STATUS</Text>
          <Text style={styles.statusValue}>{data.analysis_status.replace(/_/g, " ")}</Text>
        </Card>

        <PrimaryButton variant="secondary" disabled={savingRoute} onPress={saveAsRoute}>
          {savingRoute ? "Speichere →" : "Als Route speichern →"}
        </PrimaryButton>

        <PrimaryButton variant="secondary" disabled={exporting} onPress={exportGpx}>
          {exporting ? "Exportiere →" : "Als GPX exportieren →"}
        </PrimaryButton>

        <PrimaryButton variant="ghost" disabled={exporting} onPress={exportTcx}>
          Als TCX exportieren →
        </PrimaryButton>

        <SplitsCard activityId={activityId} />
        <PrimaryButton variant="ghost" onPress={() => navigation.navigate("Splits", { activityId })}>
          Open splits deep-dive →
        </PrimaryButton>

        <TagsCard activityId={activityId} />
      </ScrollView>
    </SafeAreaView>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.stat}>
      <Jersey size={20} color={PACE.text}>{value}</Jersey>
      <Text style={styles.statLabel}>{label}</Text>
    </View>
  );
}

function formatDateFull(iso: string | null): string {
  if (!iso) return "—";
  const d = new Date(iso);
  return d.toLocaleString();
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: PACE.bg },
  content: { padding: 18, gap: 14 },
  center: { flex: 1, alignItems: "center", justifyContent: "center" },
  title: {
    color: PACE.text,
    fontFamily: FONTS.displayBlackItalic,
    fontSize: 36,
    lineHeight: 38,
    letterSpacing: -1.2,
    textTransform: "capitalize",
  },
  subtitle: { color: PACE.textDim, fontFamily: FONTS.display, fontSize: 13 },
  stats: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  stat: {
    flexGrow: 1, flexBasis: "47%",
    backgroundColor: PACE.surface,
    borderColor: PACE.border, borderWidth: 1,
    borderRadius: 16,
    padding: 12,
  },
  statLabel: {
    color: PACE.textFaint,
    fontFamily: FONTS.monoBold,
    fontSize: 10,
    letterSpacing: 1,
    textTransform: "uppercase",
    marginTop: 6,
  },
  statusLabel: {
    color: PACE.textFaint,
    fontFamily: FONTS.monoBold,
    fontSize: 10,
    letterSpacing: 1,
    textTransform: "uppercase",
  },
  statusValue: {
    color: PACE.text,
    fontFamily: FONTS.displaySemiBold,
    fontSize: 15,
    marginTop: 4,
    textTransform: "capitalize",
  },
  error: { color: PACE.danger, fontFamily: FONTS.displaySemiBold, fontSize: 13 },
});
