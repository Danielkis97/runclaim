import type { NativeStackScreenProps } from "@react-navigation/native-stack";
import { useEffect, useState } from "react";
import { Image, Pressable, SafeAreaView, ScrollView, StyleSheet, Text, View } from "react-native";
import { ActivityModesHelp } from "../components/ActivityModesHelp";
import { ActivityTile } from "../components/paceline/ActivityTile";
import { Avatar } from "../components/paceline/Avatar";
import { Card } from "../components/paceline/Card";
import { Chip } from "../components/paceline/Chip";
import { Jersey } from "../components/paceline/Jersey";
import { PaceMark } from "../components/paceline/PaceMark";
import { PaceTabBar } from "../components/paceline/PaceTabBar";
import { StreakFire } from "../components/paceline/StreakFire";
import { QuickAction } from "../components/QuickAction";
import { StatCell } from "../components/StatCell";
import { PrimaryButton } from "../components/PrimaryButton";
import type { RootStackParamList } from "../navigation/AppNavigator";
import { getActivities } from "../services/activityStorage";
import { getFitnessOverview } from "../services/fitnessApi";
import { getInbox } from "../services/inboxApi";
import { getUserStats } from "../services/userStatsApi";
import { useActivityStore } from "../store/activityStore";
import { useUserStore } from "../store/userStore";
import type { LocalActivity, ActivityType } from "../types/activity";
import type { FitnessOverview } from "../types/fitness";
import type { UserStats } from "../types/userStats";
import { FONTS, PACE, SHADOW_ORANGE_SOFT } from "../theme/paceline";
import { formatDistance } from "../utils/distance";
import { formatDuration } from "../utils/time";

type Props = NativeStackScreenProps<RootStackParamList, "Home">;

type Pick = ActivityType | "free";

