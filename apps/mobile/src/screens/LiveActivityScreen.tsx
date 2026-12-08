import type { NativeStackScreenProps } from "@react-navigation/native-stack";
import { useEffect, useMemo, useRef, useState } from "react";
import { Platform, Pressable, SafeAreaView, StyleSheet, Text, View } from "react-native";
import { LiveTrackMap } from "../components/LiveTrackMap";
import { Chip } from "../components/paceline/Chip";
import { HeartbeatDot } from "../components/paceline/HeartbeatDot";
import { Jersey } from "../components/paceline/Jersey";
import { PermissionNotice } from "../components/PermissionNotice";
import { PrimaryButton } from "../components/PrimaryButton";
import type { RootStackParamList } from "../navigation/AppNavigator";
import * as Speech from "expo-speech";
import { myGroups, type GroupMember, type RunGroup } from "../services/groupsApi";
import { getPublicRoute, type PublicRoute } from "../services/routesApi";
import { getSavedRoute, type SavedRoute } from "../services/savedRoutesApi";
import { clearPosition, getRunnerPosition, listWatchers, publishPosition, type LivePosition, type Watcher } from "../services/spectatorApi";
import { findPreset, makeRunState, maybeAdvancePhase, type WorkoutPreset, type WorkoutRunState } from "../services/workouts";
import { useActivityStore } from "../store/activityStore";
import { useUserStore } from "../store/userStore";
import {
  announceFinish,
  announcePause,
  announceResume,
  announceStart,
  createVoiceCueState,
  maybeAnnounceKilometer,
  setEnabled as setVoiceEnabled,
} from "../services/voiceCues";
import { FONTS, PACE } from "../theme/paceline";
import { formatDistance } from "../utils/distance";
import { formatPace } from "../utils/pace";
import { formatDuration } from "../utils/time";

type Props = NativeStackScreenProps<RootStackParamList, "LiveActivity">;

