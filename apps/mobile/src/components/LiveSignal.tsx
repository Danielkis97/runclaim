import { useEffect, useRef } from "react";
import { Animated, StyleSheet, View } from "react-native";

type Props = {
  active?: boolean;
};

export function LiveSignal({ active }: Props) {
  const one = useRef(new Animated.Value(0.45)).current;
  const two = useRef(new Animated.Value(0.75)).current;
  const three = useRef(new Animated.Value(0.55)).current;

  useEffect(() => {
    if (!active) return;
    const animation = Animated.loop(
      Animated.stagger(120, [pulse(one), pulse(two), pulse(three)]),
    );
    animation.start();
    return () => animation.stop();
  }, [active, one, three, two]);

  return (
    <View style={styles.wrap}>
      {[one, two, three].map((value, index) => (
        <Animated.View
          key={index}
          style={[
            styles.bar,
            {
              opacity: value,
              transform: [{ scaleY: value.interpolate({ inputRange: [0.45, 1], outputRange: [0.7, 1.25] }) }],
            },
          ]}
        />
      ))}
    </View>
  );
}

function pulse(value: Animated.Value) {
  return Animated.sequence([
    Animated.timing(value, { toValue: 1, duration: 520, useNativeDriver: true }),
    Animated.timing(value, { toValue: 0.45, duration: 520, useNativeDriver: true }),
  ]);
}

const styles = StyleSheet.create({
  wrap: { alignItems: "center", flexDirection: "row", gap: 5, height: 46, justifyContent: "center", width: 46 },
  bar: { backgroundColor: "#22c55e", borderRadius: 3, height: 28, width: 6 },
});
