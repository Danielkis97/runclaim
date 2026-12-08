import type { NativeStackScreenProps } from "@react-navigation/native-stack";
import { useCallback, useEffect, useState } from "react";
import { Pressable, RefreshControl, SafeAreaView, ScrollView, StyleSheet, Text, View } from "react-native";
import { Card } from "../components/paceline/Card";
import { Chip } from "../components/paceline/Chip";
import { Field } from "../components/paceline/Field";
import { PrimaryButton } from "../components/PrimaryButton";
import { useToast } from "../components/Toast";
import type { RootStackParamList } from "../navigation/AppNavigator";
import {
  acceptFriendRequest,
  declineFriendRequest,
  getFriends,
  sendFriendRequest,
  unfriend,
  type FriendsList,
} from "../services/friendsApi";
import {
  acceptSpectatorRequest,
  declineSpectatorRequest,
  getRunnerPosition,
  listSpectatorRequests,
  requestSpectate,
  type IncomingSpectatorRequest,
  type OutgoingSpectatorRequest,
} from "../services/spectatorApi";
import { FONTS, PACE } from "../theme/paceline";

type Props = NativeStackScreenProps<RootStackParamList, "Friends">;

export function FriendsScreen({ navigation }: Props) {
  const { showToast } = useToast();
  const [data, setData] = useState<FriendsList | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [username, setUsername] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [spectatorIncoming, setSpectatorIncoming] = useState<IncomingSpectatorRequest[]>([]);
  const [spectatorOutgoing, setSpectatorOutgoing] = useState<OutgoingSpectatorRequest[]>([]);

  const load = useCallback(async () => {
    try {
      setData(await getFriends());
    } catch {
      // keep previous state on error so the UI doesn't blank out
    }
    try {
      const requests = await listSpectatorRequests();
      setSpectatorIncoming(requests.incoming);
      setSpectatorOutgoing(requests.outgoing);
    } catch {
      // keep previous
    }
  }, []);

  async function askToSpectate(target: string) {
    try {
      await requestSpectate(target);
      showToast(`Spectator-Anfrage an ${target} gesendet.`, "success");
      load();
    } catch (err) {
      showToast(`Spectator-Anfrage fehlgeschlagen: ${(err as Error).message}`, "error");
    }
  }

  async function spectatorAccept(id: number) {
    try {
      await acceptSpectatorRequest(id);
      load();
    } catch (err) {
      showToast(`Annahme fehlgeschlagen: ${(err as Error).message}`, "error");
    }
  }

  async function spectatorDecline(id: number) {
    try {
      await declineSpectatorRequest(id);
      load();
    } catch (err) {
      showToast(`Ablehnung fehlgeschlagen: ${(err as Error).message}`, "error");
    }
  }

  async function watchLive(runnerId: string, runnerUsername: string) {
    // Quick check whether the runner is currently active. If so, open the
    // spectator map; if not, show a hint instead of a blank map.
    try {
      const position = await getRunnerPosition(runnerId);
      if (position.active) {
        navigation.navigate("Spectator", { runnerId, runnerUsername });
      } else {
        showToast(`${runnerUsername} läuft gerade nicht.`, "info");
      }
    } catch (err) {
      const msg = (err as Error).message || "";
      if (msg.includes("403") || msg.includes("not_accepted")) {
        showToast("Anfrage noch nicht angenommen.", "error");
      } else {
        showToast(msg, "error");
      }
    }
  }

  useEffect(() => {
    load();
  }, [load]);

  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    await load();
    setRefreshing(false);
  }, [load]);

  async function submitRequest() {
    const target = username.trim();
    if (!target) return;
    setSubmitting(true);
    try {
      await sendFriendRequest(target);
      showToast("Freundschaftsanfrage geschickt.", "success");
      setUsername("");
      await load();
    } catch (error) {
      showToast(humanizeError((error as Error).message), "error");
    } finally {
      setSubmitting(false);
    }
  }

  async function accept(requestId: number) {
    try {
      await acceptFriendRequest(requestId);
      await load();
    } catch (error) {
      showToast((error as Error).message, "error");
    }
  }

  async function decline(requestId: number) {
    try {
      await declineFriendRequest(requestId);
      await load();
    } catch (error) {
      showToast((error as Error).message, "error");
    }
  }

  async function removeFriend(userId: string) {
    try {
      await unfriend(userId);
      await load();
    } catch (error) {
      showToast((error as Error).message, "error");
    }
  }

  return (
    <SafeAreaView style={styles.safe}>
      <ScrollView
        contentContainerStyle={styles.content}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={PACE.orange} colors={[PACE.orange]} />}
      >
        <View style={styles.headerRow}>
          <Chip kind="ghost">Freunde</Chip>
          <Pressable onPress={() => navigation.popToTop()} style={styles.homeBtn}>
            <Text style={styles.homeBtnLabel}>← Home</Text>
          </Pressable>
        </View>
        <Text style={styles.title}>Die <Text style={styles.titleAccent}>Crew</Text>.</Text>

        <Card title="Per Username hinzufügen">
          <Field
            autoCapitalize="none"
            editable={!submitting}
            label="Username"
            onChangeText={setUsername}
            placeholder="runner42"
            value={username}
          />
          <PrimaryButton disabled={submitting || username.length === 0} onPress={submitRequest}>
            {submitting ? "Sende →" : "Anfrage senden →"}
          </PrimaryButton>
        </Card>

        {data && data.incoming_requests.length > 0 && (
          <Card title={`Eingehende Anfragen (${data.incoming_requests.length})`}>
            {data.incoming_requests.map((req) => (
              <View key={req.id} style={styles.row}>
                <Text style={styles.username}>{req.requester_username}</Text>
                <View style={styles.actions}>
                  <Pressable style={[styles.btn, styles.accept]} onPress={() => accept(req.id)}>
                    <Text style={styles.btnLabel}>Annehmen</Text>
                  </Pressable>
                  <Pressable style={[styles.btn, styles.decline]} onPress={() => decline(req.id)}>
                    <Text style={styles.btnLabel}>Ablehnen</Text>
                  </Pressable>
                </View>
              </View>
            ))}
          </Card>
        )}

        {data && data.outgoing_requests.length > 0 && (
          <Card title={`Ausgehend (${data.outgoing_requests.length})`}>
            {data.outgoing_requests.map((req) => (
              <View key={req.id} style={styles.row}>
                <Text style={styles.username}>{req.addressee_username}</Text>
                <Text style={styles.pending}>wartet auf Antwort</Text>
              </View>
            ))}
          </Card>
        )}

        {spectatorIncoming.filter((r) => r.status === "pending").length > 0 && (
          <Card title="Spectator-Anfragen">
            {spectatorIncoming
              .filter((r) => r.status === "pending")
              .map((req) => (
                <View key={req.id} style={styles.row}>
                  <Text style={styles.username}>{req.requester_username} möchte zuschauen</Text>
                  <View style={styles.actions}>
                    <Pressable style={[styles.btn, styles.accept]} onPress={() => spectatorAccept(req.id)}>
                      <Text style={styles.btnLabel}>Erlauben</Text>
                    </Pressable>
                    <Pressable style={[styles.btn, styles.decline]} onPress={() => spectatorDecline(req.id)}>
                      <Text style={styles.btnLabel}>Ablehnen</Text>
                    </Pressable>
                  </View>
                </View>
              ))}
          </Card>
        )}

        {spectatorOutgoing.filter((r) => r.status === "accepted").length > 0 && (
          <Card title="Meine Spectate-Erlaubnisse">
            {spectatorOutgoing
              .filter((r) => r.status === "accepted")
              .map((req) => (
                <View key={req.id} style={styles.row}>
                  <Text style={styles.username}>{req.runner_username}</Text>
                  <Pressable
                    style={[styles.btn, styles.accept]}
                    onPress={() => watchLive(req.runner_id, req.runner_username || "?")}
                  >
                    <Text style={styles.btnLabel}>▶ Live</Text>
                  </Pressable>
                </View>
              ))}
          </Card>
        )}

        <Card title={data ? `Freunde (${data.friends.length})` : "Freunde"}>
          {!data && <Text style={styles.muted}>Lade …</Text>}
          {data && data.friends.length === 0 && (
            <Text style={styles.muted}>Noch niemand. Lade jemanden über die Suche oben ein.</Text>
          )}
          {data?.friends.map((friend) => {
            const existing = spectatorOutgoing.find((r) => r.runner_id === friend.user_id);
            return (
              <View key={friend.id} style={styles.row}>
                <Pressable onPress={() => navigation.navigate("UserProfile", { userId: friend.user_id })} style={{ flex: 1 }}>
                  <Text style={styles.username}>{friend.username}</Text>
                  {existing && existing.status !== "accepted" && (
                    <Text style={styles.pending}>Spectator-Anfrage: {existing.status}</Text>
                  )}
                </Pressable>
                {existing?.status === "accepted" ? (
                  <Pressable style={[styles.btn, styles.accept]} onPress={() => watchLive(friend.user_id, friend.username || "?")}>
                    <Text style={styles.btnLabel}>▶ Live</Text>
                  </Pressable>
                ) : (
                  <Pressable style={[styles.btn, styles.accept]} onPress={() => askToSpectate(friend.username)}>
                    <Text style={styles.btnLabel}>👁 Spectate</Text>
                  </Pressable>
                )}
                <Pressable style={[styles.btn, styles.danger]} onPress={() => removeFriend(friend.user_id)}>
                  <Text style={styles.btnLabel}>×</Text>
                </Pressable>
              </View>
            );
          })}
        </Card>
      </ScrollView>
    </SafeAreaView>
  );
}

