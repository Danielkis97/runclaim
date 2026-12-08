import { StyleSheet, Text, View } from "react-native";
import type { TerritoryCell } from "../types/map";
import { ownerLabel } from "../services/mapFormatter";
import { formatPointsPerHour } from "../services/pointsFormatter";
import { StatusBadge } from "./StatusBadge";

export function TerritoryCellDetail({ cell }: { cell: TerritoryCell }) {
  const protectedHint = cell.status === "protected" && cell.protected_until ? `Protected until ${new Date(cell.protected_until).toLocaleString()}` : null;
  const statusHint = cell.status === "vulnerable" ? "Vulnerable now" : cell.status === "decayed" ? "Decayed - easier to take back" : protectedHint;
  return (
    <View style={styles.card}>
      <StatusBadge status={cell.status} />
      <Text style={styles.title}>{ownerLabel(cell)}</Text>
      <Text style={styles.text}>Cell {cell.h3_cell_id.slice(0, 8)}...</Text>
      <Text style={styles.text}>{formatPointsPerHour(cell.points_per_hour)}</Text>
      <Text style={styles.text}>Multiplier {cell.current_multiplier.toFixed(2)}</Text>
      <Text style={styles.text}>Owners {cell.lifetime_owner_count}</Text>
      {cell.privacy_status && <Text style={styles.text}>Privacy {cell.privacy_status}</Text>}
      {statusHint && <Text style={styles.hint}>{statusHint}</Text>}
      <Text style={styles.hint}>Run a valid loop through this area after protection ends to claim it.</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  card: { backgroundColor: "#0f172a", borderRadius: 12, gap: 5, padding: 14 },
  title: { color: "#f8fafc", fontSize: 18, fontWeight: "900" },
  text: { color: "#cbd5e1" },
  hint: { color: "#94a3b8", marginTop: 4 },
});
