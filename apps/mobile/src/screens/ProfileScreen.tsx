import type { NativeStackScreenProps } from "@react-navigation/native-stack";
import { useCallback, useEffect, useState } from "react";
import { Image, Pressable, RefreshControl, SafeAreaView, ScrollView, StyleSheet, Text, View } from "react-native";
import { RouteThumb } from "../components/RouteThumb";
import { Avatar } from "../components/paceline/Avatar";
import { Card } from "../components/paceline/Card";
import { Chip } from "../components/paceline/Chip";
import { Jersey } from "../components/paceline/Jersey";
import type { RootStackParamList } from "../navigation/AppNavigator";
import { getFitnessOverview } from "../services/fitnessApi";
import { getRoute, listRoutes, type RouteListItem } from "../services/routesApi";
import { getUserStats } from "../services/userStatsApi";
import { useUserStore } from "../store/userStore";
import type { FitnessOverview } from "../types/fitness";
import type { UserStats } from "../types/userStats";
import { FONTS, PACE } from "../theme/paceline";
import { formatDistance } from "../utils/distance";
import { formatDuration } from "../utils/time";

type Props = NativeStackScreenProps<RootStackParamList, "Profile">;

// Own identity screen: hero with avatar/name/stats + a preview of your OWN
// recent runs (full run history lives in the Routes screen). Settings are
// NOT here — small ⚙ icon top-right routes to the dedicated Settings screen.
// Edit-profile fields (display name, password, fitness profile, GDPR, danger
// zone etc.) live in EditProfileScreen, reachable via the "EDIT PROFILE"
// pill below the stat tiles.
export function ProfileScreen({ navigation }: Props) {
  const authUser = useUserStore((s) => s.authUser);
  const avatarUrl = authUser?.avatar_url ?? null;
  const username = authUser?.username ?? "runner";
  const displayName = authUser?.display_name ?? username;
  const initials = displayName.slice(0, 2).toUpperCase();

  const [stats, setStats] = useState<UserStats | null>(null);
  const [fitness, setFitness] = useState<FitnessOverview | null>(null);
  const [activities, setActivities] = useState<RouteListItem[]>([]);
  const [thumbCache, setThumbCache] = useState<Record<string, Array<{ lat: number; lng: number }>>>({});
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async () => {
    try {
      const [s, f, acts] = await Promise.all([
        getUserStats().catch(() => null),
        getFitnessOverview().catch(() => null),
        listRoutes(15, 0).catch(() => [] as RouteListItem[]),
      ]);
      setStats(s);
      setFitness(f);
      setActivities(acts);
    } catch {
      // ignore — partial state is fine
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  // Lazy-fetch GPS points per activity to draw the polyline thumbnail.
  // Cached by activity id so re-renders don't re-fetch.
  useEffect(() => {
    let cancelled = false;
    (async () => {
      for (const act of activities) {
        if (thumbCache[act.id]) continue;
        try {
          const route = await getRoute(act.id);
          if (cancelled) return;
          const pts = route.points.map((p) => ({ lat: p.lat, lng: p.lng }));
          setThumbCache((cur) => ({ ...cur, [act.id]: pts }));
        } catch {
          // skip; row falls back to placeholder glyph
        }
      }
    })();
    return () => { cancelled = true; };
    // thumbCache deliberately omitted from deps — we don't want to refetch
    // when it changes by our own writes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activities]);

  async function onRefresh() {
    setRefreshing(true);
    await load();
    setRefreshing(false);
  }

  return (
    <SafeAreaView style={styles.safe}>
      <ScrollView
        contentContainerStyle={styles.content}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={PACE.orange} colors={[PACE.orange]} />}
      >
        {/* Header row: back + gear */}
        <View style={styles.headerRow}>
          <Pressable onPress={() => navigation.goBack()} style={styles.iconBtn}>
            <Text style={styles.iconGlyph}>←</Text>
          </Pressable>
          <Pressable onPress={() => navigation.navigate("Settings")} style={styles.iconBtn} hitSlop={10}>
            <Text style={styles.iconGlyph}>⚙</Text>
          </Pressable>
        </View>

        {/* Hero */}
        <Card variant="hero">
          <View style={styles.heroRow}>
            {avatarUrl ? (
              <Image source={{ uri: avatarUrl }} style={styles.heroAvatarImage} />
            ) : (
              <Avatar initials={initials} color={PACE.orange} size={68} dark />
            )}
            <View style={{ flex: 1, gap: 2 }}>
              <Text style={styles.heroKicker}>@{username}</Text>
              <Text style={styles.heroName}>{displayName}</Text>
              {authUser?.bio ? (
                <Text style={styles.heroBio} numberOfLines={3}>{authUser.bio}</Text>
              ) : null}
              {authUser?.team_color && (
                <View style={{ marginTop: 4, alignSelf: "flex-start" }}>
                  <Chip
                    kind={(authUser.team_color === "orange" ? "orange" :
                          authUser.team_color === "teal" ? "teal" :
                          authUser.team_color === "violet" ? "violet" :
                          "yellow") as "orange" | "teal" | "violet" | "yellow"}
                    size="sm"
                  >
                    Team {authUser.team_color}
                  </Chip>
                </View>
              )}
            </View>
          </View>
          <View style={styles.heroTiles}>
            <View style={styles.heroTile}>
              <Jersey size={22} color={PACE.orange}>{stats ? String(stats.current_cells_held) : "—"}</Jersey>
              <Text style={styles.heroTileLabel}>BLOCKS HELD</Text>
            </View>
            <View style={styles.heroTile}>
              <Jersey size={22} color={PACE.text}>{stats ? String(stats.weekly_points) : "—"}</Jersey>
              <Text style={styles.heroTileLabel}>PTS · 7D</Text>
            </View>
            <View style={styles.heroTile}>
              <Jersey size={22} color={PACE.teal}>{stats?.current_weekly_rank ? `#${stats.current_weekly_rank}` : "—"}</Jersey>
              <Text style={styles.heroTileLabel}>WEEKLY</Text>
            </View>
          </View>

          {fitness?.weekly_progress?.distance_goal_m ? (
            <View style={styles.weeklyGoal}>
              <Text style={styles.heroTileLabel}>WEEKLY GOAL</Text>
              <View style={styles.progressTrack}>
                <View
                  style={[
                    styles.progressFill,
                    {
                      width: `${Math.min(100, Math.round((fitness.weekly_progress.distance_m / fitness.weekly_progress.distance_goal_m) * 100))}%`,
                    },
                  ]}
                />
              </View>
              <Text style={styles.progressLabel}>
                {(fitness.weekly_progress.distance_m / 1000).toFixed(1)} / {(fitness.weekly_progress.distance_goal_m / 1000).toFixed(0)} km
              </Text>
            </View>
          ) : null}

          <View style={styles.heroActions}>
            <Pressable onPress={() => navigation.navigate("EditProfile")} style={styles.editBtn}>
              <Text style={styles.editBtnLabel}>PROFIL BEARBEITEN</Text>
            </Pressable>
            <Pressable onPress={() => navigation.navigate("TrophyRoom")} style={styles.editBtn}>
              <Text style={styles.editBtnLabel}>TROPHIES →</Text>
            </Pressable>
          </View>
        </Card>

        {/* My activities feed */}
        <View style={styles.feedHeader}>
          <Text style={styles.section}>Letzte Runs</Text>
          <Pressable onPress={() => navigation.navigate("Routes")} hitSlop={10}>
            <Text style={styles.seeAll}>Alle ansehen →</Text>
          </Pressable>
        </View>

        {activities.length === 0 && (
          <Text style={styles.empty}>No runs yet, start one from Home.</Text>
        )}

        {activities.map((act) => (
          <Pressable
            key={act.id}
            onPress={() => navigation.navigate("RouteDetail", { activityId: act.id })}
            style={styles.feedRow}
          >
            <RouteThumb points={thumbCache[act.id]} />
            <View style={{ flex: 1, gap: 2 }}>
              <Text style={styles.feedTitle}>
                {(act.type ?? "run").replace("_", " ")} · {formatDate(act.started_at)}
              </Text>
              <Text style={styles.feedMeta}>
                {formatDistance(act.distance_m)} · {formatDuration(act.duration_seconds)} · {act.avg_speed_kmh.toFixed(1)} km/h
              </Text>
              <Text style={[styles.feedStatus, act.analysis_status === "valid_capture" && { color: PACE.orange }]}>
                {statusLabel(act.analysis_status)}
              </Text>
            </View>
          </Pressable>
        ))}
      </ScrollView>
    </SafeAreaView>
  );
}

// Tiny SVG polyline thumbnail. Normalises the activity's points into a
// 80x52 box so every row has the same footprint regardless of run length.
function formatDate(iso: string | null): string {
  if (!iso) return "—";
  const d = new Date(iso);
  return `${d.toLocaleDateString()} ${d.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}`;
}

function statusLabel(status: string): string {
  switch (status) {
    case "valid_capture": return "EROBERT";
    case "valid_activity_no_capture": return "Gültig · kein Loop";
    case "invalid_for_capture": return "Erfasst · nicht wertbar";
    case "error": return "Fehler";
    default: return status;
  }
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: PACE.bg },
  content: { padding: 18, paddingBottom: 32, gap: 14 },
  headerRow: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  iconBtn: {
    width: 38, height: 38, borderRadius: 14,
    backgroundColor: PACE.surface,
    borderColor: PACE.border, borderWidth: 1,
    alignItems: "center", justifyContent: "center",
  },
  iconGlyph: { color: PACE.text, fontSize: 18 },

  heroRow: { flexDirection: "row", alignItems: "center", gap: 14 },
  heroAvatarImage: {
    width: 68, height: 68, borderRadius: 34,
    borderColor: PACE.border, borderWidth: 1,
    backgroundColor: PACE.surface2,
  },
  heroKicker: { color: PACE.textFaint, fontFamily: FONTS.monoBold, fontSize: 10, letterSpacing: 0.8 },
  heroName: {
    color: PACE.text, fontFamily: FONTS.displayBlackItalic,
    fontSize: 26, letterSpacing: -0.6, lineHeight: 30,
  },
  heroBio: { color: PACE.textDim, fontFamily: FONTS.display, fontSize: 12, lineHeight: 16 },

  heroTiles: { flexDirection: "row", gap: 8 },
  heroTile: {
    flex: 1, backgroundColor: PACE.bg,
    borderColor: PACE.border, borderWidth: 1,
    borderRadius: 14, paddingVertical: 10, paddingHorizontal: 10,
  },
  heroTileLabel: {
    color: PACE.textFaint, fontFamily: FONTS.monoBold,
    fontSize: 9, letterSpacing: 0.8, marginTop: 4,
  },

  weeklyGoal: { gap: 4 },
  progressTrack: { height: 6, borderRadius: 3, backgroundColor: PACE.bg, overflow: "hidden" },
  progressFill: { height: 6, backgroundColor: PACE.orange, borderRadius: 3 },
  progressLabel: { color: PACE.textDim, fontFamily: FONTS.monoBold, fontSize: 10, letterSpacing: 0.6 },

  heroActions: { flexDirection: "row", gap: 8, marginTop: 6 },
  editBtn: {
    flexGrow: 1, flexBasis: 0,
    paddingHorizontal: 12, paddingVertical: 10,
    borderRadius: 14,
    borderWidth: 1, borderColor: PACE.border,
    backgroundColor: PACE.bg,
    alignItems: "center",
  },
  editBtnLabel: { color: PACE.text, fontFamily: FONTS.monoBold, fontSize: 11, letterSpacing: 0.8 },

  feedHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "baseline",
    marginTop: 8,
  },
  section: {
    color: PACE.textDim,
    fontFamily: FONTS.monoBold,
    fontSize: 11,
    letterSpacing: 1.4,
    textTransform: "uppercase",
  },
  seeAll: {
    color: PACE.textFaint,
    fontFamily: FONTS.monoBold,
    fontSize: 10,
    letterSpacing: 0.7,
    textTransform: "uppercase",
  },
  empty: { color: PACE.textFaint, fontFamily: FONTS.display, fontSize: 13 },

  feedRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingVertical: 10,
    paddingHorizontal: 12,
    backgroundColor: PACE.surface,
    borderColor: PACE.border, borderWidth: 1,
    borderRadius: 16,
  },
  feedTitle: {
    color: PACE.text, fontFamily: FONTS.displaySemiBold, fontSize: 13,
    textTransform: "capitalize",
  },
  feedMeta: {
    color: PACE.textDim, fontFamily: FONTS.mono,
    fontSize: 11, letterSpacing: 0.3,
  },
  feedStatus: {
    color: PACE.textFaint,
    fontFamily: FONTS.monoBold,
    fontSize: 9, letterSpacing: 0.6,
    marginTop: 2,
  },
});
