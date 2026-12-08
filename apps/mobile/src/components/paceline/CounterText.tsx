import { useEffect, useRef, useState } from "react";
import { Animated, type StyleProp, type TextStyle } from "react-native";

type Props = {
  to: number;
  // Animation duration in ms. Default 1.2s matches paceline-anim.jsx:7.
  duration?: number;
  // Delay before counting starts.
  delay?: number;
  // Formatter — defaults to rounded integer with locale-grouping.
  format?: (n: number) => string;
  style?: StyleProp<TextStyle>;
  // Reset+restart when any of these change.
  deps?: ReadonlyArray<unknown>;
};

// Eased count-up text. Mirrors the design's CounterText (paceline-anim.jsx:28)
// using Animated.Value for native driver compatibility; we still listen for
// JS-side updates because text content has to change with the value.
export function CounterText({
  to,
  duration = 1200,
  delay = 0,
  format = (n) => Math.round(n).toLocaleString(),
  style,
  deps = [],
}: Props) {
  const anim = useRef(new Animated.Value(0)).current;
  const [displayed, setDisplayed] = useState(0);

  useEffect(() => {
    anim.setValue(0);
    setDisplayed(0);
    const id = anim.addListener(({ value }) => {
      setDisplayed(value * to);
    });
    const animation = Animated.timing(anim, {
      toValue: 1,
      duration,
      delay,
      // Bezier (.16,.84,.4,1) ~ approximated by `Animated.Easing.out(quad)`
      // for an expo-out feel without the dependency on Easing import.
      useNativeDriver: false,
    });
    animation.start();
    return () => {
      animation.stop();
      anim.removeListener(id);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [to, duration, delay, ...deps]);

  return <Animated.Text style={style}>{format(displayed)}</Animated.Text>;
}
