import { ActivityIndicator, StyleSheet, Text, View } from "react-native";

import { FONTS, PACE } from "../theme/paceline";

/** Inline loading indicator: a spinner plus a dim status line. Self-contained
 * so it drops into a ScrollView or a card body without flexing full-screen. */
export function LoadingState({ message }: { message: string }) {
  return (
    <View style={styles.row} accessibilityRole="progressbar" accessibilityLabel={message}>
      <ActivityIndicator size="small" color={PACE.orange} />
      <Text style={styles.message}>{message}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { alignItems: "center", flexDirection: "row", gap: 10, paddingVertical: 12 },
  message: {
    color: PACE.textDim,
    fontFamily: FONTS.displaySemiBold,
    fontSize: 14,
  },
});
