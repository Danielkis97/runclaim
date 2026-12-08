import type { ReactNode } from "react";
import { StyleSheet, Text, View, type ViewStyle } from "react-native";
import { LinearGradient } from "expo-linear-gradient";
import { FONTS, PACE, RADII, SHADOW_CARD } from "../../theme/paceline";

type Variant = "default" | "hero";

type Props = {
  children: ReactNode;
  title?: string;
  style?: ViewStyle;
  // "hero" applies the RADII.lg corner + orange radial-glow overlay used
  // for the top-of-screen feature card in paceline-app.jsx:26-29.
  variant?: Variant;
};

export function Card({ children, title, style, variant = "default" }: Props) {
  if (variant === "hero") {
    return (
      <View style={[styles.heroCard, style]}>
        <LinearGradient
          colors={["rgba(255,107,26,0.18)", "rgba(255,107,26,0.04)", "rgba(255,107,26,0)"]}
          locations={[0, 0.5, 1]}
          start={{ x: 0.85, y: 0 }}
          end={{ x: 0.1, y: 1 }}
          style={styles.heroGlow}
          pointerEvents="none"
        />
        <View style={styles.heroContent}>
          {title && <Text style={styles.title}>{title}</Text>}
          {children}
        </View>
      </View>
    );
  }
  return (
    <View style={[styles.card, style]}>
      {title && <Text style={styles.title}>{title}</Text>}
      {children}
    </View>
  );
}

type RowProps = {
  label: string;
  value: string;
};

export function Row({ label, value }: RowProps) {
  return (
    <View style={styles.row}>
      <Text style={styles.rowLabel}>{label}</Text>
      <Text style={styles.rowValue}>{value}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: PACE.surface,
    borderColor: PACE.borderHi,
    borderWidth: 1,
    borderRadius: RADII.md,
    padding: 18,
    gap: 12,
    ...SHADOW_CARD,
  },
  heroCard: {
    backgroundColor: PACE.surface,
    borderColor: PACE.borderHi,
    borderWidth: 1,
    borderRadius: RADII.lg,
    overflow: "hidden",
    position: "relative",
    ...SHADOW_CARD,
  },
  heroGlow: {
    position: "absolute",
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
  },
  heroContent: {
    padding: 18,
    paddingBottom: 16,
    gap: 12,
  },
  title: {
    color: PACE.textFaint,
    fontFamily: FONTS.monoBold,
    fontSize: 10,
    letterSpacing: 1.4,
    textTransform: "uppercase",
  },
  row: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    gap: 12,
  },
  rowLabel: {
    color: PACE.textDim,
    fontFamily: FONTS.display,
    fontSize: 14,
    flexShrink: 1,
  },
  rowValue: {
    color: PACE.text,
    fontFamily: FONTS.displaySemiBold,
    fontSize: 14,
    textAlign: "right",
    flexShrink: 1,
  },
});
