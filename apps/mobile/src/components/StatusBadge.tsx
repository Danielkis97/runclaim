import { StyleSheet, Text } from "react-native";
import type { TerritoryCellStatus } from "../types/map";
import { getStatusLabel } from "../utils/mapStyles";

export function StatusBadge({ status }: { status: TerritoryCellStatus }) {
  return <Text style={[styles.badge, styles[status]]}>{getStatusLabel(status)}</Text>;
}

const styles = StyleSheet.create({
  badge: { alignSelf: "flex-start", borderRadius: 12, color: "#f8fafc", fontWeight: "800", overflow: "hidden", paddingHorizontal: 9, paddingVertical: 5 },
  protected: { backgroundColor: "#166534" },
  vulnerable: { backgroundColor: "#92400e" },
  decayed: { backgroundColor: "#475569" },
  private: { backgroundColor: "#334155" },
  neutral: { backgroundColor: "#374151" },
});
