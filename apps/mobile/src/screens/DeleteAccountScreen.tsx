import type { NativeStackScreenProps } from "@react-navigation/native-stack";
import { useState } from "react";
import { SafeAreaView, ScrollView, StyleSheet, Text, View } from "react-native";
import { Card } from "../components/paceline/Card";
import { Chip } from "../components/paceline/Chip";
import { Field } from "../components/paceline/Field";
import { PrimaryButton } from "../components/PrimaryButton";
import { useToast } from "../components/Toast";
import type { RootStackParamList } from "../navigation/AppNavigator";
import { confirmAccountDeletion } from "../services/authApi";
import { humanizeAuthError } from "../services/authErrorMessages";
import { useUserStore } from "../store/userStore";
import { FONTS, PACE } from "../theme/paceline";

type Props = NativeStackScreenProps<RootStackParamList, "DeleteAccount">;

// Final confirmation screen. Reached via two paths:
// 1. ProfileScreen "Konto löschen" → request-deletion → navigate here
// 2. Deep-link runclaim://delete?token=XYZ from the confirmation email
// Either way the user has to paste / verify the token and tap one final
// destructive button before anything is removed.
export function DeleteAccountScreen({ navigation, route }: Props) {
  const { showToast } = useToast();
  const clearAuth = useUserStore((state) => state.clearAuth);
  const authUser = useUserStore((state) => state.authUser);
  const [token, setToken] = useState(route.params?.token ?? "");
  const [submitting, setSubmitting] = useState(false);

  async function confirm() {
    setSubmitting(true);
    try {
      await confirmAccountDeletion(token.trim());
      showToast("Konto gelöscht.", "info");
      clearAuth();
      navigation.popToTop();
    } catch (error) {
      showToast(humanizeAuthError((error as Error).message), "error");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <SafeAreaView style={styles.safe}>
      <ScrollView contentContainerStyle={styles.content}>
        <Chip kind="orange" size="sm">Endgültig löschen</Chip>
        <Text style={styles.title}>
          <Text style={styles.titleAccent}>Letzter</Text>{"\n"}Schritt.
        </Text>
        <Text style={styles.body}>
          Du löschst gerade das Konto <Text style={styles.bodyEmphasis}>{authUser?.email ?? "?"}</Text>. Das entfernt unwiderruflich:
        </Text>
        <View style={styles.bullets}>
          <Bullet>Profil + Login-Daten</Bullet>
          <Bullet>Alle Aktivitäten und GPS-Punkte</Bullet>
          <Bullet>Gehaltene Cells (wandern wieder in den Neutral-Pool)</Bullet>
          <Bullet>Punkte und Leaderboard-Einträge</Bullet>
          <Bullet>Privacy-Zones</Bullet>
        </View>

        <Card title="Token aus der Bestätigungsmail">
          <Field
            autoCapitalize="none"
            editable={!submitting}
            hint="Wenn du über den Mail-Link kommst, ist das schon ausgefüllt."
            label="Token"
            onChangeText={setToken}
            placeholder="abc...xyz"
            value={token}
          />
          <PrimaryButton variant="danger" disabled={submitting || token.length < 16} onPress={confirm}>
            {submitting ? "Lösche →" : "Konto endgültig löschen"}
          </PrimaryButton>
          <PrimaryButton variant="secondary" disabled={submitting} onPress={() => navigation.goBack()}>
            Abbrechen
          </PrimaryButton>
        </Card>
      </ScrollView>
    </SafeAreaView>
  );
}

function Bullet({ children }: { children: React.ReactNode }) {
  return (
    <View style={styles.bulletRow}>
      <Text style={styles.bulletDot}>·</Text>
      <Text style={styles.bulletText}>{children}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: PACE.bg },
  content: { padding: 20, gap: 14, paddingBottom: 48 },
  title: {
    color: PACE.text,
    fontFamily: FONTS.displayBlackItalic,
    fontSize: 38,
    lineHeight: 40,
    letterSpacing: -1.2,
    marginTop: 4,
  },
  titleAccent: { color: PACE.danger },
  body: { color: PACE.textDim, fontFamily: FONTS.display, fontSize: 14, lineHeight: 21 },
  bodyEmphasis: { color: PACE.text, fontFamily: FONTS.displayBold },
  bullets: { gap: 4, paddingLeft: 4, marginTop: 4 },
  bulletRow: { flexDirection: "row", alignItems: "flex-start", gap: 6 },
  bulletDot: { color: PACE.danger, fontFamily: FONTS.displayBlack, fontSize: 16, lineHeight: 19, width: 10 },
  bulletText: { flex: 1, color: PACE.textDim, fontFamily: FONTS.display, fontSize: 13, lineHeight: 19 },
});
