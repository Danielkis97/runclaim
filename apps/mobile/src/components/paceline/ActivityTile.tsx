import { Pressable, StyleSheet, Text, View } from "react-native";
import Svg, { Circle, Path } from "react-native-svg";
import { FONTS, PACE, RADII } from "../../theme/paceline";

export type ActivityKind = "loop" | "back" | "free";

type Props = {
  kind: ActivityKind;
  label: string;
  sub: string;
  active?: boolean;
  onPress?: () => void;
};

function Glyph({ kind, color }: { kind: ActivityKind; color: string }) {
  if (kind === "loop") {
    return (
      <Svg width={22} height={22} viewBox="0 0 22 22">
        <Circle cx={11} cy={11} r={7} stroke={color} strokeWidth={2} fill="none" />
        <Circle cx={6} cy={11} r={1.6} fill={color} />
      </Svg>
    );
  }
  if (kind === "back") {
    return (
      <Svg width={22} height={22} viewBox="0 0 22 22">
        <Path d="M3 8 H19 M3 14 H19" stroke={color} strokeWidth={2} strokeLinecap="round" />
        <Path d="M16 5 L19 8 L16 11" stroke={color} strokeWidth={2} fill="none" strokeLinecap="round" strokeLinejoin="round" />
        <Path d="M6 11 L3 14 L6 17" stroke={color} strokeWidth={2} fill="none" strokeLinecap="round" strokeLinejoin="round" />
      </Svg>
    );
  }
  return (
    <Svg width={22} height={22} viewBox="0 0 22 22">
      <Path d="M3 17 Q 7 4 11 11 T 19 5" stroke={color} strokeWidth={2} strokeLinecap="round" fill="none" />
      <Circle cx={3} cy={17} r={1.4} fill={color} />
      <Circle cx={19} cy={5} r={1.4} fill={color} />
    </Svg>
  );
}

export function ActivityTile({ kind, label, sub, active = false, onPress }: Props) {
  const accent = active ? PACE.orange : PACE.text;
  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => [
        styles.tile,
        active && styles.activeTile,
        pressed && !active && styles.pressed,
      ]}
    >
      <Glyph kind={kind} color={accent} />
      <Text style={styles.label}>{label}</Text>
      <Text style={styles.sub}>{sub}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  tile: {
    flex: 1,
    padding: 12,
    borderRadius: RADII.sm,
    backgroundColor: "rgba(255,255,255,0.03)",
    borderColor: PACE.border,
    borderWidth: 1,
    gap: 6,
  },
  activeTile: {
    backgroundColor: "rgba(255,107,26,0.12)",
    borderColor: "rgba(255,107,26,0.55)",
  },
  pressed: { opacity: 0.7 },
  label: { color: PACE.text, fontFamily: FONTS.displayBold, fontSize: 13 },
  sub: {
    color: PACE.textDim,
    fontFamily: FONTS.mono,
    fontSize: 9,
    letterSpacing: 0.5,
    textTransform: "uppercase",
  },
});
