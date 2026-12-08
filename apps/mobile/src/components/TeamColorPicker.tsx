import { Pressable, StyleSheet, Text, View } from "react-native";
import { TEAM_COLORS, type TeamColor } from "../services/teamsApi";
import { FONTS, PACE } from "../theme/paceline";

type Props = {
  value: TeamColor | null;
  onChange: (color: TeamColor) => void;
  disabled?: boolean;
};

const COLOR_HEX: Record<TeamColor, string> = {
  orange: PACE.orange,
  teal: PACE.teal,
  violet: PACE.violet,
  yellow: PACE.yellow,
};

const COLOR_LABEL: Record<TeamColor, string> = {
  orange: "Orange",
  teal: "Teal",
  violet: "Violet",
  yellow: "Yellow",
};

export function TeamColorPicker({ value, onChange, disabled = false }: Props) {
  return (
    <View style={styles.row}>
      {TEAM_COLORS.map((color) => {
        const active = color === value;
        return (
          <Pressable
            key={color}
            onPress={() => !disabled && onChange(color)}
            style={[
              styles.swatch,
              { borderColor: active ? COLOR_HEX[color] : PACE.border },
              active && { backgroundColor: `${COLOR_HEX[color]}22` },
              disabled && styles.swatchDisabled,
            ]}
          >
            <View style={[styles.dot, { backgroundColor: COLOR_HEX[color] }]} />
            <Text style={[styles.label, active && { color: COLOR_HEX[color] }]}>
              {COLOR_LABEL[color]}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

export function teamColorHex(color: TeamColor | null | undefined): string | null {
  if (!color) return null;
  return COLOR_HEX[color] ?? null;
}

const styles = StyleSheet.create({
  row: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  swatch: {
    flexGrow: 1,
    flexBasis: "47%",
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: 14,
    borderWidth: 1,
    backgroundColor: PACE.surface,
  },
  swatchDisabled: { opacity: 0.5 },
  dot: { width: 14, height: 14, borderRadius: 7 },
  label: { color: PACE.text, fontFamily: FONTS.displaySemiBold, fontSize: 13 },
});
