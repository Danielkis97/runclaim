import { Pressable, StyleSheet, Text } from "react-native";
import { FONTS, PACE } from "../theme/paceline";

type Props = {
  label: string;
  emoji: string;
  onPress: () => void;
};

// Compact tile used in Home's quick-action row (Stats / Trophy / Planner /
// Friends etc.). Square-ish with emoji on top + mono label below.
// Designed to flex in a row with `flexBasis: "22%"` so 4 fit on one line.
export function QuickAction({ label, emoji, onPress }: Props) {
  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => [styles.tile, pressed && styles.tilePressed]}
    >
      <Text style={styles.emoji}>{emoji}</Text>
      <Text style={styles.label}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  tile: {
    flexGrow: 1,
    flexBasis: "22%",
    backgroundColor: PACE.surface,
    borderColor: PACE.border,
    borderWidth: 1,
    borderRadius: 16,
    paddingVertical: 12,
    alignItems: "center",
    gap: 4,
  },
  tilePressed: { opacity: 0.7 },
  emoji: { fontSize: 20 },
  label: {
    color: PACE.textDim,
    fontFamily: FONTS.monoBold,
    fontSize: 10,
    letterSpacing: 0.6,
    textTransform: "uppercase",
  },
});
