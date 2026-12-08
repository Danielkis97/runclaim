import type { NativeStackScreenProps } from "@react-navigation/native-stack";
import { useEffect, useRef, useState } from "react";
import { ActivityIndicator, Pressable, SafeAreaView, ScrollView, StyleSheet, Text, View } from "react-native";
import { AchievementUnlockModal, subtitleForCategory, type AchievementUnlockPayload } from "../components/AchievementUnlockModal";
import { RoutePreviewMap } from "../components/RoutePreviewMap";
import { ShareCard } from "../components/ShareCard";
import { useToast } from "../components/Toast";
import { shareActivityCard } from "../services/activityShare";
import { useUserStore } from "../store/userStore";
import { Chip } from "../components/paceline/Chip";
import { Confetti } from "../components/paceline/Confetti";
import { CounterText } from "../components/paceline/CounterText";
import { Jersey } from "../components/paceline/Jersey";
import type { RootStackParamList } from "../navigation/AppNavigator";
import { analyzeActivity } from "../services/apiClient";
import { getActivityCalories, getActivityNewRecords } from "../services/fitnessApi";
import { useActivityStore } from "../store/activityStore";
import type { AnalysisResponse } from "../types/analysis";
import { FONTS, PACE, SHADOW_ORANGE_SOFT } from "../theme/paceline";
import { formatDistance } from "../utils/distance";
import { formatPace } from "../utils/pace";
import { formatDuration } from "../utils/time";

type Props = NativeStackScreenProps<RootStackParamList, "PostActivitySummary">;

