import { Modal, Pressable, StyleSheet, Text, View } from "react-native";
import Svg, { Circle, Path } from "react-native-svg";
import { Chip } from "./paceline/Chip";
import { FONTS, PACE } from "../theme/paceline";

type Props = { visible: boolean; onClose: () => void };

// Three-mode explainer surfaced from the "?" buttons on Home and Onboarding.
// The copy maps to ActivityTypeScreen.tsx — Walk/Power walk are `back`,
// Jog/Run are `loop`, and the Home tile labelled "Free" jumps into the full
// picker so the user can choose later.
export function ActivityModesHelp({ visible, onClose }: Props) {
  return (
    <Modal animationType="fade" transparent visible={visible} onRequestClose={onClose}>
      <Pressable style={styles.backdrop} onPress={onClose}>
        <Pressable style={styles.card} onPress={() => undefined}>
          <View style={styles.header}>
            <Chip kind="orange" size="sm">How modes work</Chip>
            <Pressable onPress={onClose} hitSlop={12}>
              <Text style={styles.close}>×</Text>
            </Pressable>
          </View>

          <Section
            color={PACE.orange}
            glyph={
              <Svg width={28} height={28} viewBox="0 0 22 22">
                <Circle cx={11} cy={11} r={7} stroke={PACE.orange} strokeWidth={2} fill="none" />
                <Circle cx={6} cy={11} r={1.6} fill={PACE.orange} />
              </Svg>
            }
            title="Loop · Jog / Run"
            body="Close a polygon by ending near where you started. The H3 hex cells inside become your turf, you score capture points and hold them until someone else runs a loop over them or 12h decay kicks in."
          />

          <Section
            color={PACE.teal}
            glyph={
              <Svg width={28} height={28} viewBox="0 0 22 22">
                <Path d="M3 8 H19 M3 14 H19" stroke={PACE.teal} strokeWidth={2} strokeLinecap="round" />
                <Path d="M16 5 L19 8 L16 11" stroke={PACE.teal} strokeWidth={2} fill="none" strokeLinecap="round" strokeLinejoin="round" />
                <Path d="M6 11 L3 14 L6 17" stroke={PACE.teal} strokeWidth={2} fill="none" strokeLinecap="round" strokeLinejoin="round" />
              </Svg>
            }
            title="Walk · Out & back"
            body="Linear or out-and-back routes don't close a polygon, so no turf is captured. You still log distance, pace and weekly km, perfect for casual sessions or maintaining a streak on bad-weather days."
          />

          <Section
            color={PACE.yellow}
            glyph={
              <Svg width={28} height={28} viewBox="0 0 22 22">
                <Path d="M3 11 H19" stroke={PACE.yellow} strokeWidth={2} strokeLinecap="round" />
                <Circle cx={6} cy={11} r={1.8} fill={PACE.yellow} />
                <Circle cx={11} cy={11} r={1.8} fill={PACE.yellow} />
                <Circle cx={16} cy={11} r={1.8} fill={PACE.yellow} />
              </Svg>
            }
            title="Walk-Capture · Touch"
            body="Walk through cells to claim them, keine geschlossene Schleife nötig. Eine Zelle gilt als erobert ab 30 s Aufenthalt ODER 50 m durchquerter Strecke. Touch-Captures geben 0.5× Punkte und sind nur 6 h geschützt; eigene Zellen haben 6 h Cooldown gegen back-and-forth-Spam."
          />

          <Section
            color={PACE.violet}
            glyph={
              <Svg width={28} height={28} viewBox="0 0 22 22">
                <Path d="M3 17 Q 7 4 11 11 T 19 5" stroke={PACE.violet} strokeWidth={2} strokeLinecap="round" fill="none" />
                <Circle cx={3} cy={17} r={1.4} fill={PACE.violet} />
                <Circle cx={19} cy={5} r={1.4} fill={PACE.violet} />
              </Svg>
            }
            title="Free · Decide later"
            body="Tap Start with Free selected and you pick the activity type on the next screen. Use this when you're not sure yet whether the route will be a loop or open, the app picks the right scoring path automatically."
          />

          <Text style={styles.footer}>
            Anti-cheat scoring runs on every activity regardless of mode. Capture only triggers when the loop is geometrically valid.
          </Text>
        </Pressable>
      </Pressable>
    </Modal>
  );
}

function Section({ color, glyph, title, body }: { color: string; glyph: React.ReactNode; title: string; body: string }) {
  return (
    <View style={styles.section}>
      <View style={styles.sectionHead}>
        {glyph}
        <Text style={[styles.sectionTitle, { color }]}>{title}</Text>
      </View>
      <Text style={styles.sectionBody}>{body}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.65)",
    justifyContent: "center",
    padding: 18,
  },
  card: {
    backgroundColor: PACE.surface,
    borderColor: PACE.borderHi,
    borderWidth: 1,
    borderRadius: 18,
    padding: 18,
    gap: 14,
  },
  header: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  close: { color: PACE.textDim, fontFamily: FONTS.displayBlack, fontSize: 28, lineHeight: 28, paddingHorizontal: 4 },
  section: { gap: 4 },
  sectionHead: { flexDirection: "row", alignItems: "center", gap: 10 },
  sectionTitle: { fontFamily: FONTS.displayBlackItalic, fontSize: 18, letterSpacing: -0.5 },
  sectionBody: { color: PACE.textDim, fontFamily: FONTS.display, fontSize: 13, lineHeight: 19, marginLeft: 38 },
  footer: {
    color: PACE.textFaint,
    fontFamily: FONTS.mono,
    fontSize: 11,
    letterSpacing: 0.3,
    lineHeight: 16,
    marginTop: 4,
    fontStyle: "italic",
  },
});