export function HomeScreen({ navigation }: Props) {
  const [lastActivity, setLastActivity] = useState<LocalActivity | null>(null);
  const [stats, setStats] = useState<UserStats | null>(null);
  const [statsError, setStatsError] = useState(false);
  const [activityPick, setActivityPick] = useState<Pick>("jog");
  const [modesHelpOpen, setModesHelpOpen] = useState(false);
  const [fitness, setFitness] = useState<FitnessOverview | null>(null);
  const [unreadCount, setUnreadCount] = useState(0);
  const [finishing, setFinishing] = useState(false);
  const authUser = useUserStore((state) => state.authUser);
  const { currentActivity, recover, discardRecovered, finish } = useActivityStore();

  useEffect(() => {
    const unsubscribe = navigation.addListener("focus", () => {
      getInbox(10).then((inbox) => setUnreadCount(inbox.unread)).catch(() => setUnreadCount(0));
      getActivities().then((activities) => setLastActivity(activities[0] ?? null));
      recover();
      getUserStats().then((next) => {
        setStats(next);
        setStatsError(false);
      }).catch(() => setStatsError(true));
      getFitnessOverview().then(setFitness).catch(() => setFitness(null));
    });
    return unsubscribe;
  }, [navigation, recover]);

  const username = authUser?.username ?? "runner";
  const displayName = authUser?.display_name ?? username;
  const initials = displayName.slice(0, 2).toUpperCase();
  const avatarUrl = authUser?.avatar_url ?? null;
  const liveActive = Boolean(currentActivity && currentActivity.status !== "finished");

  function startRun() {
    if (activityPick === "free") {
      navigation.navigate("ActivityType");
      return;
    }
    navigation.navigate("LiveActivity", { type: activityPick });
  }

  function handleTab(tab: "home" | "map" | "run" | "board" | "me") {
    switch (tab) {
      case "home": return;
      case "map": navigation.navigate("TerritoryMap"); return;
      case "run": navigation.navigate("ActivityType"); return;
      case "board": navigation.navigate("Leaderboards"); return;
      case "me": navigation.navigate("Profile"); return;
    }
  }

  return (
    <SafeAreaView style={styles.safe}>
      <ScrollView style={styles.scroll} contentContainerStyle={styles.content}>
        {/* Header */}
        <View style={styles.headerRow}>
          <Pressable style={styles.headerLeft} onPress={() => navigation.navigate("Profile")}>
            {avatarUrl ? (
              <Image source={{ uri: avatarUrl }} style={styles.avatarImage} />
            ) : (
              <Avatar initials={initials} color={PACE.orange} size={36} dark />
            )}
            <View>
              <Text style={styles.greeting}>{getGreeting()}</Text>
              <Text style={styles.name}>{displayName}</Text>
            </View>
          </Pressable>
          <View style={styles.headerRight}>
            <Pressable style={styles.iconBtn} onPress={() => navigation.navigate("Inbox")}>
              <Text style={styles.iconGlyph}>⚐</Text>
              {unreadCount > 0 && (
                <View style={styles.inboxBadge}>
                  <Text style={styles.inboxBadgeText}>{unreadCount > 9 ? "9+" : unreadCount}</Text>
                </View>
              )}
            </Pressable>
            <Pressable style={styles.iconBtn} onPress={() => navigation.navigate("Settings")}>
              <Text style={styles.iconGlyph}>≡</Text>
            </Pressable>
          </View>
        </View>

        {/* Hero stat card (new variant with radial-glow overlay) */}
        <Card variant="hero">
          <View style={styles.heroChips}>
            <Chip kind="orange" size="sm">Turf gehalten</Chip>
            {liveActive && <Chip kind="ghost" size="sm">● Live</Chip>}
          </View>
          <View style={styles.heroNumbers}>
            <Jersey size={84} color={PACE.orange}>
              {stats ? stats.current_cells_held : 0}
            </Jersey>
            <View style={styles.heroSide}>
              <Text style={styles.heroLabel}>Blocks</Text>
              <Text style={styles.heroSub}>
                {stats ? `${stats.protected_cells} geschützt` : "—"}
              </Text>
            </View>
            <View style={styles.heroGain}>
              <Text style={styles.gainNumber}>
                {stats?.current_weekly_rank ? `#${stats.current_weekly_rank}` : "—"}
              </Text>
              <Text style={styles.heroSub}>Wochen-Rang</Text>
            </View>
          </View>
          {fitness && (
            <View style={styles.streakRow}>
              {fitness.streak.current_days > 0 ? (
                <StreakFire size={22} />
              ) : (
                <Text style={styles.fire}>🔥</Text>
              )}
              <View style={{ flex: 1 }}>
                <Text style={styles.streakTitle}>
                  {fitness.streak.current_days > 0
                    ? `${fitness.streak.current_days}-Tage-Streak`
                    : "Noch kein Streak"}
                </Text>
                <Text style={styles.streakSub}>
                  {fitness.streak.grace_available
                    ? "🛡 Grace verfügbar"
                    : fitness.streak.grace_used_month
                      ? `🛡 Grace ${fitness.streak.grace_used_month}`
                      : "Bleib dran"}
                </Text>
              </View>
              <Chip kind={fitness.streak.current_days > 0 ? "teal" : "ghost"} size="sm">
                {fitness.streak.current_days > 0 ? "Aktiv" : "Ruht"}
              </Chip>
            </View>
          )}
        </Card>

        {/* Active activity */}
        {liveActive && currentActivity && (
          <Card title="Aktiver Run">
            <Text style={styles.cardBody}>Fortsetzen, beenden oder die lokale Session verwerfen.</Text>
            <PrimaryButton variant="primary" onPress={() => navigation.navigate("LiveActivity", { type: currentActivity.type })}>Fortsetzen →</PrimaryButton>
            <PrimaryButton variant="secondary" disabled={finishing} onPress={async () => {
              if (finishing) return;  // guard against a double-tap finishing twice
              setFinishing(true);
              try { await finish(); navigation.navigate("PostActivitySummary"); }
              finally { setFinishing(false); }
            }}>Beenden</PrimaryButton>
            <PrimaryButton variant="danger" onPress={discardRecovered}>Verwerfen</PrimaryButton>
          </Card>
        )}

        {/* Activity type picker */}
        <View>
          <View style={styles.sectionRow}>
            <Text style={styles.section}>Dein Run heute</Text>
            <Pressable onPress={() => setModesHelpOpen(true)} hitSlop={12} style={styles.helpBtn}>
              <Text style={styles.helpGlyph}>?</Text>
            </Pressable>
          </View>
          <View style={styles.tiles}>
            <ActivityTile kind="loop" label="Loop" sub="Turf erobern" active={activityPick === "jog"} onPress={() => setActivityPick("jog")} />
            <ActivityTile kind="back" label="Walk" sub="Streak + km" active={activityPick === "walk"} onPress={() => setActivityPick("walk")} />
            <ActivityTile kind="free" label="Free" sub="Später wählen" active={activityPick === "free"} onPress={() => setActivityPick("free")} />
          </View>
        </View>

        {/* Start button */}
        <Pressable
          onPress={startRun}
          style={({ pressed }) => [styles.startBtn, SHADOW_ORANGE_SOFT, pressed && styles.startBtnPressed]}
        >
          <Text style={styles.startBtnLabel}>Run starten</Text>
          <Text style={styles.startBtnArrow}>→</Text>
        </Pressable>
        <View style={styles.metaRow}>
          <Text style={styles.metaLabel}>High-Acc GPS</Text>
          <Text style={styles.metaDot}>·</Text>
          <Text style={styles.metaLabel}>12 h Decay</Text>
        </View>

        {/* Stats grid */}
        {stats && (
          <View style={styles.statsGrid}>
            <StatCell label="Wochen-Pts" value={String(stats.weekly_points)} accent={PACE.text} />
            <StatCell label="Geschützt" value={String(stats.protected_cells)} accent={PACE.teal} />
            <StatCell label="Angreifbar" value={String(stats.vulnerable_cells)} accent={PACE.yellow} />
            <StatCell label="Verfallen" value={String(stats.decayed_cells)} accent={PACE.pink} />
          </View>
        )}
        {statsError && (
          <Text style={styles.muted}>Stats gerade offline. Zeige deinen lokalen Verlauf.</Text>
        )}

        {/* Recent runs */}
        <View>
          <View style={styles.sectionRow}>
            <Text style={styles.section}>Letzte Runs</Text>
            <Pressable onPress={() => navigation.navigate("Routes")} hitSlop={12}>
              <Text style={styles.seeAll}>Alle ansehen →</Text>
            </Pressable>
          </View>
          {lastActivity ? (
            <View style={styles.recentRow}>
              <View style={styles.recentIcon}>
                <PaceMark size={26} fg={PACE.surface2} bg={PACE.orange} />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.recentTitle}>{lastActivity.type.replace("_", " ")}</Text>
                <Text style={styles.recentSub}>
                  {formatDistance(lastActivity.distance_m)} · {formatDuration(lastActivity.duration_seconds)}
                </Text>
              </View>
              <Jersey size={20} color={PACE.orange}>
                +{lastActivity.distance_m > 0 ? Math.round(lastActivity.distance_m / 50) : 0}
              </Jersey>
            </View>
          ) : (
            <Text style={styles.muted}>Noch keine Runs. Hol dir deinen ersten Block.</Text>
          )}
        </View>

        {/* Secondary nav row (most-used screens not on the tab bar) */}
        <View style={styles.quickGrid}>
          <QuickAction label="Stats" emoji="📊" onPress={() => navigation.navigate("Stats")} />
          <QuickAction label="Trophäen" emoji="🏆" onPress={() => navigation.navigate("TrophyRoom")} />
          <QuickAction label="Planer" emoji="📅" onPress={() => navigation.navigate("Planner")} />
          <QuickAction label="Freunde" emoji="👥" onPress={() => navigation.navigate("Friends")} />
        </View>
      </ScrollView>
      <PaceTabBar active="home" onSelect={handleTab} />
      <ActivityModesHelp visible={modesHelpOpen} onClose={() => setModesHelpOpen(false)} />
    </SafeAreaView>
  );
}

