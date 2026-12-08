import type { NativeStackScreenProps } from "@react-navigation/native-stack";
import { useState } from "react";
import { Pressable, SafeAreaView, ScrollView, StyleSheet, Text, View } from "react-native";
import { Chip } from "../components/paceline/Chip";
import { Field } from "../components/paceline/Field";
import { PaceMark } from "../components/paceline/PaceMark";
import { PrimaryButton } from "../components/PrimaryButton";
import { useToast } from "../components/Toast";
import type { RootStackParamList } from "../navigation/AppNavigator";
import { requestPasswordReset } from "../services/authApi";
import { humanizeAuthError } from "../services/authErrorMessages";
import { FONTS, PACE } from "../theme/paceline";

type Props = NativeStackScreenProps<RootStackParamList, "ForgotPassword">;

export function ForgotPasswordScreen({ navigation }: Props) {
  const { showToast } = useToast();
  const [email, setEmail] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [sent, setSent] = useState(false);

  async function submit() {
    setSubmitting(true);
    try {
      await requestPasswordReset(email.trim());
      setSent(true);
      showToast("Wenn die Adresse existiert, ist die Mail unterwegs.", "info");
    } catch (error) {
      showToast(humanizeAuthError((error as Error).message), "error");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <SafeAreaView style={styles.safe}>
      <ScrollView style={styles.scroll} contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <View style={styles.header}>
          <PaceMark size={32} />
        </View>
        <Chip kind="ghost">Passwort zurücksetzen</Chip>
        <Text style={styles.title}>Vergessen{"\n"}<Text style={styles.titleAccent}>passiert</Text>.</Text>
        <Text style={styles.subtitle}>
          Trag deine E-Mail-Adresse ein. Wir schicken dir einen Link, der eine Stunde gültig ist.
        </Text>

        {!sent && (
          <View style={styles.form}>
            <Field
              autoCapitalize="none"
              editable={!submitting}
              keyboardType="email-address"
              label="Email"
              onChangeText={setEmail}
              placeholder="you@example.com"
              value={email}
            />
            <PrimaryButton disabled={submitting || email.length === 0} onPress={submit}>
              {submitting ? "Sende →" : "Link anfordern →"}
            </PrimaryButton>
          </View>
        )}

        {sent && (
          <View style={styles.notice}>
            <Text style={styles.noticeTitle}>Mail unterwegs (sofern Adresse existiert)</Text>
            <Text style={styles.noticeBody}>
              Im Dev-Mode steht der Reset-Link im Backend-Log. Den Token in den nächsten Screen einfügen.
            </Text>
            <PrimaryButton onPress={() => navigation.navigate("ResetPassword", {})}>
              Token einlösen →
            </PrimaryButton>
          </View>
        )}

        <Pressable onPress={() => navigation.goBack()} style={styles.backLink}>
          <Text style={styles.backText}>← Zurück zum Login</Text>
        </Pressable>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: PACE.bg },
  scroll: { flex: 1 },
  content: { paddingHorizontal: 24, paddingTop: 32, paddingBottom: 48, gap: 12 },
  header: { flexDirection: "row", alignItems: "center", marginBottom: 16 },
  title: {
    color: PACE.text,
    fontFamily: FONTS.displayBlackItalic,
    fontSize: 44,
    lineHeight: 46,
    letterSpacing: -1.3,
    marginTop: 4,
  },
  titleAccent: { color: PACE.orange },
  subtitle: { color: PACE.textDim, fontFamily: FONTS.display, fontSize: 14, lineHeight: 22 },
  form: { marginTop: 18, gap: 10 },
  notice: {
    marginTop: 18,
    padding: 14,
    backgroundColor: "rgba(61,214,140,0.08)",
    borderColor: "rgba(61,214,140,0.35)",
    borderWidth: 1,
    borderRadius: 16,
    gap: 10,
  },
  noticeTitle: { color: PACE.teal, fontFamily: FONTS.displayBold, fontSize: 14 },
  noticeBody: { color: PACE.textDim, fontFamily: FONTS.display, fontSize: 12, lineHeight: 18 },
  backLink: { marginTop: 16, alignSelf: "flex-start", paddingVertical: 6 },
  backText: {
    color: PACE.textDim,
    fontFamily: FONTS.monoBold,
    fontSize: 12,
    letterSpacing: 0.5,
    textTransform: "uppercase",
  },
});
