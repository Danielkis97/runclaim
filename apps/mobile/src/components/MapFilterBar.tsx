import { Pressable, ScrollView, StyleSheet, Text } from "react-native";
import { FONTS, PACE } from "../theme/paceline";
import type { MapFilter } from "../utils/mapStyles";

const FILTERS: MapFilter[] = ["all", "mine", "vulnerable", "protected", "decayed"];

export function MapFilterBar({ value, onChange }: { value: MapFilter; onChange: (value: MapFilter) => void }) {
  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      contentContainerStyle={styles.row}
    >
      {FILTERS.map((filter) => {
        const active = filter === value;
        return (
          <Pressable
            key={filter}
            onPress={() => onChange(filter)}
            style={[styles.chip, active && styles.chipActive]}
          >
            <Text style={[styles.label, active && styles.labelActive]}>{filter.toUpperCase()}</Text>
          </Pressable>
        );
      })}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  row: { gap: 6, paddingRight: 8 },
  chip: {
    paddingHorizontal: 13,
    paddingVertical: 8,
    borderRadius: 999,
    backgroundColor: "rgba(11,13,18,0.85)",
    borderColor: PACE.border,
    borderWidth: 1,
  },
  chipActive: {
    backgroundColor: PACE.orange,
    borderColor: PACE.orange,
  },
  label: {
    color: PACE.text,
    fontFamily: FONTS.monoBold,
    fontSize: 11,
    letterSpacing: 0.8,
  },
  labelActive: { color: "#0B0D12" },
});