function getGreeting(): string {
  const h = new Date().getHours();
  if (h < 5) return "GUTE NACHT";
  if (h < 11) return "GUTEN MORGEN";
  if (h < 17) return "GUTEN TAG";
  return "GUTEN ABEND";
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: PACE.bg },
  scroll: { flex: 1 },
  content: { padding: 18, paddingBottom: 24, gap: 16, flexGrow: 1 },
  headerRow: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  headerLeft: { flexDirection: "row", alignItems: "center", gap: 10 },
  avatarImage: {
    width: 36, height: 36, borderRadius: 18,
    backgroundColor: PACE.surface2,
    borderColor: PACE.border, borderWidth: 1,
  },
  greeting: {
    color: PACE.textFaint,
    fontFamily: FONTS.monoBold,
    fontSize: 10,
    letterSpacing: 1.2,
    textTransform: "uppercase",
  },
  name: { color: PACE.text, fontFamily: FONTS.displayBold, fontSize: 18 },
  headerRight: { flexDirection: "row", gap: 8 },
  iconBtn: {
    width: 38, height: 38, borderRadius: 14,
    backgroundColor: PACE.surface,
    borderColor: PACE.border, borderWidth: 1,
    alignItems: "center", justifyContent: "center",
  },
  iconGlyph: { color: PACE.text, fontSize: 18 },
  inboxBadge: {
    position: "absolute",
    top: -4,
    right: -4,
    minWidth: 18,
    height: 18,
    borderRadius: 13,
    backgroundColor: PACE.orange,
    borderColor: PACE.bg,
    borderWidth: 1.5,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 4,
  },
  inboxBadgeText: { color: "#0B0D12", fontFamily: FONTS.monoBold, fontSize: 10 },

  heroChips: { flexDirection: "row", gap: 6 },
  heroNumbers: { flexDirection: "row", alignItems: "flex-end", gap: 12 },
  heroSide: { paddingBottom: 8 },
  heroLabel: {
    color: PACE.textFaint,
    fontFamily: FONTS.monoBold,
    fontSize: 10,
    letterSpacing: 1,
    textTransform: "uppercase",
  },
  heroSub: { color: PACE.textDim, fontFamily: FONTS.mono, fontSize: 10, letterSpacing: 0.5, marginTop: 2, textTransform: "uppercase" },
  heroGain: { marginLeft: "auto", alignItems: "flex-end", paddingBottom: 6 },
  gainNumber: {
    color: PACE.teal,
    fontFamily: FONTS.displayBlackItalic,
    fontSize: 26,
  },
  streakRow: {
    flexDirection: "row", alignItems: "center", gap: 12,
    backgroundColor: PACE.bg,
    borderRadius: 14,
    paddingVertical: 10, paddingHorizontal: 12,
  },
  fire: { fontSize: 18 },
  streakTitle: { color: PACE.text, fontFamily: FONTS.displaySemiBold, fontSize: 14 },
  streakSub: {
    color: PACE.textDim,
    fontFamily: FONTS.monoBold,
    fontSize: 10,
    letterSpacing: 0.5,
    textTransform: "uppercase",
    marginTop: 2,
  },

  section: {
    color: PACE.textDim,
    fontFamily: FONTS.monoBold,
    fontSize: 11,
    letterSpacing: 1.4,
    textTransform: "uppercase",
  },
  sectionRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginBottom: 8 },
  seeAll: {
    color: PACE.textFaint,
    fontFamily: FONTS.monoBold,
    fontSize: 10,
    letterSpacing: 0.7,
    textTransform: "uppercase",
  },
  helpBtn: {
    width: 22, height: 22, borderRadius: 15,
    backgroundColor: PACE.surface, borderColor: PACE.border, borderWidth: 1,
    alignItems: "center", justifyContent: "center",
  },
  helpGlyph: { color: PACE.textDim, fontFamily: FONTS.displayBlack, fontSize: 12, lineHeight: 14 },
  tiles: { flexDirection: "row", gap: 8 },

  startBtn: {
    backgroundColor: PACE.orange,
    borderRadius: 14,
    paddingVertical: 17,
    paddingHorizontal: 22,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  startBtnPressed: { opacity: 0.85 },
  startBtnLabel: {
    color: "#0B0D12",
    fontFamily: FONTS.displayBlackItalic,
    fontSize: 18,
    letterSpacing: -0.3,
    textTransform: "uppercase",
  },
  startBtnArrow: {
    color: "#0B0D12",
    fontFamily: FONTS.displayBlackItalic,
    fontSize: 22,
  },

  metaRow: { flexDirection: "row", justifyContent: "center", gap: 8 },
  metaLabel: {
    color: PACE.textFaint,
    fontFamily: FONTS.mono,
    fontSize: 10,
    letterSpacing: 1,
    textTransform: "uppercase",
  },
  metaDot: { color: PACE.textFaint, fontSize: 10 },

  statsGrid: { flexDirection: "row", flexWrap: "wrap", gap: 8 },

  cardBody: { color: PACE.textDim, fontFamily: FONTS.display, fontSize: 13 },

  recentRow: {
    flexDirection: "row", alignItems: "center", gap: 12,
    paddingVertical: 10,
    backgroundColor: PACE.surface,
    borderColor: PACE.border, borderWidth: 1,
    borderRadius: 16,
    paddingHorizontal: 14,
  },
  recentIcon: {
    width: 40, height: 40, borderRadius: 14,
    backgroundColor: PACE.bg,
    borderColor: PACE.border, borderWidth: 1,
    alignItems: "center", justifyContent: "center",
  },
  recentTitle: { color: PACE.text, fontFamily: FONTS.displaySemiBold, fontSize: 14, textTransform: "capitalize" },
  recentSub: {
    color: PACE.textDim,
    fontFamily: FONTS.monoBold,
    fontSize: 10,
    letterSpacing: 0.5,
    textTransform: "uppercase",
    marginTop: 2,
  },
  muted: { color: PACE.textDim, fontFamily: FONTS.display, fontSize: 13 },

  quickGrid: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
});
