import { StyleSheet, Text } from "react-native";
import { formatRankMovement } from "../utils/rank";

export function RankMovement({ before, after }: { before: number | null; after: number | null }) {
  const text = formatRankMovement(before, after);
  return text ? <Text style={styles.text}>{text}</Text> : null;
}

const styles = StyleSheet.create({
  text: { color: "#22c55e", fontWeight: "800" },
});
