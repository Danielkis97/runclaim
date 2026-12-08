import { Linking, Pressable, StyleSheet, Text, View } from "react-native";
import { FONTS, PACE } from "../theme/paceline";

type Props = {
  onRetry?: () => void;
};

export function PermissionNotice({ onRetry }: Props) {
  return (
    <View style={styles.notice}>
      <View style={styles.bar} />
      <View style={styles.body}>
        <Text style={styles.title}>Location permission needed</Text>
        <Text style={styles.text}>
          RunClaim needs foreground location to record this activity. Open Settings, find this app, and set Location to “While Using”.
        </Text>
        <View style={styles.actions}>
          <Pressable onPress={() => Linking.openSettings()} style={({ pressed }) => [styles.btnPrimary, pressed && styles.pressed]}>
            <Text style={styles.btnPrimaryText}>Open settings →</Text>
          </Pressable>
          {onRetry && (
            <Pressable onPress={onRetry} style={({ pressed }) => [styles.btnGhost, pressed && styles.pressed]}>
              <Text style={styles.btnGhostText}>Retry</Text>
            </Pressable>
          )}
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  notice: {
    flexDirection: "row",
    backgroundColor: PACE.surface,
    borderColor: "rgba(255,217,61,0.45)",
    borderWidth: 1,
    borderRadius: 14,
    padding: 14,
    gap: 12,
  },
  bar: { width: 3, borderRadius: 2, backgroundColor: PACE.yellow },
  body: { flex: 1, gap: 8 },
  title: {
    color: PACE.text,
    fontFamily: FONTS.displayBlackItalic,
    fontSize: 16,
    letterSpacing: -0.3,
    textTransform: "uppercase",
  },
  text: {
    color: PACE.textDim,
    fontFamily: FONTS.display,
    fontSize: 13,
    lineHeight: 19,
  },
  actions: { flexDirection: "row", gap: 8, marginTop: 4 },
  btnPrimary: {
    backgroundColor: PACE.orange,
    borderRadius: 14,
    paddingHorizontal: 14,
    paddingVertical: 10,
  },
  btnPrimaryText: {
    color: "#0B0D12",
    fontFamily: FONTS.displayBlackItalic,
    fontSize: 12,
    letterSpacing: 0.4,
    textTransform: "uppercase",
  },
  btnGhost: {
    borderColor: PACE.border,
    borderWidth: 1,
    borderRadius: 14,
    paddingHorizontal: 14,
    paddingVertical: 10,
  },
  btnGhostText: {
    color: PACE.text,
    fontFamily: FONTS.displayBlackItalic,
    fontSize: 12,
    letterSpacing: 0.4,
    textTransform: "uppercase",
  },
  pressed: { opacity: 0.85 },
});
