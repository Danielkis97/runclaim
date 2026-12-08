import { Pressable, ScrollView, StyleSheet, Text } from "react-native";
import { BUNDESLAENDER } from "../constants/bundeslaender";
import { FONTS, PACE } from "../theme/paceline";

type Props = { selected: string | null; onSelect: (code: string) => void; disabled?: boolean };

export function BundeslandPicker({ selected, onSelect, disabled }: Props) {
  return (
    <ScrollView style={styles.wrap} contentContainerStyle={styles.content} nestedScrollEnabled>
      {BUNDESLAENDER.map((b) => {
        const active = b.code === selected;
        return (
          <Pressable
            key={b.code}
            disabled={disabled}
            onPress={() => onSelect(b.code)}
            style={[styles.row, active && styles.rowActive, disabled && styles.rowDisabled]}
          >
            <Text style={[styles.name, active && styles.nameActive]}>{b.name}</Text>
            {active ? <Text style={styles.check}>✓</Text> : null}
          </Pressable>
        );
      })}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  wrap: { maxHeight: 360 },
  content: { gap: 6, paddingVertical: 4 },
  row: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingVertical: 12,
    paddingHorizontal: 14,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: PACE.border,
    backgroundColor: PACE.surface,
  },
  rowActive: { borderColor: PACE.orange, backgroundColor: "rgba(255,107,26,0.10)" },
  rowDisabled: { opacity: 0.5 },
  name: { color: PACE.text, fontFamily: FONTS.displaySemiBold, fontSize: 15 },
  nameActive: { color: PACE.orange, fontFamily: FONTS.displayBold },
  check: { color: PACE.orange, fontFamily: FONTS.displayBold, fontSize: 16 },
});
