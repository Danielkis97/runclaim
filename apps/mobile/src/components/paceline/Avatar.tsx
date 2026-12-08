import { StyleSheet, Text, View } from "react-native";
import { FONTS, PACE } from "../../theme/paceline";

type Props = {
  initials: string;
  color?: string;
  size?: number;
  // `dark` flips the text color to PACE.bg — used when the avatar
  // background is one of the bright accent colors (orange/yellow).
  dark?: boolean;
};

// Initials disc. Spec: shared.jsx:168. Used on leaderboards, feed cards,
// group lobby member rows, and the Live spectator pulse marker.
export function Avatar({ initials, color = PACE.surface2, size = 32, dark = false }: Props) {
  return (
    <View
      style={[
        styles.base,
        {
          width: size,
          height: size,
          borderRadius: size / 2,
          backgroundColor: color,
        },
      ]}
    >
      <Text
        style={[
          styles.text,
          {
            fontSize: size * 0.42,
            color: dark ? PACE.bg : PACE.text,
          },
        ]}
      >
        {initials.slice(0, 2).toUpperCase()}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  base: {
    alignItems: "center",
    justifyContent: "center",
    borderColor: PACE.border,
    borderWidth: 1,
  },
  text: {
    fontFamily: FONTS.displayBlackItalic,
    letterSpacing: -0.5,
    includeFontPadding: false,
  },
});
