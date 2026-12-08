import { useEffect, useMemo, useRef } from "react";
import { Animated, Easing, StyleSheet, View } from "react-native";
import Svg, { Path } from "react-native-svg";
import { PACE } from "../../theme/paceline";

// Hoist `Animated.createAnimatedComponent` to module scope so the wrapper
// class is created ONCE per app lifetime. Calling it inside the Sparkle
// render body would mint a fresh anonymous class on every re-render,
// remount the SVG node, restart the animation, and leak classes — found
// during code review (Sparkles.tsx:68 in the original implementation).
const AnimatedPath = Animated.createAnimatedComponent(Path);

type Props = {
  count?: number;
  color?: string;
  width?: number;
  height?: number;
  sizeMin?: number;
  sizeMax?: number;
};

type Dot = { x: number; y: number; size: number; delay: number };

// Twinkling 4-point stars scattered across an area. Spec: paceline-anim.jsx:131.
// Used as a background atmosphere on AchievementUnlock + Recap cinematic.
export function Sparkles({
  count = 14,
  color = PACE.yellow,
  width = 320,
  height = 200,
  sizeMin = 2,
  sizeMax = 5,
}: Props) {
  const dots = useMemo<Dot[]>(
    () =>
      new Array(count).fill(0).map(() => ({
        x: Math.random() * width,
        y: Math.random() * height,
        size: sizeMin + Math.random() * (sizeMax - sizeMin),
        delay: Math.random() * 2000,
      })),
    [count, width, height, sizeMin, sizeMax],
  );

  return (
    <View style={[styles.host, { width, height }]} pointerEvents="none">
      <Svg width={width} height={height} viewBox={`0 0 ${width} ${height}`}>
        {dots.map((d, i) => (
          <Sparkle key={i} dot={d} color={color} />
        ))}
      </Svg>
    </View>
  );
}

function Sparkle({ dot, color }: { dot: Dot; color: string }) {
  const t = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    const loop = Animated.loop(
      Animated.sequence([
        Animated.delay(dot.delay),
        Animated.timing(t, { toValue: 1, duration: 1200, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
        Animated.timing(t, { toValue: 0, duration: 1200, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [t, dot.delay]);

  const s = dot.size;
  // 4-point star path centred on (0,0); we translate into place via the
  // animated group's `translate` prop.
  const path = `M0 -${s} L${s * 0.35} -${s * 0.35} L${s} 0 L${s * 0.35} ${s * 0.35} L0 ${s} L-${s * 0.35} ${s * 0.35} L-${s} 0 L-${s * 0.35} -${s * 0.35} Z`;
  const opacity = t.interpolate({ inputRange: [0, 1], outputRange: [0, 1] });

  return (
    <AnimatedPath
      d={path}
      fill={color}
      transform={`translate(${dot.x} ${dot.y})`}
      opacity={opacity as unknown as number}
    />
  );
}

const styles = StyleSheet.create({
  host: { ...StyleSheet.absoluteFillObject },
});