export function LiveActivityScreen({ navigation, route }: Props) {
  const isWeb = Platform.OS === "web";
  const { currentActivity, metrics, permissionDenied, backgroundEnabled, start, pause, resume, finish, refreshMetrics, setRerunReference } = useActivityStore();
  const pendingWorkoutId = useActivityStore((state) => state.pendingWorkoutId);
  const plannedRouteId = useActivityStore((state) => state.plannedRouteId);
  const setPlannedRouteId = useActivityStore((state) => state.setPlannedRouteId);
  const [plannedRoute, setPlannedRoute] = useState<SavedRoute | null>(null);

  useEffect(() => {
    if (plannedRouteId == null) {
      setPlannedRoute(null);
      return;
    }
    getSavedRoute(plannedRouteId).then(setPlannedRoute).catch(() => setPlannedRoute(null));
    // Clear the pending id so it doesn't apply to a future unrelated run.
    return () => setPlannedRouteId(null);
  }, [plannedRouteId, setPlannedRouteId]);
  const debugMode = useUserStore((state) => state.user.debugMode);
  const trackingConsentGiven = useUserStore((state) => state.user.trackingConsentGiven ?? false);
  const voiceCuesEnabled = useUserStore((state) => state.user.voiceCuesEnabled ?? true);
  const language = useUserStore((state) => state.user.language ?? "de");
  const setTrackingConsent = useUserStore((state) => state.setTrackingConsent);
  const voiceState = useRef(createVoiceCueState(voiceCuesEnabled, language));
  const [reference, setReference] = useState<PublicRoute | null>(null);
  const workout = useMemo<WorkoutPreset | null>(() => findPreset(pendingWorkoutId), [pendingWorkoutId]);
  const workoutState = useRef<WorkoutRunState | null>(null);
  const [currentPhaseLabel, setCurrentPhaseLabel] = useState<string | null>(null);
  const allowSpectators = useUserStore((state) => state.authUser?.allow_spectators ?? false);
  const authUser = useUserStore((state) => state.authUser);
  const [watchers, setWatchers] = useState<Watcher[]>([]);
  const [activeGroup, setActiveGroup] = useState<RunGroup | null>(null);
  const [groupMemberPositions, setGroupMemberPositions] = useState<
    Array<{ member: GroupMember; position: LivePosition }>
  >([]);

  // Initialise the workout state when one is selected. The picker stashes
  // the preset id in the store before navigating here.
  useEffect(() => {
    if (!workout) {
      workoutState.current = null;
      setCurrentPhaseLabel(null);
      return;
    }
    workoutState.current = makeRunState(workout);
    setCurrentPhaseLabel(workout.phases[0]?.label ?? null);
  }, [workout?.id]);

  // Phase advancement piggy-backs on the metric tick loop already running.
  useEffect(() => {
    if (!workout || !workoutState.current) return;
    const transition = maybeAdvancePhase(workout, workoutState.current);
    if (!transition) return;
    setCurrentPhaseLabel(transition.next?.label ?? null);
    if (voiceCuesEnabled) {
      try {
        Speech.speak(transition.message, { language: "de-DE", rate: 1.0 });
      } catch {
        // best-effort
      }
    }
  }, [metrics?.elapsedSeconds, workout, voiceCuesEnabled]);

  // Refresh the watchers list every 30 sec so the runner sees who's tuning
  // in. Skip the network calls entirely when the user opted out of being
  // spectated — privacy-first default.
  useEffect(() => {
    if (!allowSpectators || !currentActivity) {
      setWatchers([]);
      return;
    }
    let cancelled = false;
    const tick = () => {
      listWatchers().then((next) => { if (!cancelled) setWatchers(next); }).catch(() => undefined);
    };
    tick();
    const handle = setInterval(tick, 30_000);
    return () => { cancelled = true; clearInterval(handle); };
  }, [allowSpectators, currentActivity?.id]);

  // Pick up the active run-group (if any). Poll less often than positions
  // because the lobby/membership state rarely changes mid-run.
  useEffect(() => {
    if (!currentActivity) {
      setActiveGroup(null);
      return;
    }
    let cancelled = false;
    const tick = () => {
      myGroups()
        .then((groups) => {
          if (cancelled) return;
          setActiveGroup(groups.find((g) => g.status === "active") ?? null);
        })
        .catch(() => undefined);
    };
    tick();
    const handle = setInterval(tick, 60_000);
    return () => { cancelled = true; clearInterval(handle); };
  }, [currentActivity?.id]);

  // Poll each group co-member's live position every 5 sec while the group is
  // active. Self gets filtered out because the runner already sees their own
  // track on the map.
  useEffect(() => {
    if (!activeGroup || !authUser) {
      setGroupMemberPositions([]);
      return;
    }
    const others = activeGroup.members.filter((m) => m.user_id !== authUser.id);
    if (others.length === 0) {
      setGroupMemberPositions([]);
      return;
    }
    let cancelled = false;
    const tick = async () => {
      const next: Array<{ member: GroupMember; position: LivePosition }> = [];
      for (const member of others) {
        try {
          const position = await getRunnerPosition(member.user_id);
          if (position.active) next.push({ member, position });
        } catch {
          // skip member on transient errors
        }
      }
      if (!cancelled) setGroupMemberPositions(next);
    };
    tick();
    const handle = setInterval(tick, 5_000);
    return () => { cancelled = true; clearInterval(handle); };
  }, [activeGroup?.id, activeGroup?.members.length, authUser?.id]);

  // Publish position every 10 sec while watchers exist. Cheap when nobody
  // is watching — we just don't call publishPosition at all.
  useEffect(() => {
    if (!allowSpectators || watchers.length === 0 || !currentActivity || !metrics) return;
    const last = currentActivity.points[currentActivity.points.length - 1];
    if (!last) return;
    let cancelled = false;
    const publish = () => {
      const tip = currentActivity.points[currentActivity.points.length - 1];
      if (!tip) return;
      publishPosition({
        activity_id: currentActivity.id,
        lat: tip.lat,
        lng: tip.lng,
        accuracy_m: tip.accuracy_m ?? null,
        speed_mps: tip.speed_mps ?? null,
        heading: tip.heading ?? null,
        distance_m: metrics.distanceM,
        duration_seconds: metrics.movingSeconds,
        activity_type: currentActivity.type,
      }).catch(() => undefined);
    };
    publish();
    const handle = setInterval(publish, 10_000);
    return () => {
      cancelled = true;
      clearInterval(handle);
      void cancelled;
    };
  }, [allowSpectators, watchers.length, currentActivity?.id, metrics?.distanceM, metrics?.movingSeconds]);

  // Fetch the rerun reference once on mount. If it fails (privacy revoked,
  // network), we just continue without it — the run is still valid.
  useEffect(() => {
    const ownerId = route.params.rerunOwnerId;
    const refId = route.params.rerunActivityId;
    if (!ownerId || !refId) {
      setRerunReference(null);
      return;
    }
    getPublicRoute(ownerId, refId)
      .then((ref) => {
        setReference(ref);
        setRerunReference({
          owner_id: ref.owner_id,
          owner_username: ref.owner_username,
          distance_m: ref.distance_m,
          duration_seconds: ref.duration_seconds,
          avg_pace_sec_km: ref.avg_pace_sec_km,
        });
      })
      .catch(() => {
        setReference(null);
        setRerunReference(null);
      });
  }, [route.params.rerunOwnerId, route.params.rerunActivityId, setRerunReference]);

  useEffect(() => {
    setVoiceEnabled(voiceState.current, voiceCuesEnabled);
    voiceState.current.language = language;
  }, [voiceCuesEnabled, language]);

  // Announce km-markers whenever the metrics tick crosses a new whole km.
  useEffect(() => {
    if (!metrics) return;
    maybeAnnounceKilometer(voiceState.current, {
      distanceM: metrics.distanceM,
      avgPaceSecKm: metrics.averagePaceSecKm,
    });
  }, [metrics?.distanceM, metrics?.averagePaceSecKm]);

  useEffect(() => {
    if (!trackingConsentGiven) return;
    // A type-param change must NOT restart while a run is recording/paused, or it discards the in-progress activity.
    if (!currentActivity || currentActivity.status === "finished") {
      start(route.params.type).catch(() => undefined);
      announceStart(voiceState.current);
    }
    const timer = setInterval(refreshMetrics, 1000);
    return () => clearInterval(timer);
  }, [currentActivity?.id, currentActivity?.status, refreshMetrics, route.params.type, start, trackingConsentGiven]);

  if (!trackingConsentGiven) {
    return (
      <SafeAreaView style={styles.consentSafe}>
        <View style={styles.consentBody}>
          <Chip kind="orange" size="sm">Datenschutz · Standort</Chip>
          <Text style={styles.consentTitle}>Standortdaten{"\n"}aufzeichnen?</Text>
          <Text style={styles.consentText}>
            Für diese Aktivität zeichnet die App deinen Standort fortlaufend auf, um Distanz, Pace und Routen-Polygone zu berechnen. Die Daten werden auf dem Server gespeichert und sind nur dir zugeordnet.
          </Text>
          <Text style={styles.consentText}>
            Du kannst deine Daten jederzeit unter „Profile → Datenschutz" exportieren oder dein Konto inkl. aller Routen löschen.
          </Text>
          <PrimaryButton onPress={() => setTrackingConsent(true)}>Einverstanden, Aufzeichnung starten →</PrimaryButton>
          <PrimaryButton variant="secondary" onPress={() => navigation.goBack()}>Abbrechen</PrimaryButton>
        </View>
      </SafeAreaView>
    );
  }

  const paused = currentActivity?.status === "paused";
  const isLoop = route.params.type === "jog" || route.params.type === "run";

  async function finishAndNavigate() {
    if (metrics) {
      announceFinish(voiceState.current, metrics.distanceM, metrics.movingSeconds, metrics.averagePaceSecKm);
    }
    // Stale-position cleanup so spectators see the run end immediately
    // instead of waiting for the 60s server-side TTL.
    clearPosition().catch(() => undefined);
    await finish();
    navigation.replace("PostActivitySummary");
  }

  function pauseAndAnnounce() {
    announcePause(voiceState.current);
    pause();
  }

  function resumeAndAnnounce() {
    announceResume(voiceState.current);
    resume();
  }

  return (
    <View style={styles.root}>
      <View style={styles.mapWrap}>
        <LiveTrackMap
          points={currentActivity?.points ?? []}
          referencePoints={
            plannedRoute?.polyline?.length
              ? plannedRoute.polyline.map((p) => ({ lat: p.lat, lng: p.lng }))
              : reference?.points
          }
          buddyPositions={groupMemberPositions
            .filter((b) => b.position.lat != null && b.position.lng != null)
            .map((b) => ({
              id: b.member.user_id,
              username: b.member.username,
              lat: b.position.lat as number,
              lng: b.position.lng as number,
            }))}
        />
      </View>

      <SafeAreaView style={styles.overlay} pointerEvents="box-none">
        <View style={styles.topRow} pointerEvents="box-none">
          <Pressable onPress={() => navigation.goBack()} style={styles.closeBtn}>
            <Text style={styles.closeGlyph}>←</Text>
          </Pressable>
          <View style={styles.topChipRow}>
            <View style={styles.liveChipWrap}>
              <HeartbeatDot color={PACE.orange} size={8} />
              <Chip kind="orange" size="sm">LIVE</Chip>
            </View>
            <Chip size="sm">{isLoop ? "Loop" : "Out & back"}</Chip>
            <Chip kind={isWeb ? "violet" : "ghost"} size="sm">{isWeb ? "Fake GPS" : metrics?.gpsQualityLabel ?? "GPS"}</Chip>
            {reference && (
              <Chip kind="violet" size="sm">vs @{reference.owner_username}</Chip>
            )}
            {plannedRoute && (
              <Chip kind="yellow" size="sm">▶ {plannedRoute.name}</Chip>
            )}
            {currentPhaseLabel && (
              <Chip kind="teal" size="sm">{currentPhaseLabel}</Chip>
            )}
            {allowSpectators && watchers.length > 0 && (
              <Chip kind="orange" size="sm">👁 {watchers.length}</Chip>
            )}
            {activeGroup && (
              <Chip kind="violet" size="sm">👥 {activeGroup.name}</Chip>
            )}
          </View>
        </View>

        {permissionDenied && (
          <View style={styles.permissionWrap} pointerEvents="box-none">
            <PermissionNotice onRetry={() => start(route.params.type)} />
          </View>
        )}

        <View style={{ flex: 1 }} pointerEvents="none" />

        <View style={styles.bottomCard}>
          <View style={styles.heroRow}>
            <View style={styles.heroBlock}>
              <View style={styles.kickerRow}>
                <Text style={styles.kicker}>{route.params.type.replace("_", " ")}</Text>
                {paused && <Chip kind="orange" size="sm">⏸ PAUSE</Chip>}
              </View>
              <Jersey size={72} color={paused ? PACE.textDim : PACE.text}>
                {formatDuration(metrics?.movingSeconds ?? 0)}
              </Jersey>
              <Text style={styles.heroLabel}>
                {paused ? "Bewegt (pausiert)" : "Bewegt"}
                {(metrics?.elapsedSeconds ?? 0) > (metrics?.movingSeconds ?? 0) &&
                  ` · ${formatDuration((metrics?.elapsedSeconds ?? 0) - (metrics?.movingSeconds ?? 0))} pausiert`}
              </Text>
            </View>
            {!permissionDenied && !backgroundEnabled && (
              <Chip kind="ghost" size="sm">FG only</Chip>
            )}
          </View>

          <View style={styles.statsRow}>
            <StatCell label="km" value={formatDistance(metrics?.distanceM ?? 0)} />
            <StatCell label="pace" value={formatPace(metrics?.currentPaceSecKm ?? 0)} />
            <StatCell label="Ø pace" value={formatPace(metrics?.averagePaceSecKm ?? 0)} />
          </View>

          {debugMode && (
            <Text style={styles.debug}>
              points {currentActivity?.points.length ?? 0} · max {(metrics?.maxSpeedKmh ?? 0).toFixed(1)} km/h · state {currentActivity?.status ?? "idle"}
            </Text>
          )}

          <View style={styles.actions}>
            <PrimaryButton variant="secondary" onPress={paused ? resumeAndAnnounce : pauseAndAnnounce}>
              {paused ? "Fortsetzen" : "Pause"}
            </PrimaryButton>
            <PrimaryButton variant="danger" onPress={finishAndNavigate}>Zum Stopp halten</PrimaryButton>
          </View>
        </View>
      </SafeAreaView>
    </View>
  );
}

