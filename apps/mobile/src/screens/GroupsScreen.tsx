import type { NativeStackScreenProps } from "@react-navigation/native-stack";
import { useCallback, useEffect, useState } from "react";
import { Pressable, RefreshControl, SafeAreaView, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import { ErrorState } from "../components/ErrorState";
import { Card } from "../components/paceline/Card";
import { Chip } from "../components/paceline/Chip";
import { PrimaryButton } from "../components/PrimaryButton";
import { useToast } from "../components/Toast";
import type { RootStackParamList } from "../navigation/AppNavigator";
import { createGroup, joinGroupByCode, myGroups, type RunGroup } from "../services/groupsApi";
import { FONTS, PACE } from "../theme/paceline";

type Props = NativeStackScreenProps<RootStackParamList, "Groups">;

export function GroupsScreen({ navigation }: Props) {
  const { showToast } = useToast();
  const [groups, setGroups] = useState<RunGroup[]>([]);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [newName, setNewName] = useState("");
  const [joinCode, setJoinCode] = useState("");
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    setError(null);
    try {
      setGroups(await myGroups());
    } catch (err) {
      setError((err as Error).message || "load_failed");
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    await load();
    setRefreshing(false);
  }, [load]);

  async function submitCreate() {
    const name = newName.trim();
    if (!name || busy) return;
    setBusy(true);
    try {
      const group = await createGroup(name);
      setNewName("");
      navigation.navigate("GroupLobby", { groupId: group.id });
    } catch (err) {
      showToast(`Erstellen fehlgeschlagen: ${(err as Error).message}`, "error");
    } finally {
      setBusy(false);
    }
  }

  async function submitJoin() {
    const code = joinCode.trim();
    if (!code || busy) return;
    setBusy(true);
    try {
      const group = await joinGroupByCode(code);
      setJoinCode("");
      navigation.navigate("GroupLobby", { groupId: group.id });
    } catch (err) {
      const msg = (err as Error).message || "";
      if (msg.includes("404")) showToast("Code unbekannt.", "error");
      else if (msg.includes("409")) showToast("Diese Gruppe ist schon vorbei.", "error");
      else showToast(`Beitreten fehlgeschlagen: ${msg}`, "error");
    } finally {
      setBusy(false);
    }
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
          <Chip kind="ghost">Gruppen-Runs</Chip>
        </View>

        <Text style={styles.title}>Lauf <Text style={styles.titleAccent}>mit Crew</Text>.</Text>
        <Text style={styles.subtitle}>
          Erstelle eine Gruppe, teile den Code, ihr seht euch live auf der Karte. Capture-Credit
          wird in Stats geteilt; Cell-Owner bleibt der, der zuerst erobert.
        </Text>

        {error && <ErrorState message={error} onRetry={load} />}

        <Card title="Neue Gruppe">
          <TextInput
            value={newName}
            onChangeText={setNewName}
            placeholder="z.B. Sonntag-Crew"
            placeholderTextColor={PACE.textFaint}
            style={styles.input}
            maxLength={80}
          />
          <PrimaryButton variant="primary" disabled={busy || !newName.trim()} onPress={submitCreate}>
            {busy ? "Erstelle →" : "Gruppe erstellen →"}
          </PrimaryButton>
        </Card>

        <Card title="Beitreten">
          <TextInput
            value={joinCode}
            onChangeText={setJoinCode}
            placeholder="ABC123"
            placeholderTextColor={PACE.textFaint}
            style={styles.input}
            autoCapitalize="characters"
            maxLength={12}
          />
          <PrimaryButton variant="secondary" disabled={busy || !joinCode.trim()} onPress={submitJoin}>
            {busy ? "Trete bei →" : "Mit Code beitreten →"}
          </PrimaryButton>
        </Card>

        {groups.length > 0 && (
          <Card title={`Meine Gruppen (${groups.length})`}>
            {groups.map((g) => (
              <Pressable
                key={g.id}
                onPress={() => navigation.navigate("GroupLobby", { groupId: g.id })}
                style={styles.row}
              >
                <View style={{ flex: 1 }}>
                  <Text style={styles.rowName}>{g.name}</Text>
                  <Text style={styles.rowMeta}>
                    {g.members.length} Member · Code {g.invite_code}
                  </Text>
                </View>
                <Chip kind={g.status === "active" ? "orange" : "ghost"} size="sm">
                  {g.status === "active" ? "● Live" : "Lobby"}
                </Chip>
              </Pressable>
            ))}
          </Card>
        )}

        {groups.length === 0 && !error && (
          <Text style={styles.muted}>Noch keine offene Gruppe. Erstelle eine oder tritt mit einem Code bei.</Text>
        )}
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
  title: { color: PACE.text, fontFamily: FONTS.displayBlackItalic, fontSize: 40, lineHeight: 42, letterSpacing: -1.3, marginTop: 6 },
  titleAccent: { color: PACE.orange },
  subtitle: { color: PACE.textDim, fontFamily: FONTS.display, fontSize: 14, lineHeight: 20 },
  input: {
    backgroundColor: PACE.surface2,
    borderColor: PACE.border,
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
    color: PACE.text,
    fontFamily: FONTS.mono,
    fontSize: 14,
    marginBottom: 8,
  },
  row: { flexDirection: "row", alignItems: "center", paddingVertical: 8, gap: 8 },
  rowName: { color: PACE.text, fontFamily: FONTS.displaySemiBold, fontSize: 15 },
  rowMeta: { color: PACE.textDim, fontFamily: FONTS.mono, fontSize: 11, marginTop: 2 },
  muted: { color: PACE.textDim, fontFamily: FONTS.display, fontSize: 13 },
  error: { color: PACE.danger, fontFamily: FONTS.displaySemiBold, fontSize: 13 },
});
