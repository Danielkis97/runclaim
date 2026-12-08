import { useEffect, useRef } from "react";
import { Animated, Easing, StyleSheet, View, type StyleProp, type ViewStyle } from "react-native";
import { PACE } from "../../theme/paceline";

type Props = {
  color?: string;
  size?: number;
  style?: StyleProp<ViewStyle>;
};

// Tiny pulsing "live" indicator. The outer halo expands+fades while the
// inner core scales subtly. Spec: paceline-anim.jsx:257.
// Use inside "● Live" / "● REC" chips, friend-feed live markers.
export function HeartbeatDot({ color = PACE.orange, size = 8, style }: Props) {
  const halo = useRef(new Animated.Value(0)).current;
  const core = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    const haloLoop = Animated.loop(
      Animated.sequence([
        Animated.timing(halo, { toValue: 1, duration: 1400, easing: Easing.out(Easing.quad), useNativeDriver: true }),
        Animated.timing(halo, { toValue: 0, duration: 0, useNativeDriver: true }),
      ]),
    );
    const coreLoop = Animated.loop(
      Animated.sequence([
        Animated.timing(core, { toValue: 1, duration: 700, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
        Animated.timing(core, { toValue: 0, duration: 700, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
      ]),
    );
    haloLoop.start();
    coreLoop.start();
    return () => { haloLoop.stop(); coreLoop.stop(); };
  }, [halo, core]);

  const haloScale = halo.interpolate({ inputRange: [0, 1], outputRange: [0.8, 2] });
  const haloOpacity = halo.interpolate({ inputRange: [0, 1], outputRange: [1, 0] });
  const coreScale = core.interpolate({ inputRange: [0, 1], outputRange: [1, 1.25] });

  return (
    <View style={[{ width: size, height: size }, style]} pointerEvents="none">
      <Animated.View
        style={[
          styles.dot,
          {
            backgroundColor: color,
            width: size,
            height: size,
            borderRadius: size / 2,
            transform: [{ scale: haloScale }],
            opacity: haloOpacity,
          },
        ]}
      />
      <Animated.View
        style={[
          styles.dot,
          {
            backgroundColor: color,
            width: size,
            height: size,
            borderRadius: size / 2,
            transform: [{ scale: coreScale }],
          },
        ]}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  dot: { position: "absolute", top: 0, left: 0 },
});