function StatCell({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.statCell}>
      <Jersey size={22}>{value}</Jersey>
      <Text style={styles.statLabel}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  consentSafe: { flex: 1, backgroundColor: PACE.bg },
  consentBody: { flex: 1, padding: 24, justifyContent: "center", gap: 16 },
  consentTitle: {
    color: PACE.text,
    fontFamily: FONTS.displayBlackItalic,
    fontSize: 38,
    lineHeight: 42,
    letterSpacing: -1.3,
  },
  consentText: {
    color: PACE.textDim,
    fontFamily: FONTS.display,
    fontSize: 14,
    lineHeight: 22,
  },
  root: { flex: 1, backgroundColor: PACE.bg },
  mapWrap: { ...StyleSheet.absoluteFillObject },
  overlay: { ...StyleSheet.absoluteFillObject, padding: 14, flexDirection: "column" },

  topRow: { flexDirection: "row", gap: 8, alignItems: "center", marginTop: 4 },
  topChipRow: { flexDirection: "row", gap: 6, flex: 1, justifyContent: "center" },
  liveChipWrap: { flexDirection: "row", alignItems: "center", gap: 6 },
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
  closeGlyph: {
    color: PACE.text,
    fontFamily: FONTS.displayBlack,
    fontSize: 18,
  },
  permissionWrap: { marginTop: 12 },

  bottomCard: {
    backgroundColor: PACE.bg,
    borderColor: PACE.borderHi,
    borderWidth: 1,
    borderRadius: 20,
    padding: 18,
    gap: 14,
    shadowColor: "#000",
    shadowOpacity: 0.5,
    shadowOffset: { width: 0, height: -6 },
    shadowRadius: 18,
    elevation: 12,
  },
  heroRow: { flexDirection: "row", alignItems: "flex-start", justifyContent: "space-between", gap: 12 },
  heroBlock: { flex: 1, gap: 2 },
  kickerRow: { flexDirection: "row", alignItems: "center", gap: 8 },
  kicker: {
    color: PACE.textDim,
    fontFamily: FONTS.monoBold,
    fontSize: 11,
    letterSpacing: 1,
    textTransform: "uppercase",
  },
  heroLabel: {
    color: PACE.textFaint,
    fontFamily: FONTS.monoBold,
    fontSize: 10,
    letterSpacing: 1,
    textTransform: "uppercase",
    marginTop: 2,
  },

  statsRow: { flexDirection: "row", gap: 8 },
  statCell: {
    flex: 1,
    backgroundColor: PACE.bg,
    borderColor: PACE.border,
    borderWidth: 1,
    borderRadius: 16,
    padding: 12,
  },
  statLabel: {
    color: PACE.textFaint,
    fontFamily: FONTS.monoBold,
    fontSize: 10,
    letterSpacing: 1,
    textTransform: "uppercase",
    marginTop: 4,
  },

  debug: { color: PACE.textDim, fontFamily: FONTS.mono, fontSize: 10 },
  actions: { flexDirection: "row", gap: 10 },
});
