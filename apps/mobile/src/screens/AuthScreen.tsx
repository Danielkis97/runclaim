import type { NativeStackScreenProps } from "@react-navigation/native-stack";
import { useState } from "react";
import { Pressable, SafeAreaView, ScrollView, StyleSheet, Text, View } from "react-native";
import { Chip } from "../components/paceline/Chip";
import { Field } from "../components/paceline/Field";
import { PaceMark } from "../components/paceline/PaceMark";
import { SocialButtons } from "../components/paceline/SocialButtons";
import { PrimaryButton } from "../components/PrimaryButton";
import { useToast } from "../components/Toast";
import type { RootStackParamList } from "../navigation/AppNavigator";
import { login } from "../services/authApi";
import { humanizeAuthError } from "../services/authErrorMessages";
import { signInWithApple, signInWithGoogle } from "../services/oauthApi";
import { useUserStore } from "../store/userStore";
import { FONTS, PACE } from "../theme/paceline";
import { useResponsive } from "../theme/responsive";

type Props = NativeStackScreenProps<RootStackParamList, "Auth">;

export function AuthScreen({ navigation }: Props) {
  const setAuth = useUserStore((state) => state.setAuth);
  const { showToast } = useToast();
  const { fs } = useResponsive();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [submitting, setSubmitting] = useState(false);

  async function submit() {
    setSubmitting(true);
    try {
      const body = await login(email.trim(), password);
      setAuth(body.access_token, body.user);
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
    } catch (err) {
      showToast(humanizeAuthError((err as Error).message), "error");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <SafeAreaView style={styles.safe}>
      <ScrollView style={styles.scroll} contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <View style={styles.glowOrange} pointerEvents="none" />
        <View style={styles.glowViolet} pointerEvents="none" />

        <View style={styles.header}>
          <PaceMark size={32} />
          <Text style={styles.version}>v0.4</Text>
        </View>

        <View style={styles.spacer} />

        <Chip kind="ghost">Player · returning</Chip>
        <View style={styles.titleWrap}>
          <Text style={[styles.title, { fontSize: fs(48), lineHeight: fs(50) }]}>Welcome back,</Text>
          <Text style={[styles.title, styles.titleAccent, { fontSize: fs(48), lineHeight: fs(50) }]}>runner.</Text>
        </View>
        <Text style={styles.subtitle}>Your turf hasn&apos;t moved, but rivals have been busy.</Text>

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
            editable={!submitting}
            label="Password"
            onChangeText={setPassword}
            placeholder="••••••••"
            secureTextEntry
            value={password}
          />
        </View>

        <PrimaryButton disabled={submitting || !email || !password} onPress={submit}>
          {submitting ? "Signing in →" : "Continue →"}
        </PrimaryButton>

        <SocialButtons disabled={submitting} onApple={() => handleOAuth("apple")} onGoogle={() => handleOAuth("google")} />

        <View style={styles.metaRow}>
          <Pressable onPress={() => !submitting && navigation.navigate("ForgotPassword")} disabled={submitting} style={styles.metaTouch}>
            <Text style={styles.metaDim}>Forgot password?</Text>
          </Pressable>
          <Pressable onPress={() => !submitting && navigation.navigate("Register")} style={styles.metaTouch}>
            <Text style={styles.metaLink}>Create account →</Text>
          </Pressable>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: PACE.bg },
  scroll: { flex: 1 },
  content: { paddingHorizontal: 24, paddingTop: 32, paddingBottom: 48, gap: 12, position: "relative", flexGrow: 1 },
  glowOrange: {
    position: "absolute",
    right: -160,
    top: -120,
    width: 360,
    height: 360,
    borderRadius: 180,
    backgroundColor: "rgba(255,107,26,0.18)",
  },
  glowViolet: {
    position: "absolute",
    left: -140,
    bottom: -60,
    width: 320,
    height: 320,
    borderRadius: 160,
    backgroundColor: "rgba(124,91,255,0.12)",
  },
  header: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  version: { color: PACE.textFaint, fontFamily: FONTS.mono, fontSize: 11, letterSpacing: 1 },
  spacer: { height: 56 },
  titleWrap: { marginTop: 4 },
  title: {
    color: PACE.text,
    fontFamily: FONTS.displayBlackItalic,
    fontSize: 48,
    lineHeight: 50,
    letterSpacing: -1.5,
  },
  titleAccent: { color: PACE.orange },
  subtitle: {
    color: PACE.textDim,
    fontFamily: FONTS.display,
    fontSize: 15,
    lineHeight: 22,
    marginTop: 8,
  },
  form: { marginTop: 22, gap: 10 },
  metaRow: { flexDirection: "row", justifyContent: "space-between", marginTop: 16 },
  metaTouch: { paddingVertical: 6, paddingHorizontal: 4 },
  metaDim: {
    color: PACE.textDim,
    fontFamily: FONTS.monoBold,
    fontSize: 12,
    letterSpacing: 0.5,
    textTransform: "uppercase",
  },
  metaLink: {
    color: PACE.text,
    fontFamily: FONTS.monoBold,
    fontSize: 12,
    letterSpacing: 0.5,
    textTransform: "uppercase",
  },
});
