import type { ReactNode } from "react";
import { StyleSheet, Text, View } from "react-native";
import { FONTS, PACE, RADII } from "../../theme/paceline";

export type ChipKind = "default" | "orange" | "pink" | "violet" | "yellow" | "teal" | "ghost" | "danger";
export type ChipSize = "sm" | "md";

type Props = {
  children: ReactNode;
  kind?: ChipKind;
  size?: ChipSize;
};

const PALETTES: Record<ChipKind, { bg: string; fg: string; border: string }> = {
  default: { bg: PACE.surface2, fg: PACE.text, border: PACE.border },
  orange: { bg: PACE.orange, fg: "#0B0D12", border: "transparent" },
  pink: { bg: "rgba(255,62,165,0.16)", fg: PACE.pink, border: "rgba(255,62,165,0.4)" },
  violet: { bg: "rgba(124,91,255,0.18)", fg: PACE.violet, border: "rgba(124,91,255,0.4)" },
  yellow: { bg: PACE.yellow, fg: "#0B0D12", border: "transparent" },
  teal: { bg: "rgba(61,214,140,0.16)", fg: PACE.teal, border: "rgba(61,214,140,0.4)" },
  ghost: { bg: "transparent", fg: PACE.textDim, border: PACE.border },
  danger: { bg: "rgba(255,77,77,0.14)", fg: PACE.danger, border: "rgba(255,77,77,0.4)" },
};

export function Chip({ children, kind = "default", size = "md" }: Props) {
  const palette = PALETTES[kind];
  const isSm = size === "sm";
  return (
    <View
      style={[
        styles.base,
        {
          backgroundColor: palette.bg,
          borderColor: palette.border,
          paddingHorizontal: isSm ? 8 : 10,
          paddingVertical: isSm ? 3 : 5,
        },
      ]}
    >
      <Text style={[styles.label, { color: palette.fg, fontSize: isSm ? 10 : 11 }]}>{children}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  base: {
    alignSelf: "flex-start",
    borderRadius: RADII.chip,
    borderWidth: 1,
  },
  label: {
    fontFamily: FONTS.monoBold,
    letterSpacing: 0.7,
    textTransform: "uppercase",
  },
});
