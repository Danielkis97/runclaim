import type { NativeStackScreenProps } from "@react-navigation/native-stack";
import { useCallback, useEffect, useState } from "react";
import { Pressable, SafeAreaView, ScrollView, StyleSheet, Switch, Text, TextInput, View } from "react-native";
import { Card, Row } from "../components/paceline/Card";
import { PrimaryButton } from "../components/PrimaryButton";
import { useToast } from "../components/Toast";
import type { RootStackParamList } from "../navigation/AppNavigator";
import {
  connectStrava,
  disconnectStrava,
  getStravaAuthUrl,
  getStravaStatus,
  setStravaAutoPush,
  type StravaStatus,
} from "../services/stravaApi";
import { FONTS, PACE } from "../theme/paceline";

type Props = NativeStackScreenProps<RootStackParamList, "StravaConnect">;

export function StravaConnectScreen({ navigation }: Props) {
  const { showToast } = useToast();
  const [status, setStatus] = useState<StravaStatus | null>(null);
  const [mode, setMode] = useState<"stub" | "prod">("stub");
  const [busy, setBusy] = useState(false);
  const [stubAthleteId, setStubAthleteId] = useState("athlete-123");

  const refresh = useCallback(async () => {
    try {
      const next = await getStravaStatus();
      setStatus(next);
    } catch {
      // best-effort
    }
  }, []);

  useEffect(() => {
    refresh();
    getStravaAuthUrl()
      .then((res) => setMode(res.mode))
      .catch(() => undefined);
  }, [refresh]);

  async function connect() {
    if (busy) return;
    setBusy(true);
    try {
      // In stub mode we feed the backend a synthetic code. In prod mode this
      // screen would launch the Strava OAuth webview and receive a real `code`
      // via the redirect; that wiring lives behind the same connectStrava call.
      const code = mode === "stub" ? `stub:${stubAthleteId.trim()}` : "";
      if (!code) {
        showToast("Strava prod-Mode benötigt ein Auth-Code aus dem Webview.", "error");
        return;
      }
      const next = await connectStrava(code);
      setStatus(next);
      showToast("Strava verbunden.", "success");
    } catch (err) {
      showToast(`Strava connect failed: ${(err as Error).message}`, "error");
    } finally {
      setBusy(false);
    }
  }

  async function disconnect() {
    setBusy(true);
    try {
      await disconnectStrava();
      await refresh();
      showToast("Strava-Verbindung entfernt.", "success");
    } finally {
      setBusy(false);
    }
  }

  async function toggleAutoPush(value: boolean) {
    setBusy(true);
    try {
      const next = await setStravaAutoPush(value);
      setStatus(next);
    } catch {
      showToast("Auto-Push konnte nicht aktualisiert werden.", "error");
    } finally {
      setBusy(false);
    }
  }

  return (
    <SafeAreaView style={styles.safe}>
      <ScrollView contentContainerStyle={styles.content}>
        <View style={styles.headerRow}>
          <Pressable onPress={() => navigation.goBack()} style={styles.back}>
            <Text style={styles.backText}>← Back</Text>
          </Pressable>
          <Text style={styles.title}>Strava</Text>
        </View>

        <Text style={styles.subtitle}>
          Schiebe abgeschlossene Runs in deinen Strava-Account. Wir senden nur Summary-Daten
          (Distanz, Dauer, Pace), keine GPS-Spur.
        </Text>

        <Card title="Status">
          <Row label="Modus" value={mode === "stub" ? "Stub (Dev)" : "Prod (Strava OAuth)"} />
          <Row label="Verbunden" value={status?.linked ? "Ja" : "Nein"} />
          {status?.athlete_id && <Row label="Athlete-ID" value={status.athlete_id} />}
        </Card>

        {status?.linked ? (
          <>
            <Card title="Auto-Push">
              <View style={styles.toggleRow}>
                <Text style={styles.toggleLabel}>Runs automatisch zu Strava senden</Text>
                <Switch
                  value={status.auto_push}
                  onValueChange={toggleAutoPush}
                  disabled={busy}
                  trackColor={{ false: PACE.borderHi, true: PACE.orange }}
                />
              </View>
            </Card>
            <PrimaryButton variant="secondary" disabled={busy} onPress={disconnect}>
              Strava trennen →
            </PrimaryButton>
          </>
        ) : (
          <Card title={mode === "stub" ? "Stub-Verbindung" : "Strava OAuth"}>
            {mode === "stub" ? (
              <>
                <Text style={styles.hint}>
                  Im Dev-Modus genügt eine beliebige Athlete-ID. In Produktion öffnet sich an
                  dieser Stelle das Strava-Login.
                </Text>
                <TextInput
                  value={stubAthleteId}
                  onChangeText={setStubAthleteId}
                  placeholder="athlete-123"
                  placeholderTextColor={PACE.textFaint}
                  style={styles.input}
                  autoCapitalize="none"
                />
              </>
            ) : (
              <Text style={styles.hint}>
                Strava OAuth (Prod-Mode) benötigt eine eingerichtete Redirect-URI in der App.
                Aktuell nur über einen externen Browser möglich.
              </Text>
            )}
            <PrimaryButton disabled={busy} onPress={connect}>
              {busy ? "Verbinde →" : "Mit Strava verbinden →"}
            </PrimaryButton>
          </Card>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: PACE.bg },
  content: { padding: 18, gap: 14 },
  headerRow: { flexDirection: "row", alignItems: "center", gap: 12 },
  back: { paddingHorizontal: 12, paddingVertical: 6, borderRadius: 12, backgroundColor: PACE.surface, borderColor: PACE.border, borderWidth: 1 },
  backText: { color: PACE.text, fontFamily: FONTS.monoBold, fontSize: 11, letterSpacing: 0.5, textTransform: "uppercase" },
  title: { color: PACE.text, fontFamily: FONTS.displayBlackItalic, fontSize: 28, letterSpacing: -1 },
  subtitle: { color: PACE.textDim, fontFamily: FONTS.display, fontSize: 14, lineHeight: 20 },
  toggleRow: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", gap: 12 },
  toggleLabel: { color: PACE.text, fontFamily: FONTS.displaySemiBold, fontSize: 13, flexShrink: 1 },
  hint: { color: PACE.textDim, fontFamily: FONTS.display, fontSize: 13, lineHeight: 19 },
  input: {
    backgroundColor: PACE.surface2,
    borderColor: PACE.border,
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
    color: PACE.text,
    fontFamily: FONTS.mono,
    fontSize: 13,
  },
});
