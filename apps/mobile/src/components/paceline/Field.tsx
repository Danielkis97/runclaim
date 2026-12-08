import type { TextInputProps } from "react-native";
import { StyleSheet, Text, TextInput, View } from "react-native";
import { FONTS, PACE } from "../../theme/paceline";

type Props = TextInputProps & {
  label: string;
  hint?: string;
  trailing?: string;
};

export function Field({ label, hint, trailing, style, ...rest }: Props) {
  return (
    <View style={styles.wrap}>
      <View style={styles.labelRow}>
        <Text style={styles.label}>{label}</Text>
        {trailing && <Text style={styles.trailing}>{trailing}</Text>}
      </View>
      <TextInput
        placeholderTextColor={PACE.textFaint}
        style={[styles.input, style]}
        {...rest}
      />
      {hint && <Text style={styles.hint}>{hint}</Text>}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    backgroundColor: PACE.surface,
    borderColor: PACE.border,
    borderRadius: 16,
    borderWidth: 1,
    paddingHorizontal: 16,
    paddingVertical: 10,
    gap: 4,
  },
  labelRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  label: {
    color: PACE.textFaint,
    fontFamily: FONTS.mono,
    fontSize: 10,
    letterSpacing: 1,
    textTransform: "uppercase",
  },
  trailing: {
    color: PACE.orange,
    fontFamily: FONTS.monoBold,
    fontSize: 11,
    letterSpacing: 0.6,
    textTransform: "uppercase",
  },
  input: {
    color: PACE.text,
    fontFamily: FONTS.display,
    fontSize: 16,
    paddingVertical: 4,
    minHeight: 30,
  },
  hint: {
    color: PACE.textFaint,
    fontFamily: FONTS.mono,
    fontSize: 10,
    letterSpacing: 0.5,
  },
});
