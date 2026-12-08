import type { ReactNode } from "react";
import { Pressable, StyleSheet, Text } from "react-native";
import { FONTS, PACE, RADII, SHADOW_ORANGE } from "../theme/paceline";

type Variant = "primary" | "secondary" | "danger" | "ghost";

type Props = {
  children: ReactNode;
  onPress: () => void;
  variant?: Variant;
  disabled?: boolean;
};

export function PrimaryButton({ children, onPress, variant = "primary", disabled }: Props) {
  const baseStyle =
    variant === "primary" ? styles.primary :
    variant === "secondary" ? styles.secondary :
    variant === "danger" ? styles.danger :
    styles.ghost;
  const textStyle =
    variant === "primary" ? styles.textOnOrange :
    variant === "danger" ? styles.textOnDanger :
    styles.textOnDark;
  return (
    <Pressable
      accessibilityRole="button"
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [
        styles.button,
        baseStyle,
        variant === "primary" && !disabled && SHADOW_ORANGE,
        disabled && styles.disabled,
        pressed && !disabled && styles.pressed,
      ]}
    >
      <Text style={[styles.text, textStyle]}>{children}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  button: {
    alignItems: "center",
    justifyContent: "center",
    minHeight: 52,
    paddingHorizontal: 22,
    borderRadius: RADII.lg,
    borderWidth: 1,
  },
  primary: { backgroundColor: PACE.orange, borderColor: "transparent" },
  secondary: { backgroundColor: PACE.surface, borderColor: PACE.border },
  danger: { backgroundColor: "rgba(255,77,77,0.14)", borderColor: "rgba(255,77,77,0.45)" },
  ghost: { backgroundColor: "transparent", borderColor: PACE.border },
  disabled: { opacity: 0.45 },
  pressed: { opacity: 0.85 },
  text: {
    fontFamily: FONTS.displayBlackItalic,
    fontSize: 16,
    letterSpacing: 0.6,
    textTransform: "uppercase",
  },
  textOnOrange: { color: "#0B0D12" },
  textOnDanger: { color: "#FF7A7A" },
  textOnDark: { color: PACE.text },
});