export function PostActivitySummaryScreen({ navigation }: Props) {
  const activity = useActivityStore((state) => state.latestFinishedActivity ?? state.currentActivity);
  const setLatestAnalysis = useActivityStore((state) => state.setLatestAnalysis);
  const username = useUserStore((state) => state.authUser?.username ?? "runner");
  const cloudSyncEnabled = useUserStore((state) => state.user.cloudSyncEnabled ?? true);
  const { showToast } = useToast();
  const shareRef = useRef<View>(null);
  const [analysis, setAnalysis] = useState<AnalysisResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [calories, setCalories] = useState<number | null>(null);
  const [newRecords, setNewRecords] = useState<string[]>([]);
  const [sharing, setSharing] = useState(false);
  // Badges this run just unlocked, shown one cinematic at a time. Dismissing
  // the head pops it so any second/third badge plays in turn.
  const [achievementQueue, setAchievementQueue] = useState<AchievementUnlockPayload[]>([]);

  // Auto-analyze on mount so the user lands directly on the reveal panel
  // without needing an extra tap. `hasFired` guards against the failure
  // retry-loop: without it, an error path runs setLoading(false) → re-
  // render → effect sees loading=false + analysis=null and re-fires.
  // Found by code review.
  const hasFired = useRef(false);
  useEffect(() => {
    if (!activity || analysis || loading || hasFired.current) return;
    if (!cloudSyncEnabled) {
      setError("Cloud-Sync ist aus, dieser Run bleibt nur auf deinem Gerät.");
      return;
    }
    hasFired.current = true;
    setLoading(true);
    analyzeActivity(activity)
      .then((next) => {
        setAnalysis(next);
        setLatestAnalysis(next);
      })
      .catch(() => setError("Server nicht erreichbar, dein Run ist sicher auf deinem Gerät."))
      .finally(() => setLoading(false));
  }, [activity, analysis, loading, cloudSyncEnabled, setLatestAnalysis]);

  useEffect(() => {
    if (!analysis || !activity) return;
    getActivityCalories(activity.id).then((res) => setCalories(res.kcal)).catch(() => setCalories(null));
    getActivityNewRecords(activity.id).then(setNewRecords).catch(() => setNewRecords([]));
  }, [analysis, activity]);

  // Queue the cinematic celebration for any badge this run unlocked. The
  // backend returns the locked→unlocked diff in `unlocked_achievements`;
  // milestone is left undefined so the badge shows its tier glyph (we don't
  // ship progress targets in the analyze response).
  useEffect(() => {
    const unlocked = analysis?.unlocked_achievements ?? [];
    if (unlocked.length === 0) return;
    setAchievementQueue(
      unlocked.map((a) => ({
        key: a.key,
        title: a.title,
        description: a.description,
        tier: a.tier,
        subtitle: subtitleForCategory(a.category),
      })),
    );
  }, [analysis]);

  async function shareRun() {
    if (!activity || sharing) return;
    setSharing(true);
    try {
      const result = await shareActivityCard(shareRef.current);
      if (!result.shared) {
        if (result.reason === "unsupported_platform") {
          showToast("Teilen ist nur auf dem Gerät verfügbar.", "info");
        } else if (result.reason === "sharing_unavailable") {
          showToast("Share-Funktion nicht verfügbar.", "error");
        } else if (result.reason !== "no_view") {
          showToast("Teilen fehlgeschlagen.", "error");
        }
      }
    } finally {
      setSharing(false);
    }
  }

  function openMap() {
    const pts = activity?.points ?? [];
    const routeActivityId = analysis?.activity_id;
    if (pts.length > 0) {
      const centerLat = pts.reduce((s, p) => s + p.lat, 0) / pts.length;
      const centerLng = pts.reduce((s, p) => s + p.lng, 0) / pts.length;
      navigation.navigate("TerritoryMap", { centerLat, centerLng, routeActivityId });
    } else {
      navigation.navigate("TerritoryMap", { routeActivityId });
    }
  }

  const captured = analysis?.analysis_status === "valid_capture";
  const isTouchMode = activity?.type === "walk_capture";
  const capturedCells = analysis?.capture?.captured_cells ?? 0;
  const distanceM = activity?.distance_m ?? 0;
  const durationSeconds = activity?.duration_seconds ?? 0;
  const avgPaceSecKm = activity?.avg_pace_sec_km ?? 0;
  const areaKm2 = analysis?.zone?.area_m2 != null ? (analysis.zone.area_m2 / 1_000_000) : null;
  const activityLabel = (activity?.type ?? "activity").replace("_", " ");

  return (
    <SafeAreaView style={styles.safe}>
      <ScrollView contentContainerStyle={styles.content}>
        {/* Header row */}
        <View style={styles.header}>
          <Pressable onPress={() => navigation.navigate("Home")} style={styles.headerBtn}>
            <Text style={styles.headerBtnLabel}>← Home</Text>
          </Pressable>
          <Text style={styles.headerTitle}>AUSWERTUNG</Text>
          <View style={{ width: 60 }} />
        </View>

        {/* Map panel, height varies by variant */}
        <View style={[styles.mapPanel, { height: captured ? 320 : 280 }]}>
          <RoutePreviewMap
            points={activity?.points ?? []}
            height={captured ? 320 : 280}
          />
          <View style={styles.mapChips} pointerEvents="none">
            {loading ? (
              <Chip kind="ghost" size="sm">● Analyse</Chip>
            ) : captured ? (
              <>
                <Chip kind="orange" size="sm">{isTouchMode ? "● Touch erobert" : "● Loop geschlossen"}</Chip>
                <Chip kind="teal" size="sm">Geprüft {((analysis?.anti_cheat?.score ?? 0) / 100).toFixed(2)}</Chip>
              </>
            ) : analysis ? (
              <>
                <Chip kind="teal" size="sm">● {captured ? "Loop" : "Open Run"}</Chip>
                <Chip kind="ghost" size="sm">Kein Loop</Chip>
              </>
            ) : (
              <Chip kind="ghost" size="sm">Gespeichert</Chip>
            )}
          </View>
        </View>

        {/* Reveal panel */}
        <View style={styles.revealPanel}>
          <View style={styles.kicker}>
            <Text style={styles.kickerText}>
              {activityLabel} · {formatDuration(durationSeconds)}
            </Text>
          </View>

          {/* Status chips above hero */}
          <View style={styles.statusChips}>
            {captured ? (
              <>
                <Chip kind="orange" size="sm">Turf erobert</Chip>
                {analysis?.leaderboard?.weekly_points_added != null && analysis.leaderboard.weekly_points_added > 0 && (
                  <Chip kind="ghost" size="sm">+{analysis.leaderboard.weekly_points_added} pts</Chip>
                )}
                {isTouchMode && <Chip kind="yellow" size="sm">0.5× Touch</Chip>}
              </>
            ) : analysis ? (
              <>
                <Chip kind="teal" size="sm">Streak zählt</Chip>
                {analysis?.leaderboard?.weekly_points_added != null && analysis.leaderboard.weekly_points_added > 0 && (
                  <Chip kind="ghost" size="sm">+{analysis.leaderboard.weekly_points_added} pts</Chip>
                )}
              </>
            ) : loading ? (
              <Chip kind="ghost" size="sm">Analyse…</Chip>
            ) : null}
          </View>

          {/* Hero block, branch on captured/open. CounterText eases the
              hero number in over 1.4s so the reveal lands with the chip
              row + confetti burst above. */}
          {captured ? (
            <View style={styles.heroLoop}>
              <CounterText
                to={capturedCells}
                duration={1400}
                format={(n) => `+${Math.round(n)}`}
                style={[styles.heroCounter, { color: PACE.orange, fontSize: 104, lineHeight: 114 }]}
                deps={[capturedCells]}
              />
              <View style={styles.heroLoopSide}>
                <Text style={styles.heroLoopLabel}>BLOCKS</Text>
                <Text style={styles.heroLoopSub}>
                  {capturedCells > 0 ? `${capturedCells} neu` : "keine Zellen erobert"}
                </Text>
              </View>
              {capturedCells > 0 && (
                <View style={styles.confettiHost} pointerEvents="none">
                  <Confetti count={45} originX={30} originY={20} trigger={capturedCells} />
                </View>
              )}
            </View>
          ) : (
            <View style={styles.heroOpen}>
              <View>
                <CounterText
                  to={distanceM / 1000}
                  duration={1400}
                  format={(n) => n.toFixed(2)}
                  style={[styles.heroCounter, { color: PACE.text, fontSize: 84, lineHeight: 92 }]}
                  deps={[distanceM]}
                />
                <Text style={styles.heroOpenLabel}>Kilometer</Text>
              </View>
              <View style={{ flex: 1 }} />
              <View style={styles.heroOpenRight}>
                <Jersey size={32} color={PACE.teal}>
                  {formatPace(avgPaceSecKm).replace("/km", "")}
                </Jersey>
                <Text style={styles.heroOpenLabel}>/km</Text>
              </View>
            </View>
          )}

          {/* PB banner if any */}
          {newRecords.length > 0 && (
            <View style={styles.pbBanner}>
              <Text style={styles.pbHeader}>🏆 Neue Persönliche Bestleistung</Text>
              <View style={styles.pbChipsRow}>
                {newRecords.map((label) => (
                  <View key={label} style={styles.pbChip}>
                    <Text style={styles.pbChipLabel}>{label.replace("_", " ").toUpperCase()}</Text>
                  </View>
                ))}
              </View>
            </View>
          )}

          {/* 4-col scoreboard */}
          <View style={styles.scoreboard}>
            <Score label="KM" value={(distanceM / 1000).toFixed(2)} />
            <Score label="ZEIT" value={formatDuration(durationSeconds)} />
            <Score label="/KM" value={avgPaceSecKm > 0 ? formatPace(avgPaceSecKm).replace("/km", "") : "—"} />
            <Score
              label={captured ? "KM²" : "KCAL"}
              value={captured
                ? (areaKm2 != null ? areaKm2.toFixed(2) : "—")
                : (calories != null ? String(calories) : "—")}
            />
          </View>

          {/* Detail badge: anti-cheat status when verified */}
          {analysis && (
            <View style={styles.detailRow}>
              <Text style={styles.detailLabel}>STATUS</Text>
              <Text style={styles.detailValue}>
                {analysis.analysis_status.replace(/_/g, " ")}
              </Text>
            </View>
          )}

          {error && <Text style={styles.errorText}>{error}</Text>}

          {loading && !analysis && (
            <View style={styles.loadingRow}>
              <ActivityIndicator color={PACE.orange} />
              <Text style={styles.loadingText}>Analysiere Territorium…</Text>
            </View>
          )}

          {/* Bottom CTA row */}
          <View style={styles.ctaRow}>
            <Pressable onPress={shareRun} disabled={sharing} style={({ pressed }) => [styles.shareBtn, pressed && { opacity: 0.7 }]}>
              <Text style={styles.shareBtnLabel}>{sharing ? "TEILE…" : "TEILEN"}</Text>
            </Pressable>
            <Pressable
              onPress={captured ? openMap : () => navigation.navigate("Planner")}
              style={({ pressed }) => [styles.primaryCta, SHADOW_ORANGE_SOFT, pressed && { opacity: 0.85 }]}
            >
              <Text style={styles.primaryCtaLabel}>
                {captured ? "AUF KARTE →" : "LOOP PLANEN →"}
              </Text>
            </Pressable>
          </View>
        </View>

        {/* Offscreen share card */}
        <View pointerEvents="none" style={styles.offscreen}>
          <ShareCard
            ref={shareRef}
            username={username}
            type={activity?.type ?? "run"}
            distanceM={distanceM}
            durationSeconds={durationSeconds}
            avgPaceSecKm={avgPaceSecKm}
            points={activity?.points ?? []}
          />
        </View>
      </ScrollView>

      {/* Cinematic celebration for freshly-unlocked badges (queued). */}
      <AchievementUnlockModal
        payload={achievementQueue[0] ?? null}
        onDismiss={() => setAchievementQueue((q) => q.slice(1))}
      />
    </SafeAreaView>
  );
}

