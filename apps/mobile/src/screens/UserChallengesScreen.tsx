import type { NativeStackScreenProps } from "@react-navigation/native-stack";
import { useCallback, useEffect, useState } from "react";
import {
  Alert,
  Modal,
  Pressable,
  RefreshControl,
  SafeAreaView,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { ErrorState } from "../components/ErrorState";
import { Chip } from "../components/paceline/Chip";
import type { RootStackParamList } from "../navigation/AppNavigator";
import {
  createUserChallenge,
  deleteUserChallenge,
  joinUserChallenge,
  leaveUserChallenge,
  listUserChallenges,
  type UserChallenge,
  type UserChallengeMember,
  type UserChallengeMetric,
} from "../services/userChallengesApi";
import { useUserStore } from "../store/userStore";
import { FONTS, PACE } from "../theme/paceline";

type Props = NativeStackScreenProps<RootStackParamList, "UserChallenges">;

type Tab = "joined" | "open";

const METRIC_LABELS: Record<UserChallengeMetric, string> = {
  distance_m: "Distanz (km)",
  captures: "Captures",
  activities: "Aktivitäten",
  streak_days: "Streak (Tage)",
};

const METRIC_INPUT_HINT: Record<UserChallengeMetric, string> = {
  distance_m: "Ziel in km",
  captures: "Anzahl Captures",
  activities: "Anzahl Aktivitäten",
  streak_days: "Anzahl Tage in Folge",
};

export function UserChallengesScreen({ navigation }: Props) {
  const myId = useUserStore((s) => s.authUser?.id);
  const [tab, setTab] = useState<Tab>("joined");
  const [items, setItems] = useState<UserChallenge[]>([]);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);

  const load = useCallback(async () => {
    setError(null);
    try {
      setItems(await listUserChallenges(tab));
    } catch (err) {
      setError((err as Error).message);
    }
  }, [tab]);

  useEffect(() => { load(); }, [load]);

  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    await load();
    setRefreshing(false);
  }, [load]);

  async function onJoin(id: number) {
    try {
      await joinUserChallenge(id);
      await load();
    } catch (err) {
      Alert.alert("Fehler", (err as Error).message);
    }
  }

  async function onLeave(id: number) {
    try {
      await leaveUserChallenge(id);
      await load();
    } catch (err) {
      Alert.alert("Fehler", (err as Error).message);
    }
  }

  async function onDelete(id: number) {
    Alert.alert("Challenge löschen?", "Dies entfernt die Challenge für alle Teilnehmer.", [
      { text: "Abbrechen", style: "cancel" },
      {
        text: "Löschen",
        style: "destructive",
        onPress: async () => {
          try { await deleteUserChallenge(id); await load(); }
          catch (err) { Alert.alert("Fehler", (err as Error).message); }
        },
      },
    ]);
  }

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
          <Chip kind="ghost">Challenges</Chip>
        </View>

        <Text style={styles.title}>Crew <Text style={styles.titleAccent}>challenges</Text>.</Text>

        <View style={styles.tabRow}>
          {(["joined", "open"] as Tab[]).map((key) => {
            const active = tab === key;
            return (
              <Pressable key={key} onPress={() => setTab(key)} style={[styles.tab, active && styles.tabActive]}>
                <Text style={[styles.tabLabel, active && styles.tabLabelActive]}>
                  {key === "joined" ? "Meine" : "Offen"}
                </Text>
              </Pressable>
            );
          })}
        </View>

        <Pressable onPress={() => setCreating(true)} style={styles.createBtn}>
          <Text style={styles.createBtnLabel}>+ Neue Challenge</Text>
        </Pressable>

        {error && <ErrorState message={error} />}

        {items.length === 0 && (
          <Text style={styles.empty}>
            {tab === "joined" ? "Du bist in keiner Challenge." : "Aktuell keine offenen Challenges."}
          </Text>
        )}

        {items.map((c) => (
          <ChallengeCard
            key={c.id}
            challenge={c}
            myId={myId}
            tab={tab}
            onJoin={() => onJoin(c.id)}
            onLeave={() => onLeave(c.id)}
            onDelete={() => onDelete(c.id)}
          />
        ))}
      </ScrollView>

      {creating && <CreateModal onClose={() => setCreating(false)} onCreated={async () => { setCreating(false); await load(); }} />}
    </SafeAreaView>
  );
}

