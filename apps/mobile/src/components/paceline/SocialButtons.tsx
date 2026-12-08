import { Platform, Pressable, StyleSheet, Text, View } from "react-native";
import Svg, { Path, G } from "react-native-svg";
import { FONTS, PACE } from "../../theme/paceline";

// Apple ID sign-in is only meaningfully available on iOS through
// expo-apple-authentication. We still surface it on Android / Web in dev
// mode because the stub backend accepts the stub token from anywhere, but
// once we ship via EAS we'll want to hide it unless Platform.OS === "ios".
// For now the constant is a single switch the next session can flip.
const SHOW_APPLE_ON_NON_IOS = true;

type Props = {
  onApple: () => void;
  onGoogle: () => void;
  disabled?: boolean;
};

export function SocialButtons({ onApple, onGoogle, disabled }: Props) {
  const showApple = Platform.OS === "ios" || SHOW_APPLE_ON_NON_IOS;
  return (
    <View style={styles.wrap}>
      <View style={styles.dividerRow}>
        <View style={styles.line} />
        <Text style={styles.dividerText}>or continue with</Text>
        <View style={styles.line} />
      </View>
      <View style={styles.row}>
        {showApple && <Pressable
          accessibilityRole="button"
          disabled={disabled}
          onPress={onApple}
          style={({ pressed }) => [styles.btn, pressed && !disabled && styles.pressed, disabled && styles.disabled]}
        >
          <Svg width={18} height={20} viewBox="0 0 18 20">
            <Path
              d="M14.94 10.6c-.02-2.04 1.66-3.02 1.74-3.07-.95-1.39-2.43-1.58-2.96-1.6-1.26-.13-2.46.74-3.1.74-.64 0-1.63-.72-2.68-.7-1.38.02-2.65.8-3.36 2.03-1.43 2.48-.37 6.14 1.03 8.15.68.99 1.49 2.1 2.55 2.06 1.02-.04 1.41-.66 2.65-.66 1.23 0 1.59.66 2.67.64 1.1-.02 1.8-1 2.48-2 .78-1.14 1.1-2.25 1.12-2.3-.02-.01-2.15-.83-2.18-3.29zm-2.03-6.04c.56-.68.94-1.62.83-2.56-.81.03-1.78.54-2.36 1.22-.52.6-.98 1.56-.86 2.48.9.07 1.82-.46 2.39-1.14z"
              fill={PACE.text}
            />
          </Svg>
          <Text style={styles.label}>Apple</Text>
        </Pressable>}
        <Pressable
          accessibilityRole="button"
          disabled={disabled}
          onPress={onGoogle}
          style={({ pressed }) => [styles.btn, pressed && !disabled && styles.pressed, disabled && styles.disabled]}
        >
          <Svg width={20} height={20} viewBox="0 0 20 20">
            <G>
              <Path d="M19.6 10.23c0-.71-.06-1.39-.18-2.05H10v3.88h5.39c-.23 1.25-.94 2.32-2 3.03v2.51h3.23c1.89-1.74 2.98-4.31 2.98-7.37z" fill="#4285F4" />
              <Path d="M10 20c2.7 0 4.96-.9 6.62-2.42l-3.23-2.5c-.9.6-2.05.96-3.39.96-2.61 0-4.82-1.76-5.61-4.13H1.05v2.58A9.99 9.99 0 0010 20z" fill="#34A853" />
              <Path d="M4.39 11.91A6.01 6.01 0 014.07 10c0-.66.11-1.3.32-1.91V5.51H1.05A9.99 9.99 0 000 10c0 1.61.38 3.14 1.05 4.49l3.34-2.58z" fill="#FBBC05" />
              <Path d="M10 3.97c1.47 0 2.79.51 3.83 1.5l2.87-2.87C14.96.99 12.7 0 10 0 6.09 0 2.71 2.24 1.05 5.51l3.34 2.58C5.18 5.73 7.39 3.97 10 3.97z" fill="#EA4335" />
            </G>
          </Svg>
          <Text style={styles.label}>Google</Text>
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: 12, marginTop: 12 },
  dividerRow: { flexDirection: "row", alignItems: "center", gap: 10 },
  line: { flex: 1, height: 1, backgroundColor: PACE.border },
  dividerText: {
    color: PACE.textFaint,
    fontFamily: FONTS.monoBold,
    fontSize: 10,
    letterSpacing: 1,
    textTransform: "uppercase",
  },
  row: { flexDirection: "row", gap: 10 },
  btn: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 10,
    backgroundColor: PACE.surface,
    borderColor: PACE.border,
    borderWidth: 1,
    borderRadius: 14,
    minHeight: 52,
    paddingHorizontal: 18,
  },
  pressed: { opacity: 0.85 },
  disabled: { opacity: 0.45 },
  label: {
    color: PACE.text,
    fontFamily: FONTS.displayBlackItalic,
    fontSize: 14,
    letterSpacing: 0.4,
    textTransform: "uppercase",
  },
});