function Score({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.scoreCell}>
      <Jersey size={18} color={PACE.text}>{value}</Jersey>
      <Text style={styles.scoreLabel}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: PACE.bg },
  content: { paddingBottom: 32 },
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 16,
    paddingTop: 8,
    paddingBottom: 12,
  },
  headerBtn: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 12,
    backgroundColor: PACE.surface,
    borderColor: PACE.border,
    borderWidth: 1,
  },
  headerBtnLabel: { color: PACE.text, fontFamily: FONTS.monoBold, fontSize: 11, letterSpacing: 0.5 },
  headerTitle: {
    color: PACE.text,
    fontFamily: FONTS.displayBlackItalic,
    fontSize: 18,
    letterSpacing: 0.5,
  },

  mapPanel: {
    overflow: "hidden",
    backgroundColor: PACE.surface,
    position: "relative",
  },
  mapChips: {
    position: "absolute",
    top: 16,
    left: 0,
    right: 0,
    flexDirection: "row",
    justifyContent: "center",
    gap: 6,
  },

  revealPanel: {
    paddingTop: 14,
    paddingHorizontal: 20,
    paddingBottom: 20,
    gap: 14,
  },
  kicker: {
    position: "absolute",
    top: -16,
    left: 20,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 12,
    backgroundColor: PACE.bg,
    borderColor: PACE.border,
    borderWidth: 1,
  },
  kickerText: {
    color: PACE.textDim,
    fontFamily: FONTS.monoBold,
    fontSize: 10,
    letterSpacing: 0.8,
    textTransform: "uppercase",
  },

  statusChips: { flexDirection: "row", gap: 6, marginTop: 6 },

  heroCounter: {
    fontFamily: FONTS.displayBlackItalic,
    letterSpacing: -1.2,
    includeFontPadding: false,
  },
  confettiHost: {
    position: "absolute",
    top: -40,
    left: 0,
    right: 0,
    height: 220,
    pointerEvents: "none",
  },
  heroLoop: { flexDirection: "row", alignItems: "flex-end", gap: 12, position: "relative" },
  heroLoopSide: { paddingBottom: 10 },
  heroLoopLabel: {
    color: PACE.text,
    fontFamily: FONTS.displayExtraBoldItalic,
    fontSize: 24,
    letterSpacing: 0.5,
  },
  heroLoopSub: {
    color: PACE.textDim,
    fontFamily: FONTS.monoBold,
    fontSize: 10,
    letterSpacing: 0.6,
    textTransform: "uppercase",
    marginTop: 2,
  },

  heroOpen: { flexDirection: "row", alignItems: "baseline", gap: 14 },
  heroOpenRight: { alignItems: "flex-end" },
  heroOpenLabel: {
    color: PACE.textDim,
    fontFamily: FONTS.monoBold,
    fontSize: 10,
    letterSpacing: 0.8,
    textTransform: "uppercase",
    marginTop: 2,
  },

  scoreboard: {
    flexDirection: "row",
    gap: 1,
    backgroundColor: PACE.border,
    borderColor: PACE.border,
    borderWidth: 1,
    borderRadius: 14,
    overflow: "hidden",
  },
  scoreCell: {
    flex: 1,
    backgroundColor: PACE.surface,
    paddingVertical: 10,
    paddingHorizontal: 10,
  },
  scoreLabel: {
    color: PACE.textFaint,
    fontFamily: FONTS.monoBold,
    fontSize: 9,
    letterSpacing: 0.8,
    marginTop: 4,
  },

  detailRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingVertical: 8,
    paddingHorizontal: 12,
    borderRadius: 14,
    backgroundColor: PACE.surface,
    borderColor: PACE.border,
    borderWidth: 1,
  },
  detailLabel: {
    color: PACE.textFaint,
    fontFamily: FONTS.monoBold,
    fontSize: 10,
    letterSpacing: 0.8,
  },
  detailValue: {
    color: PACE.text,
    fontFamily: FONTS.displaySemiBold,
    fontSize: 12,
    textTransform: "capitalize",
  },

  pbBanner: {
    backgroundColor: "rgba(255,215,0,0.10)",
    borderColor: "rgba(255,215,0,0.55)",
    borderWidth: 1,
    borderRadius: 16,
    padding: 12,
    gap: 8,
  },
  pbHeader: { color: PACE.yellow, fontFamily: FONTS.displayBold, fontSize: 14 },
  pbChipsRow: { flexDirection: "row", flexWrap: "wrap", gap: 6 },
  pbChip: {
    backgroundColor: "rgba(255,215,0,0.18)",
    borderColor: "rgba(255,215,0,0.55)",
    borderWidth: 1,
    borderRadius: 6,
    paddingHorizontal: 8,
    paddingVertical: 4,
  },
  pbChipLabel: {
    color: PACE.yellow,
    fontFamily: FONTS.monoBold,
    fontSize: 10,
    letterSpacing: 0.8,
  },

  errorText: { color: PACE.danger, fontFamily: FONTS.displaySemiBold, fontSize: 13 },
  loadingRow: { flexDirection: "row", gap: 10, alignItems: "center" },
  loadingText: { color: PACE.textDim, fontFamily: FONTS.display, fontSize: 13 },

  ctaRow: { flexDirection: "row", gap: 8, marginTop: 6 },
  shareBtn: {
    paddingVertical: 14,
    paddingHorizontal: 16,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: PACE.border,
    backgroundColor: PACE.surface,
  },
  shareBtnLabel: {
    color: PACE.text,
    fontFamily: FONTS.monoBold,
    fontSize: 11,
    letterSpacing: 0.6,
  },
  primaryCta: {
    flex: 1,
    backgroundColor: PACE.orange,
    borderRadius: 16,
    paddingVertical: 14,
    alignItems: "center",
    justifyContent: "center",
  },
  primaryCtaLabel: {
    color: "#0B0D12",
    fontFamily: FONTS.displayBlackItalic,
    fontSize: 14,
    letterSpacing: 0.3,
  },

  offscreen: { position: "absolute", left: -9999, top: 0, opacity: 0 },
});
