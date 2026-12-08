import { StyleSheet, Text, View, type StyleProp, type ViewStyle } from "react-native";
import { Jersey } from "./paceline/Jersey";
import { FONTS, PACE } from "../theme/paceline";

type Props = {
  label: string;
  value: string;
  accent?: string;
  // Style override for the outer card — lets call-sites tweak flex/basis
  // without forking the component. Most use the default 47% basis.
  style?: StyleProp<ViewStyle>;
};

// Generic stat cell used on Home, PostActivity scoreboard, etc. Jersey
// value on top, mono uppercase label below. Background is PACE.surface
// with a 12-radius border, 47% flex-basis so two stack per row in a
// flex-wrap container.
export function StatCell({ label, value, accent = PACE.text, style }: Props) {
  return (
    <View style={[styles.cell, style]}>
      <Jersey size={26} color={accent}>{value}</Jersey>
      <Text style={styles.label}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  cell: {
    flexGrow: 1,
    flexBasis: "47%",
    backgroundColor: PACE.surface,
    borderColor: PACE.border,
    borderWidth: 1,
    borderRadius: 16,
    paddingVertical: 12,
    paddingHorizontal: 14,
  },
  label: {
    color: PACE.textFaint,
    fontFamily: FONTS.monoBold,
    fontSize: 10,
    letterSpacing: 1,
    textTransform: "uppercase",
    marginTop: 6,
  },
});
