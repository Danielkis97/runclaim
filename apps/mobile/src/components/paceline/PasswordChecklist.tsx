import { StyleSheet, Text, View } from "react-native";
import { FONTS, PACE } from "../../theme/paceline";
import { PASSWORD_RULES } from "../../services/authErrorMessages";

type Props = {
  value: string;
};

export function PasswordChecklist({ value }: Props) {
  return (
    <View style={styles.wrap}>
      {PASSWORD_RULES.map((rule) => {
        const ok = rule.check(value);
        const empty = value.length === 0;
        return (
          <View key={rule.id} style={styles.row}>
            <Text
              style={[
                styles.mark,
                empty && styles.markIdle,
                !empty && (ok ? styles.markOk : styles.markBad),
              ]}
            >
              {empty ? "○" : ok ? "✓" : "·"}
            </Text>
            <Text style={[styles.label, !empty && ok && styles.labelOk]}>{rule.label}</Text>
          </View>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: 6, marginTop: 2 },
  row: { flexDirection: "row", alignItems: "center", gap: 8 },
  mark: {
    width: 14,
    fontFamily: FONTS.monoBold,
    fontSize: 13,
    textAlign: "center",
  },
  markIdle: { color: PACE.textFaint },
  markBad: { color: PACE.textDim },
  markOk: { color: PACE.teal },
  label: {
    color: PACE.textDim,
    fontFamily: FONTS.mono,
    fontSize: 11,
    letterSpacing: 0.4,
  },
  labelOk: { color: PACE.text },
});
