import { StyleSheet, Text } from "react-native";
import { formatPoints } from "../services/pointsFormatter";

export function PointsBadge({ points }: { points: number }) {
  return <Text style={styles.badge}>{formatPoints(points)}</Text>;
}

const styles = StyleSheet.create({
  badge: { alignSelf: "flex-start", backgroundColor: "#14532d", borderRadius: 12, color: "#dcfce7", fontWeight: "900", padding: 8 },
});
