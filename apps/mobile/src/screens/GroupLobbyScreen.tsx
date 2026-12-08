import type { NativeStackScreenProps } from "@react-navigation/native-stack";
import { useCallback, useEffect, useState } from "react";
import { Pressable, RefreshControl, SafeAreaView, ScrollView, Share, StyleSheet, Text, View } from "react-native";
import { Avatar } from "../components/paceline/Avatar";
import { Card } from "../components/paceline/Card";
import { Chip } from "../components/paceline/Chip";
import { HeartbeatDot } from "../components/paceline/HeartbeatDot";
import { Jersey } from "../components/paceline/Jersey";
import { PrimaryButton } from "../components/PrimaryButton";
import { useToast } from "../components/Toast";
import type { RootStackParamList } from "../navigation/AppNavigator";
import { finishGroup, getGroup, getGroupRecap, leaveGroup, startGroup, type GroupRecap, type RunGroup } from "../services/groupsApi";
import { useUserStore } from "../store/userStore";
import { FONTS, PACE } from "../theme/paceline";

type Props = NativeStackScreenProps<RootStackParamList, "GroupLobby">;

export function GroupLobbyScreen({ navigation, route }: Props) {
  const { groupId } = route.params;
  const { showToast } = useToast();
  const authUser = useUserStore((state) => state.authUser);
  const [group, setGroup] = useState<RunGroup | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [busy, setBusy] = useState(false);
  const [recap, setRecap] = useState<GroupRecap | null>(null);

  const load = useCallback(async () => {
    setError(null);
    try {
      setGroup(await getGroup(groupId));
    } catch (err) {
      setError((err as Error).message || "load_failed");
    }
  }, [groupId]);

  useEffect(() => {
    load();
    if (group?.status === "finished") return;  // stop polling once the run has ended
    // Poll the lobby every 5 sec so members popping in show up without manual
    // refresh.
    const handle = setInterval(load, 5_000);
    return () => clearInterval(handle);
  }, [load, group?.status]);

  useEffect(() => {
    if (!group || (group.status !== "finished" && group.status !== "active")) return;
    getGroupRecap(group.id)
      .then(setRecap)
      .catch(() => {
        // best-effort — recap is supplemental
      });
  }, [group?.id, group?.status]);

  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    await load();
    setRefreshing(false);
  }, [load]);

  async function onStart() {
    if (!group || busy) return;
    setBusy(true);
    try {
      const next = await startGroup(group.id);
      setGroup(next);
      // Default to a regular run when starting from a group. Members can
      // pick walk/jog on their own LiveActivity if they want.
      navigation.navigate("LiveActivity", { type: "run" });
    } catch (err) {
      showToast(`Start fehlgeschlagen: ${(err as Error).message}`, "error");
    } finally {
      setBusy(false);
    }
  }

  async function onFinish() {
    if (!group || busy) return;
    setBusy(true);
    try {
      const next = await finishGroup(group.id);
      setGroup(next);
    } finally {
      setBusy(false);
    }
  }

  async function onLeave() {
    if (!group || busy) return;
    setBusy(true);
    try {
      await leaveGroup(group.id);
      navigation.goBack();
    } catch (err) {
      showToast(`Verlassen fehlgeschlagen: ${(err as Error).message}`, "error");
    } finally {
      setBusy(false);
    }
  }

  async function shareCode() {
    if (!group) return;
    try {
      await Share.share({
        message: `Komm in meine RunClaim-Gruppe "${group.name}". Code: ${group.invite_code}`,
      });
    } catch {
      // best-effort
    }
  }

  if (!group) {
    return (
      <SafeAreaView style={styles.safe}>
        <View style={styles.content}>
          {error ? <Text style={styles.error}>{error}</Text> : <Text style={styles.hint}>Lade…</Text>}
        </View>
      </SafeAreaView>
    );
  }

  const isCreator = group.creator_id === authUser?.id;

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
          <View style={styles.liveChip}>
            {group.status === "active" && <HeartbeatDot color={PACE.orange} size={7} />}
            <Chip kind={group.status === "active" ? "orange" : "ghost"} size="sm">
              {group.status === "active" ? "LIVE" : group.status === "finished" ? "ENDED" : "LOBBY"}
            </Chip>
          </View>
        </View>

        <View style={styles.titleRow}>
          <View>
            <Text style={styles.kicker}>GROUP RUN</Text>
            <Text style={styles.title}>{group.name}</Text>
          </View>
        </View>

        {/* Invite code hero with orange radial glow */}
        <Card variant="hero">
          <Text style={styles.codeLabel}>JOIN WITH CODE</Text>
          <Jersey size={42} color={PACE.orange}>{group.invite_code}</Jersey>
          <View style={styles.codeActions}>
            <Pressable onPress={shareCode} style={styles.copyBtn}>
              <Text style={styles.copyBtnLabel}>📋 SHARE CODE</Text>
            </Pressable>
          </View>
        </Card>

        {/* Joint-capture rule notice */}
        <View style={styles.rule}>
          <View style={styles.ruleIcon}>
            <Text style={styles.ruleEmoji}>🤝</Text>
          </View>
          <View style={{ flex: 1 }}>
            <Text style={styles.ruleTitle}>JOINT CAPTURE</Text>
            <Text style={styles.ruleSub}>
              Crew runs near each other share capture credit, no point inflation, just shared glory.
            </Text>
          </View>
        </View>

        {/* Member list */}
        <View>
          <Text style={styles.section}>{group.members.length} {group.members.length === 1 ? "Member" : "Members"}</Text>
          {group.members.map((m, idx) => {
            const colors = [PACE.orange, PACE.teal, PACE.violet, PACE.yellow, PACE.pink];
            const initials = (m.username ?? "?").slice(0, 2).toUpperCase();
            const isMe = m.user_id === authUser?.id;
            return (
              <View key={m.user_id} style={styles.memberRow}>
                <Avatar initials={initials} color={colors[idx % colors.length]} size={36} dark />
                <View style={{ flex: 1 }}>
                  <Text style={styles.memberName}>
                    {m.username || "?"}{isMe ? " · you" : ""}
                  </Text>
                  {m.user_id === group.creator_id && (
                    <Text style={styles.memberSub}>CREATOR</Text>
                  )}
                </View>
                <Chip kind={group.status === "active" ? "teal" : "ghost"} size="sm">
                  {group.status === "active" ? "READY" : "WAITING"}
                </Chip>
              </View>
            );
          })}
        </View>

        {/* Recap section — shown when active or finished and recap is loaded */}
        {recap && recap.participants.length > 0 && (
          <Card>
            <Text style={styles.recapTitle}>
              {group.status === "finished" ? "RUN RECAP" : "LIVE RECAP"}
            </Text>
            {recap.participants.map((p) => {
              const isMvp = p.user_id === recap.mvp;
              const distKm = (p.distance_m / 1000).toFixed(2);
              return (
                <View key={p.user_id} style={styles.recapRow}>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.recapName}>
                      {isMvp ? "🥇 " : ""}{p.username ?? p.user_id}
                      {p.user_id === authUser?.id ? " · you" : ""}
                    </Text>
                    <Text style={styles.recapSub}>
                      {distKm} km · {p.captures} cap{p.captures !== 1 ? "s" : ""}
                      {p.co_captures > 0 ? ` · ${p.co_captures} co-cap${p.co_captures !== 1 ? "s" : ""}` : ""}
                    </Text>
                  </View>
                </View>
              );
            })}
            <View style={styles.recapTotals}>
              <Text style={styles.recapTotalsText}>
                TOTAL · {(recap.totals.distance_m / 1000).toFixed(2)} km · {recap.totals.captures} captures · {recap.totals.member_count} members
              </Text>
            </View>
          </Card>
        )}

        {group.status === "lobby" && (
          <PrimaryButton disabled={busy} onPress={onStart}>Start when all ready →</PrimaryButton>
        )}
        {group.status === "active" && (
          <>
            <PrimaryButton variant="secondary" onPress={() => navigation.navigate("LiveActivity", { type: "run" })}>
              Open my run →
            </PrimaryButton>
            {isCreator && (
              <PrimaryButton variant="ghost" disabled={busy} onPress={onFinish}>Finish group →</PrimaryButton>
            )}
          </>
        )}
        <PrimaryButton variant="ghost" disabled={busy} onPress={onLeave}>Verlassen</PrimaryButton>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: PACE.bg },
  content: { padding: 18, gap: 14 },
  headerRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  back: { paddingHorizontal: 12, paddingVertical: 6, borderRadius: 12, backgroundColor: PACE.surface, borderColor: PACE.border, borderWidth: 1 },
  backText: { color: PACE.text, fontFamily: FONTS.monoBold, fontSize: 11, letterSpacing: 0.5, textTransform: "uppercase" },
  liveChip: { flexDirection: "row", alignItems: "center", gap: 6 },
  titleRow: { marginTop: 4 },
  kicker: {
    color: PACE.textFaint,
    fontFamily: FONTS.monoBold,
    fontSize: 10,
    letterSpacing: 1.4,
  },
  title: { color: PACE.text, fontFamily: FONTS.displayBlackItalic, fontSize: 36, lineHeight: 40, letterSpacing: -1.2 },

  codeLabel: {
    color: PACE.textFaint,
    fontFamily: FONTS.monoBold,
    fontSize: 10,
    letterSpacing: 1.4,
  },
  codeActions: { marginTop: 4 },
  copyBtn: {
    alignSelf: "flex-start",
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: PACE.border,
    backgroundColor: PACE.bg,
  },
  copyBtnLabel: {
    color: PACE.text,
    fontFamily: FONTS.monoBold,
    fontSize: 10,
    letterSpacing: 0.8,
  },

  rule: {
    flexDirection: "row",
    gap: 12,
    alignItems: "center",
    paddingHorizontal: 14,
    paddingVertical: 12,
    backgroundColor: "rgba(124,91,255,0.10)",
    borderColor: "rgba(124,91,255,0.45)",
    borderWidth: 1,
    borderRadius: 16,
  },
  ruleIcon: {
    width: 36, height: 36, borderRadius: 12,
    backgroundColor: "rgba(124,91,255,0.18)",
    alignItems: "center", justifyContent: "center",
  },
  ruleEmoji: { fontSize: 18 },
  ruleTitle: {
    color: PACE.violet,
    fontFamily: FONTS.monoBold,
    fontSize: 11,
    letterSpacing: 1.2,
  },
  ruleSub: {
    color: PACE.textDim,
    fontFamily: FONTS.display,
    fontSize: 12,
    lineHeight: 17,
    marginTop: 2,
  },

  section: {
    color: PACE.textDim,
    fontFamily: FONTS.monoBold,
    fontSize: 11,
    letterSpacing: 1.4,
    textTransform: "uppercase",
    marginBottom: 4,
  },
  memberRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingVertical: 10,
    paddingHorizontal: 12,
    backgroundColor: PACE.surface,
    borderColor: PACE.border,
    borderWidth: 1,
    borderRadius: 14,
    marginBottom: 6,
  },
  memberName: { color: PACE.text, fontFamily: FONTS.displaySemiBold, fontSize: 14 },
  memberSub: {
    color: PACE.textFaint,
    fontFamily: FONTS.monoBold,
    fontSize: 9,
    letterSpacing: 0.8,
    marginTop: 2,
  },

  error: { color: PACE.danger, fontFamily: FONTS.displaySemiBold, fontSize: 13 },
  hint: { color: PACE.textDim, fontFamily: FONTS.display, fontSize: 13 },

  recapTitle: {
    color: PACE.textFaint,
    fontFamily: FONTS.monoBold,
    fontSize: 10,
    letterSpacing: 1.4,
    marginBottom: 8,
  },
  recapRow: {
    flexDirection: "row",
    alignItems: "center",
    paddingVertical: 8,
    borderBottomWidth: 1,
    borderBottomColor: PACE.border,
  },
  recapName: {
    color: PACE.text,
    fontFamily: FONTS.displaySemiBold,
    fontSize: 14,
  },
  recapSub: {
    color: PACE.textDim,
    fontFamily: FONTS.display,
    fontSize: 12,
    marginTop: 2,
  },
  recapTotals: {
    marginTop: 10,
    paddingTop: 8,
    borderTopWidth: 1,
    borderTopColor: PACE.border,
  },
  recapTotalsText: {
    color: PACE.textFaint,
    fontFamily: FONTS.monoBold,
    fontSize: 10,
    letterSpacing: 1.0,
  },
});
