import { useEffect, useRef } from "react";
import { Animated, Easing, StyleSheet, Text, View, type StyleProp, type ViewStyle } from "react-native";
import { FONTS, PACE } from "../../theme/paceline";

type Props = {
  size?: number;
  days?: number;
  style?: StyleProp<ViewStyle>;
};

// Pulsing fire emoji with a glow + optional Jersey day-count next to it.
// Spec: paceline-anim.jsx:244. Use on Home streak block + Motivation modal.
export function StreakFire({ size = 24, days, style }: Props) {
  const pulse = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(pulse, { toValue: 1, duration: 450, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
        Animated.timing(pulse, { toValue: 0, duration: 450, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [pulse]);

  const scale = pulse.interpolate({ inputRange: [0, 1], outputRange: [1, 1.15] });
  const translate = pulse.interpolate({ inputRange: [0, 1], outputRange: [0, -1] });

  return (
    <View style={[styles.wrap, style]}>
      <Animated.Text
        style={[
          styles.fire,
          { fontSize: size, transform: [{ scale }, { translateY: translate }] },
        ]}
      >
        🔥
      </Animated.Text>
      {days != null && (
        <Text style={[styles.days, { fontSize: size * 0.7 }]}>{days}</Text>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { flexDirection: "row", alignItems: "center", gap: 4 },
  fire: {
    // RN doesn't support CSS filter:drop-shadow on Text. The emoji has its
    // own colour glow built in on iOS; we add a faint orange textShadow
    // for Android parity.
    textShadowColor: "rgba(255,107,26,0.55)",
    textShadowRadius: 6,
    textShadowOffset: { width: 0, height: 0 },
  },
  days: {
    color: PACE.orange,
    fontFamily: FONTS.displayBlackItalic,
    letterSpacing: -0.3,
    includeFontPadding: false,
  },
});
