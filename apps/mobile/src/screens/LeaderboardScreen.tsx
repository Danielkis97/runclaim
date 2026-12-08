import { useNavigation } from "@react-navigation/native";
import type { NativeStackNavigationProp } from "@react-navigation/native-stack";
import { useCallback, useEffect, useState } from "react";
import { Pressable, RefreshControl, SafeAreaView, ScrollView, StyleSheet, Text, View } from "react-native";
import { ErrorState } from "../components/ErrorState";
import type { RootStackParamList } from "../navigation/AppNavigator";
import { Chip } from "../components/paceline/Chip";
import { Jersey } from "../components/paceline/Jersey";
import { SkeletonLeaderboardRow } from "../components/Skeleton";
import { getLeaderboard, type LeaderboardScope } from "../services/leaderboardApi";
import { isCurrentUserEntry, leaderboardEmptyState, leaderboardFailureMessage, leaderboardLabel } from "../services/leaderboardFormatter";
import { formatPoints } from "../services/pointsFormatter";
import { formatDistance } from "../utils/distance";
import type { LeaderboardKind, LeaderboardResponse } from "../types/leaderboard";
import { useUserStore } from "../store/userStore";
import { FONTS, PACE } from "../theme/paceline";

const KINDS: LeaderboardKind[] = ["daily", "weekly", "monthly", "walking", "running"];

