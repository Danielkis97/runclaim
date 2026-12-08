import { Pressable, StyleSheet, Text, View } from "react-native";

import { humanizeErrorMessage } from "../services/errorMessages";
import { FONTS, PACE, RADII } from "../theme/paceline";

/** Inline error block: a danger-tinted card with a clear icon and, optionally,
 * a retry affordance. `message` stays the only required prop so existing call
 * sites keep working unchanged. */
export function ErrorState({ message, onRetry }: { message: string; onRetry?: () => void }) {
  return (
    <View style={styles.card} accessibilityRole="alert">
      <View style={styles.headerRow}>
        <Text style={styles.icon}>⚠</Text>
        <Text style={styles.message}>{humanizeErrorMessage(message)}</Text>
      </View>
      {onRetry && (
        <Pressable
          onPress={onRetry}
          accessibilityRole="button"
          accessibilityLabel="Erneut versuchen"
          style={({ pressed }) => [styles.retry, pressed && styles.retryPressed]}
        >
          <Text style={styles.retryLabel}>Erneut versuchen</Text>
        </Pressable>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: "rgba(255,77,77,0.10)",
    borderColor: "rgba(255,77,77,0.35)",
    borderWidth: 1,
    borderRadius: RADII.md,
    gap: 10,
    padding: 14,
  },
  headerRow: { alignItems: "flex-start", flexDirection: "row", gap: 8 },
  icon: { color: PACE.danger, fontSize: 15, lineHeight: 20 },
  message: { color: "#FECACA", flex: 1, fontFamily: FONTS.displaySemiBold, fontSize: 14, lineHeight: 20 },
  retry: {
    alignSelf: "flex-start",
    backgroundColor: "rgba(255,77,77,0.18)",
    borderRadius: RADII.pill,
    paddingHorizontal: 14,
    paddingVertical: 7,
  },
  retryPressed: { opacity: 0.7 },
  retryLabel: { color: "#FECACA", fontFamily: FONTS.displayBold, fontSize: 13 },
});
