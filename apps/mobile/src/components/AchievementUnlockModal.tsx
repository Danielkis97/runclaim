import { useEffect, useState } from "react";
import { Modal, Pressable, StyleSheet, Text, View } from "react-native";
import Svg, { Defs, LinearGradient, Polygon, Stop, Text as SvgText } from "react-native-svg";
import { Confetti } from "./paceline/Confetti";
import { PulseRing } from "./paceline/PulseRing";
import { Sparkles } from "./paceline/Sparkles";
import { FONTS, PACE } from "../theme/paceline";

export type AchievementUnlockPayload = {
  key: string;
  title: string;
  description: string;
  tier: "bronze" | "silver" | "gold" | "legendary";
  // Optional numerical milestone shown big inside the hex badge (e.g.
  // "100" for the 100km club). Falls back to a tier letter if omitted.
  milestone?: string;
  // Optional sub-stat shown in the title block. Default mirrors the
  // achievement category, e.g. "LIFETIME DISTANCE MILESTONE".
  subtitle?: string;
};

type Props = {
  payload: AchievementUnlockPayload | null;
  onDismiss: () => void;
};

// Category → subtitle line shown under the title. Shared by the
// achievements list (tap-to-replay) and the post-run auto-fire so both
// paths read identically. Keep in sync with the backend AchievementDef
// categories (services/achievements.py).
export function subtitleForCategory(category: string | undefined): string {
  switch (category) {
    case "distance": return "Lifetime distance milestone";
    case "capture": return "Capture milestone";
    case "touch": return "Touch milestone";
    case "streak": return "Streak milestone";
    case "team": return "Team milestone";
    case "region": return "Region milestone";
    case "group": return "Group milestone";
    case "prestige": return "Saison-Auszeichnung";
    default: return "Achievement unlocked";
  }
}

const TIER_COLOR: Record<AchievementUnlockPayload["tier"], string> = {
  bronze: "#CD7F32",
  silver: "#C0C0C0",
  gold: PACE.yellow,
  legendary: PACE.violet,
};

