import { StyleSheet, Text, View } from "react-native";

import { FONTS, PACE, RADII } from "../theme/paceline";

/** Inline empty-state block: a soft surface card with an optional glyph above a
 * dim explanatory line. `message` stays the only required prop. */
export function EmptyState({ message, icon }: { message: string; icon?: string }) {
  return (
    <View style={styles.card}>
      {icon ? <Text style={styles.icon}>{icon}</Text> : null}
      <Text style={styles.message}>{message}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    alignItems: "center",
    backgroundColor: PACE.surface2,
    borderColor: PACE.border,
    borderWidth: 1,
    borderRadius: RADII.md,
    gap: 6,
    paddingHorizontal: 16,
    paddingVertical: 18,
  },
  icon: { fontSize: 24 },
  message: { color: PACE.textDim, fontFamily: FONTS.displayMedium, fontSize: 14, textAlign: "center" },
});
