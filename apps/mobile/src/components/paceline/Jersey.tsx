import type { ReactNode } from "react";
import { StyleSheet, Text } from "react-native";
import { FONTS, PACE } from "../../theme/paceline";

type Props = {
  children: ReactNode;
  size?: number;
  color?: string;
  italic?: boolean;
};

export function Jersey({ children, size = 64, color = PACE.text, italic = true }: Props) {
  return (
    <Text
      allowFontScaling={false}
      style={[
        styles.text,
        {
          fontSize: size,
          color,
          // Was 0.92 — the descender on italic digits like 9 / 4 / 7 was
          // getting clipped at the bottom of the line box. 1.1 keeps them
          // intact while still feeling tight.
          lineHeight: Math.round(size * 1.1),
          fontFamily: italic ? FONTS.displayBlackItalic : FONTS.displayBlack,
        },
      ]}
    >
      {children}
    </Text>
  );
}

const styles = StyleSheet.create({
  text: {
    letterSpacing: -1.2,
    includeFontPadding: false,
  },
});
