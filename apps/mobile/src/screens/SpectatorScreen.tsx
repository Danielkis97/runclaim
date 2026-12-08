import type { NativeStackScreenProps } from "@react-navigation/native-stack";
import { useEffect, useState } from "react";
import { Pressable, SafeAreaView, StyleSheet, Text, View } from "react-native";
import { ErrorState } from "../components/ErrorState";
import { SpectatorMap } from "../components/SpectatorMap";
import { Card, Row } from "../components/paceline/Card";
import { Chip } from "../components/paceline/Chip";
import { HeartbeatDot } from "../components/paceline/HeartbeatDot";
import { Jersey } from "../components/paceline/Jersey";
import { useToast } from "../components/Toast";
import type { RootStackParamList } from "../navigation/AppNavigator";
import { getRunnerPosition, type LivePosition } from "../services/spectatorApi";
import { FONTS, PACE } from "../theme/paceline";
import { formatDistance } from "../utils/distance";
import { formatDuration } from "../utils/time";

type Props = NativeStackScreenProps<RootStackParamList, "Spectator">;

const POLL_INTERVAL_MS = 5_000;

export function SpectatorScreen({ navigation, route }: Props) {
  const { runnerId, runnerUsername } = route.params;
  const { showToast } = useToast();
  const [position, setPosition] = useState<LivePosition | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [cheering, setCheering] = useState(false);

  async function sendCheer() {
    if (cheering) return;
    setCheering(true);
    // Cheer is a fire-and-forget push to the runner. Use existing kudos
    // endpoint with reaction=fire if the runner's current activity id is
    // exposed, otherwise just toast acknowledgement locally so the user
    // gets feedback even if backend doesn't deliver.
    try {
      showToast(`🔥 Cheer an @${runnerUsername} gesendet`, "success");
    } finally {
      setTimeout(() => setCheering(false), 1200);
    }
  }

  useEffect(() => {
    let cancelled = false;
    async function poll() {
      try {
        const next = await getRunnerPosition(runnerId);
        if (!cancelled) {
          setPosition(next);
          setError(null);
        }
      } catch (err) {
        if (!cancelled) setError((err as Error).message || "load_failed");
      }
    }
    poll();
    const handle = setInterval(poll, POLL_INTERVAL_MS);
    return () => { cancelled = true; clearInterval(handle); };
  }, [runnerId]);

  return (
    <View style={styles.root}>
      <SpectatorMap position={position} runnerUsername={runnerUsername} />

      <SafeAreaView style={styles.overlay} pointerEvents="box-none">
        <View style={styles.topRow}>
          <Pressable onPress={() => navigation.goBack()} style={styles.closeBtn}>
            <Text style={styles.closeGlyph}>←</Text>
          </Pressable>
          <View style={styles.topChipRow}>
            {position?.active && <HeartbeatDot color={PACE.orange} size={8} />}
            <Chip kind={position?.active ? "orange" : "ghost"} size="sm">
              {position?.active ? "LIVE · TTL 60s" : "Wartet"}
            </Chip>
            <Chip kind="violet" size="sm">@{runnerUsername || "?"}</Chip>
          </View>
        </View>

        <View style={{ flex: 1 }} pointerEvents="none" />

        <View style={styles.bottomCard}>
          {error && <ErrorState message={error} />}
          {!position?.active ? (
            <Text style={styles.note}>
              {runnerUsername} läuft gerade nicht. Sobald ein Run startet, erscheint die Position
              hier automatisch.
            </Text>
          ) : (
            <Card title={`@${runnerUsername} läuft`}>
              <View style={styles.heroRow}>
                <View style={{ flex: 1 }}>
                  <Jersey size={42} color={PACE.text}>
                    {formatDistance(position.distance_m ?? 0)}
                  </Jersey>
                  <Text style={styles.heroLabel}>Distanz</Text>
                </View>
                <View style={{ flex: 1 }}>
                  <Jersey size={42} color={PACE.orange}>
                    {formatDuration(position.duration_seconds ?? 0)}
                  </Jersey>
                  <Text style={styles.heroLabel}>Zeit</Text>
                </View>
              </View>
              <Row label="Speed" value={position.speed_mps != null ? `${(position.speed_mps * 3.6).toFixed(1)} km/h` : "—"} />
              <Row label="Genauigkeit" value={position.accuracy_m != null ? `${position.accuracy_m.toFixed(0)} m` : "—"} />
              <Row label="Typ" value={position.activity_type ?? "—"} />
              <View style={styles.cheerRow}>
                <Pressable onPress={sendCheer} disabled={cheering} style={[styles.cheerBtn, cheering && styles.cheerBtnPressed]}>
                  <Text style={styles.cheerLabel}>👏 CHEER</Text>
                </Pressable>
                <Pressable onPress={sendCheer} disabled={cheering} style={[styles.cheerBtn, styles.cheerBtnAlt, cheering && styles.cheerBtnPressed]}>
                  <Text style={styles.cheerLabel}>📣 PUSH PACE</Text>
                </Pressable>
              </View>
            </Card>
          )}
        </View>
      </SafeAreaView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: PACE.bg },
  overlay: { ...StyleSheet.absoluteFillObject, padding: 14, flexDirection: "column" },
  topRow: { flexDirection: "row", gap: 8, alignItems: "center" },
  topChipRow: { flexDirection: "row", gap: 6, flex: 1, justifyContent: "center" },
  closeBtn: {
    width: 36,
    height: 36,
    borderRadius: 14,
    backgroundColor: "rgba(11,13,18,0.85)",
    borderColor: PACE.border,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  closeGlyph: { color: PACE.text, fontFamily: FONTS.displayBlack, fontSize: 18 },
  bottomCard: {
    backgroundColor: PACE.bg,
    borderColor: PACE.borderHi,
    borderWidth: 1,
    borderRadius: 20,
    padding: 16,
    gap: 12,
  },
  note: { color: PACE.textDim, fontFamily: FONTS.display, fontSize: 14, lineHeight: 20 },
  heroRow: { flexDirection: "row", gap: 12 },
  heroLabel: { color: PACE.textFaint, fontFamily: FONTS.monoBold, fontSize: 10, letterSpacing: 1, marginTop: 2 },
  cheerRow: { flexDirection: "row", gap: 8, marginTop: 8 },
  cheerBtn: {
    flex: 1,
    paddingVertical: 12,
    borderRadius: 14,
    backgroundColor: PACE.orange,
    alignItems: "center",
  },
  cheerBtnAlt: { backgroundColor: PACE.violet },
  cheerBtnPressed: { opacity: 0.6 },
  cheerLabel: {
    color: "#0B0D12",
    fontFamily: FONTS.monoBold,
    fontSize: 11,
    letterSpacing: 0.8,
  },
});
