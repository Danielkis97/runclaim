import { StyleSheet, Text, View } from "react-native";
import type { GpsPoint } from "../types/gps";

type Props = {
  points: GpsPoint[];
};

export function ActivityMapPreview({ points }: Props) {
  const last = points[points.length - 1];
  return (
    <View style={styles.container}>
      <Text style={styles.title}>Route Preview</Text>
      <Text style={styles.text}>{points.length} GPS points</Text>
      <Text style={styles.text}>{last ? `${last.lat.toFixed(5)}, ${last.lng.toFixed(5)}` : "Waiting for GPS..."}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    backgroundColor: "#0f172a",
    borderColor: "#1e293b",
    borderRadius: 12,
    borderWidth: 1,
    height: 220,
    justifyContent: "flex-end",
    padding: 16,
  },
  title: { color: "#f8fafc", fontSize: 18, fontWeight: "800" },
  text: { color: "#94a3b8", marginTop: 4 },
});