function ChallengeCard({
  challenge,
  myId,
  tab,
  onJoin,
  onLeave,
  onDelete,
}: {
  challenge: UserChallenge;
  myId: string | undefined;
  tab: Tab;
  onJoin: () => void;
  onLeave: () => void;
  onDelete: () => void;
}) {
  const meMember = challenge.members?.find((m) => m.user_id === myId);
  const isCreator = challenge.creator_id === myId;
  const endDate = new Date(challenge.ends_at);
  const daysLeft = Math.max(0, Math.ceil((endDate.getTime() - Date.now()) / 86_400_000));

  return (
    <View style={styles.card}>
      <Text style={styles.cardTitle}>{challenge.title}</Text>
      <Text style={styles.cardMeta}>
        {METRIC_LABELS[challenge.metric]} · {formatTarget(challenge.metric, challenge.target)} · {daysLeft}d
      </Text>

      {challenge.members && (
        <View style={styles.leaderboard}>
          {challenge.members.slice(0, 5).map((m, i) => (
            <MemberRow key={m.user_id} member={m} rank={i + 1} target={challenge.target} metric={challenge.metric} isMe={m.user_id === myId} />
          ))}
        </View>
      )}

      <View style={styles.actionRow}>
        {tab === "joined" && !isCreator && meMember && (
          <Pressable onPress={onLeave} style={[styles.actionBtn, styles.actionGhost]}>
            <Text style={styles.actionGhostLabel}>Verlassen</Text>
          </Pressable>
        )}
        {tab === "joined" && isCreator && (
          <Pressable onPress={onDelete} style={[styles.actionBtn, styles.actionDanger]}>
            <Text style={styles.actionDangerLabel}>Löschen</Text>
          </Pressable>
        )}
        {tab === "open" && (
          <Pressable onPress={onJoin} style={[styles.actionBtn, styles.actionPrimary]}>
            <Text style={styles.actionPrimaryLabel}>Beitreten</Text>
          </Pressable>
        )}
      </View>
    </View>
  );
}

function MemberRow({ member, rank, target, metric, isMe }: { member: UserChallengeMember; rank: number; target: number; metric: UserChallengeMetric; isMe: boolean }) {
  const ratio = Math.min(1, member.current / target);
  return (
    <View style={styles.memberRow}>
      <Text style={[styles.memberRank, member.completed && { color: PACE.orange }]}>{rank}.</Text>
      <Text style={[styles.memberName, isMe && styles.memberNameMe]}>
        {member.username} {member.completed ? "✓" : ""}
      </Text>
      <View style={styles.memberBar}>
        <View style={[styles.memberBarFill, { width: `${Math.round(ratio * 100)}%`, backgroundColor: member.completed ? PACE.orange : PACE.teal }]} />
      </View>
      <Text style={styles.memberCurrent}>{formatCurrent(metric, member.current)}</Text>
    </View>
  );
}

