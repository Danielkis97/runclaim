import { useState } from "react";
import { ActivityIndicator, Modal, Pressable, StyleSheet, Text, TextInput, View } from "react-native";
import { importTrack } from "../services/routesApi";
import { FONTS, PACE } from "../theme/paceline";

type Props = {
  visible: boolean;
  onClose: () => void;
  onImported: (activityId: string) => void;
};

// Paste-based importer. Users who exported from Strava / Garmin paste the
// GPX or TCX XML; we POST it to /activities/import and route them to the
// resulting activity. No file picker — keeps the dependency surface flat.
export function ImportTrackModal({ visible, onClose, onImported }: Props) {
  const [content, setContent] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit() {
    setError(null);
    setBusy(true);
    try {
      const result = await importTrack(content.trim());
      setContent("");
      onImported(result.activity_id);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <View style={styles.backdrop}>
        <View style={styles.sheet}>
          <Text style={styles.kicker}>IMPORT</Text>
          <Text style={styles.title}>GPX / TCX <Text style={styles.titleAccent}>einfügen</Text>.</Text>
          <Text style={styles.hint}>
            Inhalt der Datei aus Strava / Garmin / Komoot hier einfügen. Der Server analysiert sie wie eine normale Activity.
          </Text>
          <TextInput
            value={content}
            onChangeText={setContent}
            multiline
            placeholder="<?xml version=&quot;1.0&quot;...?><gpx ...>"
            placeholderTextColor={PACE.textFaint}
            style={styles.input}
          />
          {error && <Text style={styles.error}>{error}</Text>}
          <View style={styles.row}>
            <Pressable onPress={onClose} style={[styles.btn, styles.btnGhost]} disabled={busy}>
              <Text style={styles.btnGhostLabel}>Abbrechen</Text>
            </Pressable>
            <Pressable
              onPress={submit}
              disabled={busy || content.trim().length < 20}
              style={[styles.btn, styles.btnPrimary, (busy || content.trim().length < 20) && styles.btnDisabled]}
            >
              {busy ? <ActivityIndicator color="#0B0D12" /> : <Text style={styles.btnPrimaryLabel}>Importieren</Text>}
            </Pressable>
          </View>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: "rgba(11,13,18,0.85)", justifyContent: "flex-end" },
  sheet: { backgroundColor: PACE.surface, borderTopLeftRadius: 18, borderTopRightRadius: 18, padding: 18, gap: 8, maxHeight: "90%" },
  kicker: { color: PACE.orange, fontFamily: FONTS.monoBold, fontSize: 11, letterSpacing: 1.2 },
  title: { color: PACE.text, fontFamily: FONTS.displayBlackItalic, fontSize: 28, letterSpacing: -1 },
  titleAccent: { color: PACE.orange },
  hint: { color: PACE.textDim, fontFamily: FONTS.display, fontSize: 13, marginBottom: 4 },
  input: {
    minHeight: 220,
    color: PACE.text,
    fontFamily: FONTS.mono,
    fontSize: 11,
    backgroundColor: PACE.surface2,
    borderColor: PACE.border,
    borderWidth: 1,
    borderRadius: 14,
    padding: 10,
    textAlignVertical: "top",
  },
  error: { color: PACE.danger, fontFamily: FONTS.displaySemiBold, fontSize: 12 },
  row: { flexDirection: "row", gap: 8, marginTop: 4 },
  btn: { flexGrow: 1, flexBasis: 0, paddingVertical: 12, borderRadius: 14, alignItems: "center", justifyContent: "center" },
  btnGhost: { backgroundColor: PACE.surface2, borderColor: PACE.border, borderWidth: 1 },
  btnGhostLabel: { color: PACE.textDim, fontFamily: FONTS.monoBold, fontSize: 12 },
  btnPrimary: { backgroundColor: PACE.orange },
  btnPrimaryLabel: { color: "#0B0D12", fontFamily: FONTS.displaySemiBold, fontSize: 13 },
  btnDisabled: { opacity: 0.45 },
});
