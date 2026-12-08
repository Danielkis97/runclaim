import { useEffect, useMemo, useRef } from "react";
import { Animated, Easing, StyleSheet, View } from "react-native";
import { PACE } from "../../theme/paceline";

type Props = {
  count?: number;
  // Origin in percent of the container (0..100).
  originX?: number;
  originY?: number;
  colors?: string[];
  duration?: number;
  // Restart the burst when this changes.
  trigger?: unknown;
};

type Piece = {
  dx: number;
  dy: number;
  fall: number;
  color: string;
  size: number;
  spin: number;
  dur: number;
  delay: number;
};

const DEFAULT_COLORS = [PACE.orange, PACE.yellow, PACE.pink, PACE.violet, PACE.teal];

// Spec: paceline-anim.jsx:89. Bursts coloured particles upward+outward
// then lets gravity pull them down. Each piece picks its own arc, speed,
// spin, and fall distance.
export function Confetti({
  count = 40,
  originX = 50,
  originY = 30,
  colors = DEFAULT_COLORS,
  duration = 1800,
  trigger,
}: Props) {
  const pieces = useMemo<Piece[]>(() => {
    return new Array(count).fill(0).map((_, i) => {
      const angle = -Math.PI / 2 + (Math.random() - 0.5) * 1.4;
      const speed = 80 + Math.random() * 180;
      return {
        dx: Math.cos(angle) * speed,
        dy: Math.sin(angle) * speed,
        fall: 220 + Math.random() * 180,
        color: colors[i % colors.length],
        size: 4 + Math.random() * 5,
        spin: (Math.random() - 0.5) * 720,
        dur: duration * (0.7 + Math.random() * 0.6),
        delay: Math.random() * 100,
      };
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [count, trigger]);

  return (
    <View style={styles.host} pointerEvents="none">
      {pieces.map((p, i) => (
        <Particle key={`${i}-${String(trigger ?? "")}`} piece={p} originX={originX} originY={originY} />
      ))}
    </View>
  );
}

function Particle({ piece, originX, originY }: { piece: Piece; originX: number; originY: number }) {
  const t = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    // Capture the composite handle so we can stop() it on unmount. If the
    // parent unmounts mid-flight (e.g. nav-away from PostActivity before
    // the burst completes), dangling Animated.Value listeners would
    // otherwise log "setState on unmounted component" warnings and burn
    // JS bridge cycles for nothing. Found by code review.
    const anim = Animated.sequence([
      Animated.delay(piece.delay),
      Animated.timing(t, {
        toValue: 1,
        duration: piece.dur,
        easing: Easing.bezier(0.16, 0.84, 0.4, 1),
        useNativeDriver: true,
      }),
    ]);
    anim.start();
    return () => anim.stop();
  }, [t, piece]);

  const tx = t.interpolate({ inputRange: [0, 1], outputRange: [0, piece.dx] });
  const ty = t.interpolate({ inputRange: [0, 1], outputRange: [0, piece.dy + piece.fall] });
  const rotate = t.interpolate({ inputRange: [0, 1], outputRange: ["0deg", `${piece.spin}deg`] });
  const opacity = t.interpolate({ inputRange: [0, 0.7, 1], outputRange: [1, 1, 0] });

  return (
    <Animated.View
      style={{
        position: "absolute",
        left: `${originX}%`,
        top: `${originY}%`,
        width: piece.size,
        height: piece.size * 0.45,
        backgroundColor: piece.color,
        borderRadius: 1,
        transform: [{ translateX: tx }, { translateY: ty }, { rotate }],
        opacity,
      }}
    />
  );
}

const styles = StyleSheet.create({
  host: { ...StyleSheet.absoluteFillObject, overflow: "hidden" },
});