// Full-bleed celebration moment. Spec: paceline-fun.jsx:6 (PaceAchievementUnlock).
// Layered backdrop: radial-orange gradient + radial-yellow accent + 18
// twinkling sparkles + 70 confetti pieces that re-burst when the user
// taps "REPLAY 🎉". Centre piece is an animated hex badge with three
// pulse rings expanding outward.
export function AchievementUnlockModal({ payload, onDismiss }: Props) {
  // Bump on dismiss/replay so the Confetti/Sparkle dep arrays restart.
  const [burstKey, setBurstKey] = useState(0);
  useEffect(() => {
    if (payload) setBurstKey((k) => k + 1);
  }, [payload]);

  if (!payload) return null;

  const tierColor = TIER_COLOR[payload.tier];
  const hexPoints = (cx: number, cy: number, r: number): string => {
    const pts: string[] = [];
    for (let i = 0; i < 6; i++) {
      const a = (Math.PI / 3) * i - Math.PI / 2;
      pts.push(`${cx + Math.cos(a) * r},${cy + Math.sin(a) * r}`);
    }
    return pts.join(" ");
  };
  const innerLabel = payload.milestone ?? payload.tier.charAt(0).toUpperCase();
  const labelFontSize = (payload.milestone ?? "").length >= 4 ? 36 : 56;

  return (
    <Modal visible transparent animationType="fade" onRequestClose={onDismiss}>
      <View style={styles.root}>
        {/* Backdrop atmosphere */}
        <View style={styles.glowOrange} pointerEvents="none" />
        <View style={styles.glowYellow} pointerEvents="none" />
        <View style={styles.sparkleHost} pointerEvents="none">
          <Sparkles count={18} color={PACE.yellow} width={360} height={780} sizeMin={2} sizeMax={6} />
          <Sparkles count={12} color="#FFFFFF" width={360} height={780} sizeMin={1.5} sizeMax={3} />
        </View>
        <View style={styles.confettiHost} pointerEvents="none">
          <Confetti count={60} originX={50} originY={28} trigger={burstKey} />
        </View>

        <View style={styles.content}>
          {/* Top header */}
          <View style={styles.topRow}>
            <View style={styles.kickerChip}>
              <Text style={styles.kickerChipLabel}>ACHIEVEMENT</Text>
            </View>
            <Pressable onPress={onDismiss} hitSlop={12}>
              <Text style={styles.closeGlyph}>✕</Text>
            </Pressable>
          </View>

          <View style={{ flex: 1 }} />

          {/* Hex badge with pulse rings */}
          <View style={styles.badgeWrap}>
            <PulseRing size={170} color={PACE.orange} durationSec={1.8} style={{ left: 5, top: 5 }} />
            <Svg width={160} height={160} viewBox="0 0 160 160">
              <Defs>
                <LinearGradient id="badgeGrad" x1="0" y1="0" x2="1" y2="1">
                  <Stop offset="0" stopColor={PACE.yellow} />
                  <Stop offset="1" stopColor={tierColor} />
                </LinearGradient>
              </Defs>
              <Polygon
                points={hexPoints(80, 80, 72)}
                fill="url(#badgeGrad)"
                stroke={PACE.yellow}
                strokeWidth={2.5}
              />
              <Polygon points={hexPoints(80, 80, 60)} fill="rgba(11,13,18,0.45)" />
              <SvgText
                x={80}
                y={80 + labelFontSize * 0.35}
                textAnchor="middle"
                fontFamily={FONTS.displayBlackItalic}
                fontSize={labelFontSize}
                fill={PACE.text}
              >
                {innerLabel}
              </SvgText>
            </Svg>
          </View>

          {/* Title block */}
          <View style={styles.titleBlock}>
            <View style={[styles.unlockedChip, { borderColor: tierColor, backgroundColor: `${tierColor}26` }]}>
              <Text style={[styles.unlockedLabel, { color: tierColor }]}>🏆 UNLOCKED</Text>
            </View>
            <Text style={styles.title}>{payload.title}</Text>
            <Text style={styles.subtitle}>
              {(payload.subtitle ?? payload.description).toUpperCase()}
            </Text>
          </View>

          <View style={{ flex: 1 }} />

          {/* Actions */}
          <View style={styles.actions}>
            <Pressable onPress={onDismiss} style={[styles.btn, styles.btnGhost]}>
              <Text style={styles.btnGhostLabel}>CLOSE</Text>
            </Pressable>
            <Pressable
              onPress={() => setBurstKey((k) => k + 1)}
              style={[styles.btn, styles.btnPrimary]}
            >
              <Text style={styles.btnPrimaryLabel}>REPLAY 🎉</Text>
            </Pressable>
          </View>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: PACE.bg, position: "relative", overflow: "hidden" },
  glowOrange: {
    position: "absolute",
    top: 100, left: 30, right: 30,
    height: 320, borderRadius: 200,
    backgroundColor: "rgba(255,107,26,0.30)",
  },
  glowYellow: {
    position: "absolute",
    top: 380, left: 60, right: 60,
    height: 240, borderRadius: 160,
    backgroundColor: "rgba(255,217,61,0.18)",
  },
  sparkleHost: { ...StyleSheet.absoluteFillObject },
  confettiHost: { ...StyleSheet.absoluteFillObject },

  content: {
    flex: 1,
    paddingTop: 60,
    paddingBottom: 30,
    paddingHorizontal: 22,
    zIndex: 1,
  },
  topRow: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  kickerChip: {
    paddingHorizontal: 10, paddingVertical: 4,
    borderRadius: 6,
    borderWidth: 1, borderColor: PACE.borderHi,
    backgroundColor: "rgba(11,13,18,0.5)",
  },
  kickerChipLabel: {
    color: PACE.textDim,
    fontFamily: FONTS.monoBold,
    fontSize: 10,
    letterSpacing: 1,
  },
  closeGlyph: { color: PACE.textDim, fontSize: 18 },

  badgeWrap: {
    width: 180, height: 180,
    alignSelf: "center",
    alignItems: "center", justifyContent: "center",
    position: "relative",
  },

  titleBlock: { alignItems: "center", gap: 6, marginTop: 22 },
  unlockedChip: {
    paddingHorizontal: 10, paddingVertical: 4,
    borderRadius: 6, borderWidth: 1,
  },
  unlockedLabel: {
    fontFamily: FONTS.monoBold,
    fontSize: 10,
    letterSpacing: 1,
  },
  title: {
    color: PACE.text,
    fontFamily: FONTS.displayBlackItalic,
    fontSize: 36,
    letterSpacing: -1.2,
    lineHeight: 38,
    textAlign: "center",
    marginTop: 4,
  },
  subtitle: {
    color: PACE.textDim,
    fontFamily: FONTS.monoBold,
    fontSize: 11,
    letterSpacing: 0.8,
    textAlign: "center",
    marginTop: 4,
  },

  actions: { flexDirection: "row", gap: 8 },
  btn: {
    paddingVertical: 14,
    borderRadius: 16,
    alignItems: "center",
  },
  btnGhost: {
    paddingHorizontal: 16,
    backgroundColor: "rgba(11,13,18,0.5)",
    borderWidth: 1, borderColor: PACE.borderHi,
  },
  btnGhostLabel: {
    color: PACE.text,
    fontFamily: FONTS.monoBold,
    fontSize: 11,
    letterSpacing: 0.8,
  },
  btnPrimary: {
    flex: 1,
    backgroundColor: PACE.orange,
  },
  btnPrimaryLabel: {
    color: "#0B0D12",
    fontFamily: FONTS.displayBlackItalic,
    fontSize: 14,
    letterSpacing: 0.4,
  },
});