function CreateModal({ onClose, onCreated }: { onClose: () => void; onCreated: () => void }) {
  const [title, setTitle] = useState("");
  const [metric, setMetric] = useState<UserChallengeMetric>("distance_m");
  const [target, setTarget] = useState("");
  const [days, setDays] = useState("14");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function save() {
    setError(null);
    setBusy(true);
    try {
      const targetNum = Number(target);
      if (!targetNum || targetNum <= 0) throw new Error("Ziel ungültig.");
      const daysNum = Math.max(1, Math.min(365, Number(days) || 14));
      const target_actual = metric === "distance_m" ? targetNum * 1000 : targetNum;
      const now = new Date();
      await createUserChallenge({
        title: title.trim(),
        metric,
        target: target_actual,
        starts_at: now.toISOString(),
        ends_at: new Date(now.getTime() + daysNum * 86_400_000).toISOString(),
      });
      onCreated();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal visible transparent animationType="slide" onRequestClose={onClose}>
      <View style={styles.modalBackdrop}>
        <View style={styles.modalSheet}>
          <Text style={styles.modalKicker}>NEU</Text>
          <Text style={styles.modalTitle}>Challenge erstellen</Text>

          <Text style={styles.fieldLabel}>Titel</Text>
          <TextInput
            value={title}
            onChangeText={setTitle}
            placeholder="z.B. 50km Crew Sprint"
            placeholderTextColor={PACE.textFaint}
            style={styles.input}
            maxLength={80}
          />

          <Text style={styles.fieldLabel}>Metrik</Text>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.metricRow}>
            {(Object.keys(METRIC_LABELS) as UserChallengeMetric[]).map((m) => {
              const active = metric === m;
              return (
                <Pressable key={m} onPress={() => setMetric(m)} style={[styles.metricChip, active && styles.metricChipActive]}>
                  <Text style={[styles.metricChipLabel, active && styles.metricChipLabelActive]}>{METRIC_LABELS[m]}</Text>
                </Pressable>
              );
            })}
          </ScrollView>

          <View style={styles.gridRow}>
            <View style={styles.gridCol}>
              <Text style={styles.fieldLabel}>{METRIC_INPUT_HINT[metric]}</Text>
              <TextInput
                value={target}
                onChangeText={setTarget}
                placeholder="50"
                keyboardType="decimal-pad"
                placeholderTextColor={PACE.textFaint}
                style={styles.input}
              />
            </View>
            <View style={styles.gridCol}>
              <Text style={styles.fieldLabel}>Tage</Text>
              <TextInput
                value={days}
                onChangeText={setDays}
                keyboardType="number-pad"
                placeholder="14"
                placeholderTextColor={PACE.textFaint}
                style={styles.input}
              />
            </View>
          </View>

          {error && <ErrorState message={error} />}

          <View style={styles.modalActions}>
            <Pressable onPress={onClose} style={[styles.actionBtn, styles.actionGhost]}>
              <Text style={styles.actionGhostLabel}>Abbrechen</Text>
            </Pressable>
            <Pressable onPress={save} disabled={busy || !title.trim()} style={[styles.actionBtn, styles.actionPrimary, (busy || !title.trim()) && { opacity: 0.5 }]}>
              <Text style={styles.actionPrimaryLabel}>{busy ? "..." : "Erstellen"}</Text>
            </Pressable>
          </View>
        </View>
      </View>
    </Modal>
  );
}

function formatTarget(metric: UserChallengeMetric, target: number): string {
  if (metric === "distance_m") return `${(target / 1000).toFixed(1)} km`;
  return String(target);
}