function humanizeError(message: string): string {
  if (message.includes("user_not_found")) return "Keinen Nutzer mit diesem Namen gefunden.";
  if (message.includes("cannot_friend_self")) return "Du kannst dich nicht selbst befreunden.";
  if (message.includes("already_friends")) return "Ihr seid bereits befreundet.";
  if (message.includes("request_already_pending")) return "Anfrage läuft bereits, warte auf Antwort.";
  if (message.includes("request_already_resolved")) return "Diese Anfrage wurde bereits beantwortet.";
  if (message.includes("request_not_found")) return "Anfrage existiert nicht mehr.";
  if (message.includes("username_required")) return "Bitte einen Username eingeben.";
  if (message.includes("authentication_required")) return "Bitte erneut einloggen.";
  if (message.includes("friend_request_failed_404")) return "Keinen Nutzer mit diesem Namen gefunden.";
  if (message.includes("friend_request_failed_409")) return "Schon befreundet oder Anfrage läuft.";
  if (message.includes("friend_request_failed_400")) return "Ungültige Anfrage (z.B. dein eigener Username).";
  if (message.includes("Failed to fetch") || message.includes("Network request failed")) {
    return "Server nicht erreichbar, verbunden mit dem Internet?";
  }
  return `Unerwarteter Fehler: ${message}`;
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: PACE.bg },
  content: { padding: 18, gap: 14 },
  title: {
    color: PACE.text,
    fontFamily: FONTS.displayBlackItalic,
    fontSize: 38,
    lineHeight: 40,
    letterSpacing: -1.2,
    marginTop: 4,
  },
  titleAccent: { color: PACE.orange },
  headerRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  homeBtn: {
    paddingHorizontal: 12, paddingVertical: 6,
    borderRadius: 12,
    backgroundColor: PACE.surface,
    borderColor: PACE.border, borderWidth: 1,
  },
  homeBtnLabel: {
    color: PACE.text,
    fontFamily: FONTS.monoBold,
    fontSize: 11,
    letterSpacing: 0.5,
    textTransform: "uppercase",
  },
  row: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 12,
    paddingVertical: 6,
  },
  username: { color: PACE.text, fontFamily: FONTS.displayBold, fontSize: 14 },
  actions: { flexDirection: "row", gap: 6 },
  btn: {
    paddingHorizontal: 10, paddingVertical: 6,
    borderRadius: 12, borderWidth: 1, borderColor: PACE.border,
  },
  accept: { backgroundColor: "rgba(61,214,140,0.18)", borderColor: "rgba(61,214,140,0.55)" },
  decline: { backgroundColor: PACE.surface },
  danger: { backgroundColor: "rgba(255,77,77,0.12)", borderColor: "rgba(255,77,77,0.45)" },
  btnLabel: {
    color: PACE.text,
    fontFamily: FONTS.monoBold,
    fontSize: 11,
    letterSpacing: 0.5,
    textTransform: "uppercase",
  },
  pending: { color: PACE.textDim, fontFamily: FONTS.mono, fontSize: 11 },
  muted: { color: PACE.textDim, fontFamily: FONTS.display, fontSize: 13 },
});
