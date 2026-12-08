import { StyleSheet, Text, View } from "react-native";

type Props = {
  label: "Good" | "Okay" | "Poor";
};

export function GpsQualityBadge({ label }: Props) {
  return (
    <View style={[styles.badge, styles[label]]}>
      <Text style={styles.text}>GPS {label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  badge: { alignSelf: "flex-start", borderRadius: 12, paddingHorizontal: 10, paddingVertical: 6 },
  Good: { backgroundColor: "#166534" },
  Okay: { backgroundColor: "#854d0e" },
  Poor: { backgroundColor: "#7f1d1d" },
  text: { color: "#f8fafc", fontSize: 13, fontWeight: "700" },
});