function formatCurrent(metric: UserChallengeMetric, value: number): string {
  if (metric === "distance_m") return `${(value / 1000).toFixed(1)}km`;
  return String(Math.floor(value));
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: PACE.bg },
  content: { padding: 18, gap: 12 },
  headerRow: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  back: { paddingHorizontal: 12, paddingVertical: 6, borderRadius: 12, backgroundColor: PACE.surface, borderColor: PACE.border, borderWidth: 1 },
  backText: { color: PACE.text, fontFamily: FONTS.monoBold, fontSize: 11, letterSpacing: 0.5 },
  title: { color: PACE.text, fontFamily: FONTS.displayBlackItalic, fontSize: 36, lineHeight: 38, letterSpacing: -1.3, marginTop: 4 },
  titleAccent: { color: PACE.orange },
  tabRow: { flexDirection: "row", gap: 6 },
  tab: { paddingHorizontal: 14, paddingVertical: 8, borderRadius: 12, borderWidth: 1, borderColor: PACE.border, backgroundColor: PACE.surface },
  tabActive: { backgroundColor: PACE.orange, borderColor: PACE.orange },
  tabLabel: { color: PACE.text, fontFamily: FONTS.monoBold, fontSize: 11, letterSpacing: 0.5 },
  tabLabelActive: { color: "#0B0D12" },
  createBtn: { backgroundColor: PACE.surface, borderColor: PACE.violet, borderWidth: 1, borderRadius: 14, paddingVertical: 12, alignItems: "center" },
  createBtnLabel: { color: PACE.violet, fontFamily: FONTS.displaySemiBold, fontSize: 14 },
  error: { color: PACE.danger, fontFamily: FONTS.displaySemiBold, fontSize: 12 },
  empty: { color: PACE.textFaint, fontFamily: FONTS.display, fontSize: 13, marginTop: 12 },
  card: { backgroundColor: PACE.surface, borderColor: PACE.border, borderWidth: 1, borderRadius: 16, padding: 14, gap: 10 },
  cardTitle: { color: PACE.text, fontFamily: FONTS.displayBlackItalic, fontSize: 20, letterSpacing: -0.5 },
  cardMeta: { color: PACE.textDim, fontFamily: FONTS.monoBold, fontSize: 10, letterSpacing: 0.6 },
  leaderboard: { gap: 6 },
  memberRow: { flexDirection: "row", alignItems: "center", gap: 8 },
  memberRank: { width: 22, color: PACE.textFaint, fontFamily: FONTS.displayBlackItalic, fontSize: 14 },
  memberName: { width: 90, color: PACE.text, fontFamily: FONTS.displaySemiBold, fontSize: 12 },
  memberNameMe: { color: PACE.orange },
  memberBar: { flex: 1, height: 8, backgroundColor: PACE.surface2, borderRadius: 4, overflow: "hidden" },
  memberBarFill: { height: "100%", borderRadius: 4 },
  memberCurrent: { width: 56, textAlign: "right", color: PACE.textDim, fontFamily: FONTS.monoBold, fontSize: 11 },
  actionRow: { flexDirection: "row", gap: 8 },
  actionBtn: { flexGrow: 1, flexBasis: 0, paddingVertical: 10, borderRadius: 12, alignItems: "center", borderWidth: 1 },
  actionGhost: { backgroundColor: PACE.surface2, borderColor: PACE.border },
  actionGhostLabel: { color: PACE.textDim, fontFamily: FONTS.monoBold, fontSize: 11 },
  actionDanger: { backgroundColor: PACE.surface, borderColor: PACE.danger },
  actionDangerLabel: { color: PACE.danger, fontFamily: FONTS.monoBold, fontSize: 11 },
  actionPrimary: { backgroundColor: PACE.orange, borderColor: PACE.orange },
  actionPrimaryLabel: { color: "#0B0D12", fontFamily: FONTS.displaySemiBold, fontSize: 12 },
  modalBackdrop: { flex: 1, backgroundColor: "rgba(11,13,18,0.85)", justifyContent: "flex-end" },
  modalSheet: { backgroundColor: PACE.surface, borderTopLeftRadius: 18, borderTopRightRadius: 18, padding: 18, gap: 8, maxHeight: "90%" },
  modalKicker: { color: PACE.violet, fontFamily: FONTS.monoBold, fontSize: 11, letterSpacing: 1.2 },
  modalTitle: { color: PACE.text, fontFamily: FONTS.displayBlackItalic, fontSize: 26 },
  fieldLabel: { color: PACE.textFaint, fontFamily: FONTS.monoBold, fontSize: 10, letterSpacing: 0.8, marginTop: 4 },
  input: { color: PACE.text, fontFamily: FONTS.display, fontSize: 14, backgroundColor: PACE.surface2, borderColor: PACE.border, borderWidth: 1, borderRadius: 12, paddingHorizontal: 10, paddingVertical: 8 },
  metricRow: { gap: 6, paddingRight: 8 },
  metricChip: { paddingHorizontal: 10, paddingVertical: 8, borderRadius: 12, borderWidth: 1, borderColor: PACE.border, backgroundColor: PACE.surface2 },
  metricChipActive: { backgroundColor: PACE.violet, borderColor: PACE.violet },
  metricChipLabel: { color: PACE.text, fontFamily: FONTS.monoBold, fontSize: 10, letterSpacing: 0.5 },
  metricChipLabelActive: { color: "#0B0D12" },
  gridRow: { flexDirection: "row", gap: 12 },
  gridCol: { flex: 1 },
  modalActions: { flexDirection: "row", gap: 8, marginTop: 8 },
});
