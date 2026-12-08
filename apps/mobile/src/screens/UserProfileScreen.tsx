import type { NativeStackScreenProps } from "@react-navigation/native-stack";
import { useEffect, useRef, useState } from "react";
import { ActivityIndicator, Alert, Image, Pressable, SafeAreaView, ScrollView, StyleSheet, Text, View } from "react-native";
import { Card } from "../components/paceline/Card";
import { Chip } from "../components/paceline/Chip";
import { Jersey } from "../components/paceline/Jersey";
import { PrimaryButton } from "../components/PrimaryButton";
import { useToast } from "../components/Toast";
import type { RootStackParamList } from "../navigation/AppNavigator";
import { blockUser, reportUser, type ReportReason } from "../services/moderationApi";
import { giveKudos, removeKudos, REACTION_EMOJI, type ReactionKey } from "../services/friendsApi";
import { getUserProfile, type UserProfile, type UserProfileRecentActivity } from "../services/userProfileApi";
import { FONTS, PACE } from "../theme/paceline";
import { formatDistance } from "../utils/distance";
import { formatDuration } from "../utils/time";

const TIER_COLOR: Record<string, string> = {
  bronze: "#CD7F32", silver: "#C0C0C0", gold: PACE.yellow, legendary: PACE.violet,
};

type Props = NativeStackScreenProps<RootStackParamList, "UserProfile">;

