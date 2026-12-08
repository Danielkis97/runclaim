import type { NativeStackScreenProps } from "@react-navigation/native-stack";
import { useState } from "react";
import { Pressable, SafeAreaView, ScrollView, StyleSheet, Text, View } from "react-native";
import { Chip } from "../components/paceline/Chip";
import { Field } from "../components/paceline/Field";
import { PaceMark } from "../components/paceline/PaceMark";
import { PasswordChecklist } from "../components/paceline/PasswordChecklist";
import { PrimaryButton } from "../components/PrimaryButton";
import { useToast } from "../components/Toast";
import type { RootStackParamList } from "../navigation/AppNavigator";
import { resetPassword } from "../services/authApi";
import { humanizeAuthError, passwordIsValid } from "../services/authErrorMessages";
import { FONTS, PACE } from "../theme/paceline";

type Props = NativeStackScreenProps<RootStackParamList, "ResetPassword">;

export function ResetPasswordScreen({ navigation, route }: Props) {
  const { showToast } = useToast();
  // Deep-link prefill (`runclaim://reset?token=XYZ`) lands here via the
  // route param; if it's missing the user can paste the token manually.
  const [token, setToken] = useState(route.params?.token ?? "");
  const [newPassword, setNewPassword] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const valid = token.length >= 16 && passwordIsValid(newPassword);

  async function submit() {
    setSubmitting(true);
    try {
      await resetPassword(token.trim(), newPassword);
      showToast("Passwort gesetzt. Bitte neu einloggen.", "success");
      navigation.navigate("Auth");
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
        <Chip kind="ghost">Neues Passwort</Chip>
        <Text style={styles.title}><Text style={styles.titleAccent}>Zurück</Text>{"\n"}im Rennen.</Text>
        <Text style={styles.subtitle}>
          Token aus der Reset-Mail einfügen und ein neues Passwort wählen.
        </Text>

        <View style={styles.form}>
          <Field
            autoCapitalize="none"
            editable={!submitting}
            label="Reset-Token"
            onChangeText={setToken}
            placeholder="abc...xyz"
            value={token}
          />
          <Field
            editable={!submitting}
            label="Neues Passwort"
            onChangeText={setNewPassword}
            placeholder="••••••••"
            secureTextEntry
            value={newPassword}
          />
          <PasswordChecklist value={newPassword} />
          <PrimaryButton disabled={submitting || !valid} onPress={submit}>
            {submitting ? "Setze →" : "Passwort setzen →"}
          </PrimaryButton>
        </View>

        <Pressable onPress={() => navigation.navigate("Auth")} style={styles.backLink}>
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
  backLink: { marginTop: 16, alignSelf: "flex-start", paddingVertical: 6 },
  backText: {
    color: PACE.textDim,
    fontFamily: FONTS.monoBold,
    fontSize: 12,
    letterSpacing: 0.5,
    textTransform: "uppercase",
  },
});