export function LeaderboardScreen() {
  const [kind, setKind] = useState<LeaderboardKind>("weekly");
  const [scope, setScope] = useState<LeaderboardScope>("global");
  const [data, setData] = useState<LeaderboardResponse | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const authUser = useUserStore((state) => state.authUser);
  const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>();

  const loadBoard = useCallback(async (forKind: LeaderboardKind, forScope: LeaderboardScope) => {
    setError(null);
    try {
      const next = await getLeaderboard(forKind, forScope);
      setData(next);
    } catch {
      setError(leaderboardFailureMessage());
    }
  }, []);

  useEffect(() => {
    loadBoard(kind, scope);
  }, [kind, scope, loadBoard]);

  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    await loadBoard(kind, scope);
    setRefreshing(false);
  }, [kind, scope, loadBoard]);

  const empty = data ? leaderboardEmptyState(data.entries.length) : null;

  return (
    <SafeAreaView style={styles.safe}>
      <ScrollView
        contentContainerStyle={styles.content}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={PACE.orange} colors={[PACE.orange]} />}
      >
        <Chip kind="ghost">Paceline</Chip>
        <Text style={styles.title}>Das <Text style={styles.titleAccent}>Board</Text>.</Text>

        <View style={styles.ctaRow}>
          <Pressable onPress={() => navigation.navigate("TeamLeaderboard")} style={[styles.regionsCta, styles.ctaHalf]}>
            <Text style={styles.regionsCtaKicker}>TEAMS</Text>
            <Text style={styles.regionsCtaTitle}>Team vs Team</Text>
            <Text style={styles.regionsCtaSubtitle}>4 Farben · Zellen/km</Text>
          </Pressable>
          <Pressable onPress={() => navigation.navigate("RegionsLeaderboard")} style={[styles.regionsCta, styles.ctaHalf]}>
            <Text style={styles.regionsCtaKicker}>REGIONEN</Text>
            <Text style={styles.regionsCtaTitle}>Region vs Region</Text>
            <Text style={styles.regionsCtaSubtitle}>Bundesland-Ranking</Text>
          </Pressable>
        </View>
        <Pressable onPress={() => navigation.navigate("BundeslandBattle")} style={styles.regionsCta}>
          <Text style={styles.regionsCtaKicker}>BUNDESLAND-BATTLE</Text>
          <Text style={styles.regionsCtaTitle}>Bundesland vs Bundesland →</Text>
          <Text style={styles.regionsCtaSubtitle}>Wöchentliche Per-Capita-Wertung · min. 3 Läufer</Text>
        </Pressable>
        <Pressable onPress={() => navigation.navigate("Challenges")} style={styles.regionsCta}>
          <Text style={styles.regionsCtaKicker}>WÖCHENTLICHE ZIELE</Text>
          <Text style={styles.regionsCtaTitle}>Team Challenge →</Text>
          <Text style={styles.regionsCtaSubtitle}>Capture- + km-Ziele pro Team-Farbe, neu jeden Montag</Text>
        </Pressable>
        <Pressable onPress={() => navigation.navigate("Rivals")} style={styles.regionsCta}>
          <Text style={styles.regionsCtaKicker}>👿 RIVALS</Text>
          <Text style={styles.regionsCtaTitle}>Nemesis & Head-to-head →</Text>
          <Text style={styles.regionsCtaSubtitle}>Wer dir Zellen klaut, und wen du zurückjagst</Text>
        </Pressable>

        <View style={styles.scopeRow}>
          <Pressable
            style={[styles.scopeBtn, scope === "global" && styles.scopeBtnActive]}
            onPress={() => setScope("global")}
          >
            <Text style={[styles.scopeLabel, scope === "global" && styles.scopeLabelActive]}>GLOBAL</Text>
          </Pressable>
          <Pressable
            style={[styles.scopeBtn, scope === "friends" && styles.scopeBtnActive]}
            onPress={() => setScope("friends")}
          >
            <Text style={[styles.scopeLabel, scope === "friends" && styles.scopeLabelActive]}>FREUNDE</Text>
          </Pressable>
        </View>

        <View style={styles.tabs}>
          {KINDS.map((item) => {
            const active = item === kind;
            return (
              <Pressable key={item} onPress={() => setKind(item)} style={[styles.tab, active && styles.tabActive]}>
                <Text style={[styles.tabLabel, active && styles.tabLabelActive]}>{leaderboardLabel(item)}</Text>
              </Pressable>
            );
          })}
        </View>

        {error && <ErrorState message={error} />}
        {!error && data === null && (
          <>
            <SkeletonLeaderboardRow />
            <SkeletonLeaderboardRow />
            <SkeletonLeaderboardRow />
          </>
        )}
        {!error && scope === "friends" && data && data.entries.length <= 1 && (
          <View style={styles.notice}>
            <Text style={styles.noticeText}>
              Du hast noch keine Freunde im Board. Lade jemanden über die Freunde-Seite ein.
            </Text>
          </View>
        )}
        {!error && empty && scope === "global" && (
          <View style={styles.notice}><Text style={styles.noticeText}>{empty}</Text></View>
        )}

        {data?.entries.map((entry) => {
          const isMe = isCurrentUserEntry(entry, authUser?.id);
          return (
            <View key={`${entry.rank}-${entry.user_id}`} style={[styles.entry, isMe && styles.entryMe]}>
              <View style={styles.rankCol}>
                <Jersey size={26} color={isMe ? PACE.orange : PACE.text}>#{entry.rank}</Jersey>
              </View>
              <View style={styles.entryBody}>
                <Text style={[styles.name, isMe && styles.nameMe]}>{entry.username}</Text>
                <Text style={styles.meta}>
                  {formatPoints(entry.points_total)} · cap {entry.capture_points} · hold {entry.hold_points}
                </Text>
                <Text style={styles.meta}>
                  {entry.cells_captured} Zellen · {formatDistance(entry.distance_m)} · {entry.activity_count} Runs
                </Text>
              </View>
              {isMe && <Chip kind="orange" size="sm">Du</Chip>}
            </View>
          );
        })}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: PACE.bg },
  content: { padding: 18, gap: 14 },
  title: {
    color: PACE.text,
    fontFamily: FONTS.displayBlackItalic,
    fontSize: 40,
    lineHeight: 42,
    letterSpacing: -1.3,
    marginTop: 4,
    marginBottom: 6,
  },
  titleAccent: { color: PACE.orange },
  ctaRow: { flexDirection: "row", gap: 8 },
  ctaHalf: { flex: 1 },
  regionsCta: {
    backgroundColor: "rgba(255,107,26,0.10)",
    borderColor: PACE.orange,
    borderWidth: 1,
    borderRadius: 16,
    padding: 12,
    gap: 4,
  },
  regionsCtaBody: { gap: 4 },
  regionsCtaKicker: { color: PACE.orange, fontFamily: FONTS.monoBold, fontSize: 10, letterSpacing: 1.2 },
  regionsCtaTitle: { color: PACE.text, fontFamily: FONTS.displayBlackItalic, fontSize: 22, letterSpacing: -0.6 },
  regionsCtaSubtitle: { color: PACE.textDim, fontFamily: FONTS.display, fontSize: 13, lineHeight: 18 },
  scopeRow: {
    flexDirection: "row", gap: 0,
    backgroundColor: PACE.surface,
    borderRadius: 14,
    borderColor: PACE.border, borderWidth: 1,
    padding: 4,
  },
  scopeBtn: { flex: 1, paddingVertical: 8, alignItems: "center", borderRadius: 7 },
  scopeBtnActive: { backgroundColor: PACE.orange },
  scopeLabel: {
    color: PACE.textDim,
    fontFamily: FONTS.monoBold,
    fontSize: 11,
    letterSpacing: 1,
  },
  scopeLabelActive: { color: "#0B0D12" },
  tabs: { flexDirection: "row", gap: 8, flexWrap: "wrap" },
  tab: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 12,
    backgroundColor: PACE.surface,
    borderColor: PACE.border, borderWidth: 1,
  },
  tabActive: { backgroundColor: PACE.orange, borderColor: "transparent" },
  tabLabel: {
    color: PACE.textDim,
    fontFamily: FONTS.monoBold,
    fontSize: 11,
    letterSpacing: 0.6,
    textTransform: "uppercase",
  },
  tabLabelActive: { color: "#0B0D12" },

  notice: {
    backgroundColor: PACE.surface,
    borderColor: PACE.border, borderWidth: 1,
    borderRadius: 16,
    padding: 14,
  },
  noticeText: { color: PACE.textDim, fontFamily: FONTS.display, fontSize: 13 },
  error: { color: PACE.danger, fontFamily: FONTS.displaySemiBold, fontSize: 13 },

  entry: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    backgroundColor: PACE.surface,
    borderColor: PACE.border, borderWidth: 1,
    borderRadius: 16,
    padding: 14,
  },
  entryMe: { borderColor: "rgba(255,107,26,0.55)", backgroundColor: "rgba(255,107,26,0.10)" },
  rankCol: { width: 48 },
  entryBody: { flex: 1 },
  name: { color: PACE.text, fontFamily: FONTS.displayBold, fontSize: 16 },
  nameMe: { color: PACE.orange },
  meta: {
    color: PACE.textDim,
    fontFamily: FONTS.mono,
    fontSize: 11,
    marginTop: 3,
    letterSpacing: 0.3,
  },
});