export function UserProfileScreen({ navigation, route }: Props) {
  const { userId } = route.params;
  const { showToast } = useToast();
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [recent, setRecent] = useState<UserProfileRecentActivity[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [reactionPickerActivity, setReactionPickerActivity] = useState<string | null>(null);
  // Track per-activity pending state to prevent rapid-tap races.
  // pendingIds drives re-renders so the button disables visually.
  const [pendingIds, setPendingIds] = useState<Set<string>>(new Set());
  const pendingRef = useRef<Set<string>>(new Set());

  useEffect(() => {
    getUserProfile(userId)
      .then((p) => {
        setProfile(p);
        setRecent(p.recent_activities);
      })
      .catch((err: Error) => setError(err.message || "load_failed"));
  }, [userId]);

  function confirmBlock() {
    Alert.alert(
      "User blockieren?",
      "Du siehst deren Aktivitäten nicht mehr. Sie können dir keine Kudos / Spectator-Anfragen mehr senden.",
      [
        { text: "Abbrechen", style: "cancel" },
        {
          text: "Blockieren",
          style: "destructive",
          onPress: async () => {
            setBusy(true);
            try {
              await blockUser(userId);
              showToast("Blockiert.", "success");
              navigation.goBack();
            } catch (err) {
              showToast(`Block fehlgeschlagen: ${(err as Error).message}`, "error");
            } finally {
              setBusy(false);
            }
          },
        },
      ],
    );
  }

  function pickReportReason() {
    const reasons: Array<{ label: string; key: ReportReason }> = [
      { label: "Belästigung", key: "harassment" },
      { label: "Spam", key: "spam" },
      { label: "Cheating", key: "cheating" },
      { label: "Anstößig", key: "inappropriate" },
      { label: "Anderes", key: "other" },
    ];
    Alert.alert(
      "Grund auswählen",
      "Was ist mit diesem User los?",
      [
        ...reasons.map((r) => ({
          text: r.label,
          onPress: async () => {
            setBusy(true);
            try {
              await reportUser(userId, r.key);
              showToast("Meldung gesendet. Danke.", "success");
            } catch (err) {
              showToast(`Meldung fehlgeschlagen: ${(err as Error).message}`, "error");
            } finally {
              setBusy(false);
            }
          },
        })),
        { text: "Abbrechen", style: "cancel" as const },
      ],
    );
  }

  function addPending(id: string) {
    pendingRef.current.add(id);
    setPendingIds(new Set(pendingRef.current));
  }

  function deletePending(id: string) {
    pendingRef.current.delete(id);
    setPendingIds(new Set(pendingRef.current));
  }

  function updateActivity(id: string, patch: Partial<UserProfileRecentActivity>) {
    setRecent((prev) => prev.map((a) => (a.id === id ? { ...a, ...patch } : a)));
  }

  async function handleKudosTap(act: UserProfileRecentActivity) {
    if (pendingRef.current.has(act.id)) return;
    addPending(act.id);
    // Optimistic update
    const wasGiven = act.i_gave_kudos;
    updateActivity(act.id, {
      i_gave_kudos: !wasGiven,
      kudo_count: wasGiven ? act.kudo_count - 1 : act.kudo_count + 1,
      my_reaction: wasGiven ? null : "clap",
    });
    try {
      if (wasGiven) {
        await removeKudos(act.id);
      } else {
        await giveKudos(act.id, "clap");
      }
    } catch (err) {
      // Revert optimistic update on failure
      updateActivity(act.id, {
        i_gave_kudos: wasGiven,
        kudo_count: act.kudo_count,
        my_reaction: act.my_reaction,
      });
      showToast(`Kudos fehlgeschlagen: ${(err as Error).message}`, "error");
    } finally {
      deletePending(act.id);
    }
  }

  async function handleReactionPick(act: UserProfileRecentActivity, reaction: ReactionKey) {
    setReactionPickerActivity(null);
    if (pendingRef.current.has(act.id)) return;
    addPending(act.id);
    const wasGiven = act.i_gave_kudos;
    // Optimistic update
    updateActivity(act.id, {
      i_gave_kudos: true,
      my_reaction: reaction,
      kudo_count: wasGiven ? act.kudo_count : act.kudo_count + 1,
    });
    try {
      await giveKudos(act.id, reaction);
    } catch (err) {
      // Revert on failure
      updateActivity(act.id, {
        i_gave_kudos: wasGiven,
        my_reaction: act.my_reaction,
        kudo_count: act.kudo_count,
      });
      showToast(`Reaktion fehlgeschlagen: ${(err as Error).message}`, "error");
    } finally {
      deletePending(act.id);
    }
  }

  if (error) {
    return (
      <SafeAreaView style={styles.safe}>
        <View style={styles.center}>
          <Text style={styles.error}>{error === "profile_failed_404" ? "Dieses Profil ist nicht öffentlich." : error}</Text>
          <Pressable onPress={() => navigation.goBack()} style={styles.back}>
            <Text style={styles.backText}>← Zurück</Text>
          </Pressable>
        </View>
      </SafeAreaView>
    );
  }

  if (!profile) {
    return (
      <SafeAreaView style={styles.safe}>
        <View style={styles.center}>
          <ActivityIndicator color={PACE.orange} />
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.safe}>
      <ScrollView contentContainerStyle={styles.content}>
        <View style={styles.headerRow}>
          <Pressable onPress={() => navigation.goBack()} style={styles.back}>
            <Text style={styles.backText}>← Back</Text>
          </Pressable>
          {profile.is_friend && <Chip kind="orange" size="sm">Freund</Chip>}
          {profile.anonymous && <Chip kind="ghost" size="sm">Anonym</Chip>}
        </View>

        <View style={styles.heroBlock}>
          {profile.avatar_url ? (
            <Image source={{ uri: profile.avatar_url }} style={styles.avatar} />
          ) : (
            <View style={styles.avatarFallback}>
              <Text style={styles.avatarInitials}>{profile.username.slice(0, 2).toUpperCase()}</Text>
            </View>
          )}
          <Text style={styles.username}>{profile.username}</Text>
          {profile.bio && (
            <Text style={styles.bio}>{profile.bio}</Text>
          )}
        </View>

        {profile.lifetime ? (
          <View style={styles.statsGrid}>
            <View style={styles.statCell}>
              <Jersey size={26} color={PACE.orange}>{formatDistance(profile.lifetime.distance_m)}</Jersey>
              <Text style={styles.statLabel}>Lifetime</Text>
            </View>
            <View style={styles.statCell}>
              <Jersey size={26} color={PACE.teal}>{String(profile.lifetime.run_count)}</Jersey>
              <Text style={styles.statLabel}>Runs</Text>
            </View>
            <View style={styles.statCell}>
              <Jersey size={26} color={PACE.violet}>{String(profile.lifetime.captures)}</Jersey>
              <Text style={styles.statLabel}>Captures</Text>
            </View>
            <View style={styles.statCell}>
              <Jersey size={26} color={PACE.yellow}>{String(profile.lifetime.cells_held)}</Jersey>
              <Text style={styles.statLabel}>Held now</Text>
            </View>
          </View>
        ) : (
          <View style={styles.statsHidden}>
            <Text style={styles.statsHiddenText}>🔒 Statistiken sind privat</Text>
          </View>
        )}

        {profile.prestige && (profile.prestige.achievements.length > 0
          || profile.prestige.season_award_count > 0
          || profile.prestige.region_titles.count > 0) && (
          <Card title="Prestige">
            {profile.prestige.achievements.length > 0 && (
              <View style={styles.badgeRow}>
                {profile.prestige.achievements.map((a) => (
                  <View key={a.key} style={[styles.badgeChip, { borderColor: TIER_COLOR[a.tier] ?? PACE.border }]}>
                    <Text style={[styles.badgeText, { color: TIER_COLOR[a.tier] ?? PACE.text }]}>{a.title}</Text>
                  </View>
                ))}
              </View>
            )}
            {profile.prestige.season_award_count > 0 && (
              <Text style={styles.prestigeLine}>🏅 {profile.prestige.season_award_count} Saison-Auszeichnungen</Text>
            )}
            {profile.prestige.region_titles.count > 0 && (
              <Text style={styles.prestigeLine}>
                🗺️ Bundesland-Champion ({profile.prestige.region_titles.count}):{" "}
                {profile.prestige.region_titles.recent.map((r) => `${r.region_name} ${r.period_label}`).join(" · ")}
              </Text>
            )}
          </Card>
        )}

        {recent.length > 0 && (
          <Card title="Letzte Aktivitäten">
            {recent.map((a) => (
              <View key={a.id} style={styles.row}>
                <View style={styles.rowInfo}>
                  <Text style={styles.rowTitle}>{a.type.replace("_", " ")}</Text>
                  <Text style={styles.rowMeta}>
                    {formatDistance(a.distance_m)} · {formatDuration(a.duration_seconds)}
                  </Text>
                </View>
                {!profile.is_self && (
                  <Pressable
                    style={[styles.kudosBtn, a.i_gave_kudos && styles.kudosBtnActive, pendingIds.has(a.id) && styles.kudosBtnPending]}
                    onPress={() => handleKudosTap(a)}
                    onLongPress={() => setReactionPickerActivity(a.id)}
                    disabled={pendingIds.has(a.id)}
                  >
                    <Text style={styles.kudosLabel}>
                      {a.my_reaction ? REACTION_EMOJI[a.my_reaction as ReactionKey] ?? "👏" : "👏"}{" "}
                      {a.kudo_count}
                    </Text>
                  </Pressable>
                )}
              </View>
            ))}
          </Card>
        )}

        {!profile.is_friend && !profile.is_self && (
          <Card>
            <Text style={styles.muted}>
              Nur öffentlich verfügbare Statistiken. Wenn ihr Freunde werdet, siehst du auch die Activity-Liste.
            </Text>
          </Card>
        )}

        {!profile.is_self && (
          <View style={styles.modActions}>
            <PrimaryButton variant="ghost" disabled={busy} onPress={pickReportReason}>
              ⚠ Melden
            </PrimaryButton>
            <PrimaryButton variant="danger" disabled={busy} onPress={confirmBlock}>
              🚫 Blockieren
            </PrimaryButton>
          </View>
        )}
      </ScrollView>

      {/* Reaction picker overlay, rendered outside ScrollView so it floats above */}
      {reactionPickerActivity !== null && (() => {
        const act = recent.find((a) => a.id === reactionPickerActivity);
        if (!act) return null;
        return (
          <Pressable style={styles.reactionBackdrop} onPress={() => setReactionPickerActivity(null)}>
            <View style={styles.reactionSheet}>
              {(Object.entries(REACTION_EMOJI) as Array<[ReactionKey, string]>).map(([key, emoji]) => (
                <Pressable
                  key={key}
                  style={[styles.reactionChip, act.my_reaction === key && styles.reactionChipActive]}
                  onPress={() => handleReactionPick(act, key)}
                >
                  <Text style={styles.reactionEmoji}>{emoji}</Text>
                </Pressable>
              ))}
            </View>
          </Pressable>
        );
      })()}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: PACE.bg },
  content: { padding: 18, gap: 14 },
  center: { flex: 1, alignItems: "center", justifyContent: "center", gap: 12 },
  headerRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  back: { paddingHorizontal: 12, paddingVertical: 6, borderRadius: 12, backgroundColor: PACE.surface, borderColor: PACE.border, borderWidth: 1 },
  backText: { color: PACE.text, fontFamily: FONTS.monoBold, fontSize: 11, letterSpacing: 0.5, textTransform: "uppercase" },
  heroBlock: { alignItems: "center", gap: 12, paddingVertical: 12 },
  avatar: { width: 88, height: 88, borderRadius: 44, borderColor: PACE.border, borderWidth: 1 },
  avatarFallback: { width: 88, height: 88, borderRadius: 44, backgroundColor: PACE.orange, alignItems: "center", justifyContent: "center" },
  avatarInitials: { color: "#0B0D12", fontFamily: FONTS.displayBlack, fontSize: 30 },
  username: { color: PACE.text, fontFamily: FONTS.displayBlackItalic, fontSize: 28, letterSpacing: -0.8 },
  bio: { color: PACE.textDim, fontFamily: FONTS.display, fontSize: 14, lineHeight: 20, textAlign: "center", paddingHorizontal: 24, marginTop: 6 },
  modActions: { gap: 8, marginTop: 8 },
  statsGrid: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  statCell: { flexGrow: 1, flexBasis: "47%", backgroundColor: PACE.surface, borderColor: PACE.border, borderWidth: 1, borderRadius: 16, padding: 12 },
  statLabel: { color: PACE.textFaint, fontFamily: FONTS.monoBold, fontSize: 10, letterSpacing: 1, textTransform: "uppercase", marginTop: 6 },
  statsHidden: { backgroundColor: PACE.surface, borderColor: PACE.border, borderWidth: 1, borderRadius: 16, padding: 16, alignItems: "center" },
  statsHiddenText: { color: PACE.textDim, fontFamily: FONTS.monoBold, fontSize: 12, letterSpacing: 0.5 },
  row: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingVertical: 6 },
  rowInfo: { flex: 1, gap: 2 },
  rowTitle: { color: PACE.text, fontFamily: FONTS.displaySemiBold, fontSize: 13, textTransform: "capitalize" },
  rowMeta: { color: PACE.textDim, fontFamily: FONTS.mono, fontSize: 11 },
  muted: { color: PACE.textDim, fontFamily: FONTS.display, fontSize: 13 },
  error: { color: PACE.danger, fontFamily: FONTS.displaySemiBold, fontSize: 14, textAlign: "center" },
  // Prestige cabinet
  badgeRow: { flexDirection: "row", flexWrap: "wrap", gap: 6 },
  badgeChip: { borderWidth: 1, borderRadius: 12, paddingHorizontal: 10, paddingVertical: 4 },
  badgeText: { fontFamily: FONTS.monoBold, fontSize: 11, letterSpacing: 0.4 },
  prestigeLine: { color: PACE.textDim, fontFamily: FONTS.monoBold, fontSize: 12, letterSpacing: 0.4, marginTop: 8 },
  // Kudos button
  kudosBtn: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: PACE.border,
    backgroundColor: PACE.surface,
    marginLeft: 8,
  },
  kudosBtnActive: {
    borderColor: PACE.orange,
    backgroundColor: PACE.surface,
  },
  kudosBtnPending: {
    opacity: 0.5,
  },
  kudosLabel: {
    color: PACE.text,
    fontFamily: FONTS.monoBold,
    fontSize: 12,
    letterSpacing: 0.3,
  },
  // Reaction picker overlay
  reactionBackdrop: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: "rgba(0,0,0,0.45)",
    alignItems: "center",
    justifyContent: "flex-end",
    paddingBottom: 48,
  },
  reactionSheet: {
    flexDirection: "row",
    gap: 10,
    backgroundColor: PACE.surface,
    borderRadius: 28,
    paddingVertical: 10,
    paddingHorizontal: 16,
    borderColor: PACE.border,
    borderWidth: 1,
  },
  reactionChip: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: PACE.bg,
    borderWidth: 1,
    borderColor: PACE.border,
  },
  reactionChipActive: {
    borderColor: PACE.orange,
    backgroundColor: PACE.surface,
  },
  reactionEmoji: {
    fontSize: 22,
  },
});
