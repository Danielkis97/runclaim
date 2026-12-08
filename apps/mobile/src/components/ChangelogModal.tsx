import { useEffect, useState } from "react";
import { Modal, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { APP_VERSION, unseenEntries, type ChangelogEntry } from "../services/changelog";
import { useUserStore } from "../store/userStore";
import { FONTS, PACE } from "../theme/paceline";

// Mounted once at the root, this component reads the persisted
// lastSeenChangelogVersion; when an entry newer than that exists in the
// bundle, it pops a modal. On first launch (no prior version stored) we
// just mark the current version as seen — we don't blast the user with
// the full history.
export function ChangelogModal() {
  const lastSeen = useUserStore((s) => s.user.lastSeenChangelogVersion);
  const setLastSeen = useUserStore((s) => s.setLastSeenChangelogVersion);
  const accessToken = useUserStore((s) => s.accessToken);
  const [entries, setEntries] = useState<ChangelogEntry[]>([]);
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    if (!accessToken) return;
    if (!lastSeen) {
      // First launch with this feature shipped — skip the modal but
      // remember that the user is current. They'll see the next release.
      setLastSeen(APP_VERSION);
      return;
    }
    const todo = unseenEntries(lastSeen);
    if (todo.length > 0) {
      setEntries(todo);
      setVisible(true);
    }
  }, [accessToken, lastSeen, setLastSeen]);

  function dismiss() {
    setVisible(false);
    setLastSeen(APP_VERSION);
  }

  if (!visible) return null;

  return (
    <Modal visible transparent animationType="fade" onRequestClose={dismiss}>
      <View style={styles.backdrop}>
        <View style={styles.sheet}>
          <Text style={styles.kicker}>WAS IST NEU</Text>
          <Text style={styles.title}>v{APP_VERSION}</Text>
          <ScrollView style={styles.list} contentContainerStyle={styles.listContent}>
            {entries.map((entry) => (
              <View key={entry.version} style={styles.entry}>
                <Text style={styles.entryTitle}>{entry.title}</Text>
                <Text style={styles.entryMeta}>v{entry.version} · {entry.date}</Text>
                {entry.bullets.map((bullet, i) => (
                  <Text key={i} style={styles.bullet}>• {bullet}</Text>
                ))}
              </View>
            ))}
          </ScrollView>
          <Pressable onPress={dismiss} style={styles.cta}>
            <Text style={styles.ctaLabel}>Verstanden →</Text>
          </Pressable>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: "rgba(11,13,18,0.85)", justifyContent: "center", padding: 20 },
  sheet: { backgroundColor: PACE.surface, borderColor: PACE.border, borderWidth: 1, borderRadius: 16, padding: 20, maxHeight: "85%" },
  kicker: { color: PACE.orange, fontFamily: FONTS.monoBold, fontSize: 11, letterSpacing: 1.2 },
  title: { color: PACE.text, fontFamily: FONTS.displayBlackItalic, fontSize: 34, letterSpacing: -1, marginTop: 4 },
  list: { marginTop: 14, marginBottom: 12 },
  listContent: { gap: 18 },
  entry: { gap: 4 },
  entryTitle: { color: PACE.text, fontFamily: FONTS.displaySemiBold, fontSize: 16 },
  entryMeta: { color: PACE.textFaint, fontFamily: FONTS.monoBold, fontSize: 10, letterSpacing: 0.8, marginBottom: 4 },
  bullet: { color: PACE.textDim, fontFamily: FONTS.display, fontSize: 13, lineHeight: 19 },
  cta: { backgroundColor: PACE.orange, paddingVertical: 12, borderRadius: 14, alignItems: "center" },
  ctaLabel: { color: "#0B0D12", fontFamily: FONTS.displaySemiBold, fontSize: 14, letterSpacing: 0.4 },
});
