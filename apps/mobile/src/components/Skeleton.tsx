import { useEffect, useRef } from "react";
import { Animated, StyleSheet, View, type ViewStyle } from "react-native";
import { PACE } from "../theme/paceline";

type Props = {
  width?: number | `${number}%`;
  height?: number;
  borderRadius?: number;
  style?: ViewStyle;
};

// Single shimmer block — used standalone for thin runs of text or composed
// into multi-line cards via SkeletonCard / SkeletonRow below. The shimmer
// uses opacity rather than a moving gradient so it works identically on
// native iOS / Android and react-native-web without extra deps.
export function Skeleton({ width = "100%", height = 12, borderRadius = 6, style }: Props) {
  const opacity = useRef(new Animated.Value(0.4)).current;

  useEffect(() => {
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(opacity, { toValue: 0.9, duration: 700, useNativeDriver: true }),
        Animated.timing(opacity, { toValue: 0.4, duration: 700, useNativeDriver: true }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [opacity]);

  return (
    <Animated.View
      style={[
        styles.block,
        { width: width as number | `${number}%`, height, borderRadius, opacity },
        style,
      ]}
    />
  );
}

// Single-line list row matching the layout of RoutesScreen entries.
export function SkeletonRouteRow() {
  return (
    <View style={styles.row}>
      <View style={styles.rowIcon} />
      <View style={styles.rowBody}>
        <Skeleton width="55%" height={14} />
        <Skeleton width="80%" height={11} style={{ marginTop: 6 }} />
        <Skeleton width="35%" height={10} style={{ marginTop: 6 }} />
      </View>
    </View>
  );
}

// Leaderboard entry skeleton — matches the same shape as the data row so
// the screen height does not jump when real data arrives.
export function SkeletonLeaderboardRow() {
  return (
    <View style={styles.row}>
      <View style={styles.rankCol}>
        <Skeleton width={36} height={26} borderRadius={6} />
      </View>
      <View style={styles.rowBody}>
        <Skeleton width="50%" height={14} />
        <Skeleton width="75%" height={11} style={{ marginTop: 6 }} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  block: { backgroundColor: PACE.surface2 },
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    backgroundColor: PACE.surface,
    borderColor: PACE.border,
    borderWidth: 1,
    borderRadius: 16,
    padding: 14,
  },
  rowIcon: {
    width: 40,
    height: 40,
    borderRadius: 14,
    backgroundColor: PACE.surface2,
    borderColor: PACE.border,
    borderWidth: 1,
  },
  rowBody: { flex: 1 },
  rankCol: { width: 48 },
});
