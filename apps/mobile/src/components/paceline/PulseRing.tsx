import { useEffect, useRef } from "react";
import { Animated, Easing, StyleSheet, View, type StyleProp, type ViewStyle } from "react-native";
import { PACE } from "../../theme/paceline";

type Props = {
  size?: number;
  color?: string;
  durationSec?: number;
  style?: StyleProp<ViewStyle>;
};

// Three expanding rings that pulse outward at staggered phases. Spec:
// paceline-anim.jsx:155. Used on AchievementUnlock badge + Spectator marker.
export function PulseRing({ size = 80, color = PACE.orange, durationSec = 1.6, style }: Props) {
  return (
    <View style={[{ width: size, height: size, position: "absolute" }, style]} pointerEvents="none">
      <Ring size={size} color={color} duration={durationSec * 1000} delay={0} />
      <Ring size={size} color={color} duration={durationSec * 1000} delay={durationSec * 400} />
      <Ring size={size} color={color} duration={durationSec * 1000} delay={durationSec * 800} />
    </View>
  );
}

function Ring({ size, color, duration, delay }: { size: number; color: string; duration: number; delay: number }) {
  const t = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    const loop = Animated.loop(
      Animated.sequence([
        Animated.delay(delay),
        Animated.timing(t, {
          toValue: 1,
          duration,
          easing: Easing.out(Easing.quad),
          useNativeDriver: true,
        }),
        Animated.timing(t, { toValue: 0, duration: 0, useNativeDriver: true }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [t, duration, delay]);

  const scale = t.interpolate({ inputRange: [0, 1], outputRange: [0.3, 1.6] });
  const opacity = t.interpolate({ inputRange: [0, 1], outputRange: [0.9, 0] });

  return (
    <Animated.View
      style={[
        styles.ring,
        {
          width: size,
          height: size,
          borderRadius: size / 2,
          borderColor: color,
          transform: [{ scale }],
          opacity,
        },
      ]}
    />
  );
}

const styles = StyleSheet.create({
  ring: {
    position: "absolute",
    top: 0,
    left: 0,
    borderWidth: 2,
  },
});
