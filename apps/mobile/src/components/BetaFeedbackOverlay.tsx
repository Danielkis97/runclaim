import { useState } from "react";
import {
  ActivityIndicator,
  Keyboard,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  TouchableWithoutFeedback,
  View,
} from "react-native";
import { APP_VERSION } from "../services/changelog";
import { submitBetaFeedback } from "../services/moderationApi";
import { useUserStore } from "../store/userStore";
import { FONTS, PACE } from "../theme/paceline";

// Floating "Bug" button visible only when `diagnosticsMode` is on. Tap
// opens a modal where the user types a note; submit POSTs to /moderation/
// beta-feedback. Mounted once at the navigation root.
export function BetaFeedbackOverlay() {
  const diagnosticsMode = useUserStore((s) => s.user.diagnosticsMode);
  const accessToken = useUserStore((s) => s.accessToken);
  const [open, setOpen] = useState(false);
  const [note, setNote] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [status, setStatus] = useState<"idle" | "ok" | "error">("idle");

  if (!accessToken || !diagnosticsMode) return null;

  async function submit() {
    if (!note.trim()) return;
    setSubmitting(true);
    setStatus("idle");
    try {
      await submitBetaFeedback({
        note: note.trim().slice(0, 2000),
        app_version: APP_VERSION,
        platform: Platform.OS,
      });
      setNote("");
      setStatus("ok");
      setTimeout(() => { setOpen(false); setStatus("idle"); }, 900);
    } catch {
      setStatus("error");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <>
      <Pressable
        onPress={() => setOpen(true)}
        style={styles.fab}
        hitSlop={12}
        accessibilityLabel="Beta-Feedback"
      >
        <Text style={styles.fabLabel}>!</Text>
      </Pressable>
      <Modal visible={open} transparent animationType="slide" onRequestClose={() => setOpen(false)}>
        {/* KeyboardAvoidingView lifts the sheet above the soft-keyboard so
            the input never sits under it. On iOS we use "padding" mode +
            insetAdjustment; Android handles it natively via the manifest
            but we still pass "height" to be safe in Expo Go. Tap on
            backdrop dismisses keyboard so the user can see the bottom
            buttons. */}
        <KeyboardAvoidingView
          behavior={Platform.OS === "ios" ? "padding" : "height"}
          style={styles.backdrop}
          keyboardVerticalOffset={Platform.OS === "ios" ? 0 : 24}
        >
          <TouchableWithoutFeedback onPress={Keyboard.dismiss}>
            <View style={styles.backdropTap} />
          </TouchableWithoutFeedback>
          <View style={styles.sheet}>
            <Text style={styles.kicker}>BETA-FEEDBACK</Text>
            <Text style={styles.title}>Was ist <Text style={styles.titleAccent}>kaputt</Text>?</Text>
            <Text style={styles.hint}>
              Kurz beschreiben was passiert ist. Wir sehen den Report in der Admin-Queue.
            </Text>
            <TextInput
              multiline
              value={note}
              onChangeText={setNote}
              placeholder="Crash beim Speichern, falsche Statistik, ..."
              placeholderTextColor={PACE.textFaint}
              style={styles.input}
              maxLength={2000}
              returnKeyType="done"
              blurOnSubmit
            />
            <Text style={styles.counter}>{note.length} / 2000</Text>
            {status === "ok" && <Text style={styles.statusOk}>Danke, Report ist drin.</Text>}
            {status === "error" && <Text style={styles.statusError}>Senden fehlgeschlagen.</Text>}
            <View style={styles.row}>
              <Pressable onPress={() => { Keyboard.dismiss(); setOpen(false); }} style={[styles.btn, styles.btnGhost]}>
                <Text style={styles.btnGhostLabel}>Abbrechen</Text>
              </Pressable>
              <Pressable
                onPress={() => { Keyboard.dismiss(); submit(); }}
                disabled={submitting || !note.trim()}
                style={[styles.btn, styles.btnPrimary, (submitting || !note.trim()) && styles.btnDisabled]}
              >
                {submitting ? <ActivityIndicator color="#0B0D12" /> : <Text style={styles.btnPrimaryLabel}>Senden</Text>}
              </Pressable>
            </View>
          </View>
        </KeyboardAvoidingView>
      </Modal>
    </>
  );
}

const styles = StyleSheet.create({
  fab: {
    position: "absolute",
    right: 16,
    bottom: 90,
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: PACE.orange,
    alignItems: "center",
    justifyContent: "center",
    shadowColor: "#000",
    shadowOpacity: 0.4,
    shadowRadius: 6,
    shadowOffset: { width: 0, height: 2 },
    elevation: 6,
    zIndex: 9999,
  },
  fabLabel: { color: "#0B0D12", fontFamily: FONTS.displayBlackItalic, fontSize: 24, lineHeight: 26 },
  backdrop: { flex: 1, backgroundColor: "rgba(11,13,18,0.85)", justifyContent: "flex-end" },
  backdropTap: { flex: 1 },
  sheet: { backgroundColor: PACE.surface, borderTopLeftRadius: 18, borderTopRightRadius: 18, padding: 20, gap: 8 },
  kicker: { color: PACE.orange, fontFamily: FONTS.monoBold, fontSize: 11, letterSpacing: 1.2 },
  title: { color: PACE.text, fontFamily: FONTS.displayBlackItalic, fontSize: 30, letterSpacing: -1 },
  titleAccent: { color: PACE.orange },
  hint: { color: PACE.textDim, fontFamily: FONTS.display, fontSize: 13, marginBottom: 6 },
  input: {
    minHeight: 120,
    color: PACE.text,
    fontFamily: FONTS.display,
    fontSize: 14,
    backgroundColor: PACE.surface2,
    borderColor: PACE.border,
    borderWidth: 1,
    borderRadius: 14,
    padding: 12,
    textAlignVertical: "top",
  },
  counter: { color: PACE.textFaint, fontFamily: FONTS.monoBold, fontSize: 10, letterSpacing: 0.6, alignSelf: "flex-end" },
  statusOk: { color: PACE.teal, fontFamily: FONTS.displaySemiBold, fontSize: 13 },
  statusError: { color: PACE.danger, fontFamily: FONTS.displaySemiBold, fontSize: 13 },
  row: { flexDirection: "row", gap: 8, marginTop: 6 },
  btn: { flexGrow: 1, flexBasis: 0, paddingVertical: 12, borderRadius: 14, alignItems: "center", justifyContent: "center" },
  btnGhost: { backgroundColor: PACE.surface2, borderColor: PACE.border, borderWidth: 1 },
  btnGhostLabel: { color: PACE.textDim, fontFamily: FONTS.monoBold, fontSize: 12, letterSpacing: 0.5 },
  btnPrimary: { backgroundColor: PACE.orange },
  btnPrimaryLabel: { color: "#0B0D12", fontFamily: FONTS.displaySemiBold, fontSize: 14 },
  btnDisabled: { opacity: 0.45 },
});
