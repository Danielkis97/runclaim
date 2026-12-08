import { StyleSheet, Text, View } from "react-native";

type Props = {
  label: string;
  value: string;
};

export function StatTile({ label, value }: Props) {
  return (
    <View style={styles.tile}>
      <Text style={styles.value}>{value}</Text>
      <Text style={styles.label}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  tile: {
    backgroundColor: "#111827",
    borderColor: "#1f2937",
    borderRadius: 12,
    borderWidth: 1,
    flex: 1,
    minHeight: 86,
    padding: 14,
  },
  value: { color: "#f8fafc", fontSize: 24, fontWeight: "800" },
  label: { color: "#94a3b8", fontSize: 13, marginTop: 6 },
});
