import type { NativeStackScreenProps } from "@react-navigation/native-stack";
import { useState } from "react";
import { Pressable, SafeAreaView, ScrollView, StyleSheet, Text, View } from "react-native";
import { Chip } from "../components/paceline/Chip";
import { Field } from "../components/paceline/Field";
import { PaceMark } from "../components/paceline/PaceMark";
import { PasswordChecklist } from "../components/paceline/PasswordChecklist";
import { SocialButtons } from "../components/paceline/SocialButtons";
import { PrimaryButton } from "../components/PrimaryButton";
import { useToast } from "../components/Toast";
import type { RootStackParamList } from "../navigation/AppNavigator";
import { register } from "../services/authApi";
import { humanizeAuthError, passwordIsValid } from "../services/authErrorMessages";
import { signInWithApple, signInWithGoogle } from "../services/oauthApi";
import { useUserStore } from "../store/userStore";
import { FONTS, PACE } from "../theme/paceline";
import { useResponsive } from "../theme/responsive";

type Props = NativeStackScreenProps<RootStackParamList, "Register">;

export function RegisterScreen({ navigation }: Props) {
  const setAuth = useUserStore((state) => state.setAuth);
  const { showToast } = useToast();
  const { fs } = useResponsive();
  const [email, setEmail] = useState("");
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [ageConfirmed, setAgeConfirmed] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const valid =
    email.length > 0 &&
    username.length >= 3 &&
    username.length <= 40 &&
    passwordIsValid(password) &&
    ageConfirmed;

  async function submit() {
    setSubmitting(true);
    try {
      const body = await register(email.trim(), username.trim(), password, ageConfirmed);
      setAuth(body.access_token, body.user);
      showToast("Account created.", "success");
    } catch (err) {
      showToast(humanizeAuthError((err as Error).message), "error");
    } finally {
      setSubmitting(false);
    }
  }

  async function handleOAuth(provider: "apple" | "google") {
    setSubmitting(true);
    try {
      const body = provider === "apple" ? await signInWithApple() : await signInWithGoogle();
      setAuth(body.access_token, body.user);
      showToast("Account verknüpft.", "success");
    } catch (err) {
      showToast(humanizeAuthError((err as Error).message), "error");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <SafeAreaView style={styles.safe}>
      <ScrollView style={styles.scroll} contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <View style={styles.glow} pointerEvents="none" />

        <View style={styles.header}>
          <PaceMark size={32} />
        </View>

        <Chip kind="ghost">Player · new</Chip>
        <Text style={[styles.title, { fontSize: fs(44), lineHeight: fs(46) }]}>
          Pick your <Text style={styles.titleAccent}>name</Text>.
        </Text>
        <Text style={styles.subtitle}>One account works on every device that runs PACELINE.</Text>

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
          <Field
            autoCapitalize="none"
            editable={!submitting}
            hint="3–40 characters. Visible on leaderboards."
            label="Username"
            onChangeText={setUsername}
            placeholder="runner42"
            value={username}
          />
          <Field
            editable={!submitting}
            label="Password"
            onChangeText={setPassword}
            placeholder="••••••••"
            secureTextEntry
            value={password}
          />
          <PasswordChecklist value={password} />

          <Pressable style={styles.consentRow} onPress={() => setAgeConfirmed(!ageConfirmed)} disabled={submitting}>
            <View style={[styles.checkbox, ageConfirmed && styles.checkboxChecked]}>
              {ageConfirmed && <Text style={styles.checkmark}>✓</Text>}
            </View>
            <Text style={styles.consentText}>
              Ich bin mindestens 16 Jahre alt und stimme der Verarbeitung meiner Standortdaten zu (Art. 6 Abs. 1 lit. a DSGVO).{" "}
              <Text style={styles.consentLink} onPress={() => navigation.navigate("PrivacyPolicy")}>
                Datenschutz lesen →
              </Text>
            </Text>
          </Pressable>
        </View>

        <View style={styles.actions}>
          <PrimaryButton disabled={submitting || !valid} onPress={submit}>
            {submitting ? "Creating →" : "Register →"}
          </PrimaryButton>
          <PrimaryButton disabled={submitting} variant="secondary" onPress={() => navigation.goBack()}>
            Back to sign in
          </PrimaryButton>
        </View>

        <SocialButtons disabled={submitting} onApple={() => handleOAuth("apple")} onGoogle={() => handleOAuth("google")} />
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: PACE.bg },
  scroll: { flex: 1 },
  content: { paddingHorizontal: 24, paddingTop: 32, paddingBottom: 48, gap: 12, flexGrow: 1 },
  glow: {
    position: "absolute",
    right: -180,
    top: -160,
    width: 420,
    height: 420,
    borderRadius: 210,
    backgroundColor: "rgba(255,107,26,0.16)",
  },
  header: { flexDirection: "row", alignItems: "center", marginBottom: 24 },
  title: {
    color: PACE.text,
    fontFamily: FONTS.displayBlackItalic,
    fontSize: 44,
    lineHeight: 46,
    letterSpacing: -1.3,
    marginTop: 6,
  },
  titleAccent: { color: PACE.orange },
  subtitle: {
    color: PACE.textDim,
    fontFamily: FONTS.display,
    fontSize: 14,
    lineHeight: 22,
    marginTop: 6,
  },
  form: { marginTop: 22, gap: 10 },
  actions: { marginTop: 16, gap: 12 },
  consentRow: { flexDirection: "row", alignItems: "flex-start", gap: 10, marginTop: 6 },
  checkbox: {
    width: 22, height: 22, borderRadius: 6,
    borderColor: PACE.borderHi, borderWidth: 1.5,
    backgroundColor: "transparent",
    alignItems: "center", justifyContent: "center",
    marginTop: 1,
  },
  checkboxChecked: { backgroundColor: PACE.orange, borderColor: PACE.orange },
  checkmark: { color: "#0B0D12", fontFamily: FONTS.displayBlack, fontSize: 14, lineHeight: 16 },
  consentText: {
    flex: 1,
    color: PACE.textDim,
    fontFamily: FONTS.display,
    fontSize: 12,
    lineHeight: 17,
  },
  consentLink: {
    color: PACE.orange,
    fontFamily: FONTS.displayBold,
  },
});
