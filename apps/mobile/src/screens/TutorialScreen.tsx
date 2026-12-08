import type { NativeStackScreenProps } from "@react-navigation/native-stack";
import { useRef, useState } from "react";
import {
  Dimensions,
  type LayoutChangeEvent,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
  Pressable,
  SafeAreaView,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import Svg, { Circle, Line, Path, Polyline, Rect } from "react-native-svg";
import { Chip } from "../components/paceline/Chip";
import { PrimaryButton } from "../components/PrimaryButton";
import { useT } from "../i18n/strings";
import type { RootStackParamList } from "../navigation/AppNavigator";
import { useUserStore } from "../store/userStore";
import { FONTS, PACE } from "../theme/paceline";
import { useResponsive } from "../theme/responsive";

type Props = NativeStackScreenProps<RootStackParamList, "Tutorial">;

type ChipKind = "orange" | "teal" | "yellow" | "violet";

type Slide = {
  chipKey: string;
  titleKey: string;
  bodyKey: string;
  chipKind: ChipKind;
  glyph: (color: string) => React.ReactNode;
  accent: string;
};

function loopGlyph(color: string) {
  return (
    <Svg width={84} height={84} viewBox="0 0 84 84">
      <Circle cx={42} cy={42} r={28} stroke={color} strokeWidth={4} fill="none" />
      <Circle cx={14} cy={42} r={5} fill={color} />
    </Svg>
  );
}

function walkGlyph(color: string) {
  return (
    <Svg width={84} height={84} viewBox="0 0 84 84">
      <Line x1={14} y1={42} x2={70} y2={42} stroke={color} strokeWidth={4} strokeLinecap="round" />
      <Polyline points="60,30 70,42 60,54" stroke={color} strokeWidth={4} fill="none" strokeLinecap="round" strokeLinejoin="round" />
      <Polyline points="24,54 14,42 24,30" stroke={color} strokeWidth={4} fill="none" strokeLinecap="round" strokeLinejoin="round" />
    </Svg>
  );
}

function touchGlyph(color: string) {
  return (
    <Svg width={84} height={84} viewBox="0 0 84 84">
      <Path d="M10 42 H74" stroke={color} strokeWidth={3} strokeLinecap="round" opacity={0.6} />
      <Circle cx={20} cy={42} r={6} fill={color} />
      <Circle cx={42} cy={42} r={6} fill={color} />
      <Circle cx={64} cy={42} r={6} fill={color} />
      <Path d="M14 22 H30 V62 H14 Z" stroke={color} strokeWidth={2} fill="none" opacity={0.4} />
      <Path d="M36 22 H52 V62 H36 Z" stroke={color} strokeWidth={2} fill="none" opacity={0.4} />
      <Path d="M58 22 H74 V62 H58 Z" stroke={color} strokeWidth={2} fill="none" opacity={0.4} />
    </Svg>
  );
}

function captureGlyph(color: string) {
  return (
    <Svg width={84} height={84} viewBox="0 0 84 84">
      <Rect x={18} y={18} width={48} height={48} rx={6} stroke={color} strokeWidth={3} fill={color + "22"} />
      <Path d="M58 18 L72 4" stroke={color} strokeWidth={3} strokeLinecap="round" />
      <Polyline points="62,4 72,4 72,14" stroke={color} strokeWidth={3} fill="none" strokeLinecap="round" />
      <Circle cx={42} cy={42} r={6} fill={color} />
    </Svg>
  );
}

function friendsGlyph(color: string) {
  return (
    <Svg width={84} height={84} viewBox="0 0 84 84">
      <Circle cx={30} cy={42} r={18} fill={color + "33"} stroke={color} strokeWidth={3} />
      <Circle cx={56} cy={42} r={18} fill={color + "22"} stroke={color} strokeWidth={3} />
      <Path d="M30 42 L56 42" stroke={color} strokeWidth={2} opacity={0.5} />
    </Svg>
  );
}

function teamsGlyph(_color: string) {
  return (
    <Svg width={84} height={84} viewBox="0 0 84 84">
      <Circle cx={26} cy={26} r={12} fill="#FF6B1A" />
      <Circle cx={58} cy={26} r={12} fill="#3DD68C" />
      <Circle cx={26} cy={58} r={12} fill="#7C5BFF" />
      <Circle cx={58} cy={58} r={12} fill="#FFD700" />
    </Svg>
  );
}

function groupsGlyph(color: string) {
  return (
    <Svg width={84} height={84} viewBox="0 0 84 84">
      <Circle cx={42} cy={42} r={26} stroke={color} strokeWidth={3} fill={color + "1A"} />
      <Path d="M42 28 V56 M28 42 H56" stroke={color} strokeWidth={4} strokeLinecap="round" />
    </Svg>
  );
}

const SLIDES: Slide[] = [
  { chipKey: "tutorial.loop.chip", titleKey: "tutorial.loop.title", bodyKey: "tutorial.loop.body", chipKind: "orange", glyph: loopGlyph, accent: PACE.orange },
  { chipKey: "tutorial.walk.chip", titleKey: "tutorial.walk.title", bodyKey: "tutorial.walk.body", chipKind: "teal", glyph: walkGlyph, accent: PACE.teal },
  { chipKey: "tutorial.touch.chip", titleKey: "tutorial.touch.title", bodyKey: "tutorial.touch.body", chipKind: "yellow", glyph: touchGlyph, accent: PACE.yellow },
  { chipKey: "tutorial.capture.chip", titleKey: "tutorial.capture.title", bodyKey: "tutorial.capture.body", chipKind: "orange", glyph: captureGlyph, accent: PACE.orange },
  { chipKey: "tutorial.friends.chip", titleKey: "tutorial.friends.title", bodyKey: "tutorial.friends.body", chipKind: "violet", glyph: friendsGlyph, accent: PACE.violet },
  { chipKey: "tutorial.teams.chip", titleKey: "tutorial.teams.title", bodyKey: "tutorial.teams.body", chipKind: "teal", glyph: teamsGlyph, accent: PACE.teal },
  { chipKey: "tutorial.groups.chip", titleKey: "tutorial.groups.title", bodyKey: "tutorial.groups.body", chipKind: "violet", glyph: groupsGlyph, accent: PACE.violet },
];

export function TutorialScreen({ navigation }: Props) {
  const t = useT();
  const { fs } = useResponsive();
  const setTutorialSeen = useUserStore((s) => s.setTutorialSeen);
  const scrollRef = useRef<ScrollView>(null);
  const [idx, setIdx] = useState(0);
  // Measure the ACTUAL pager width instead of Dimensions.get("window"): inside
  // the web PhoneFrame (and on split-screen) the window is wider than the
  // rendered app, so window-width slides overflowed and clipped the title/body
  // off the right edge. onLayout always reflects the real container.
  const [pagerWidth, setPagerWidth] = useState(Dimensions.get("window").width);
  const onPagerLayout = (e: LayoutChangeEvent) => {
    const w = e.nativeEvent.layout.width;
    if (w > 0 && Math.abs(w - pagerWidth) > 1) setPagerWidth(w);
  };
  const screenWidth = pagerWidth;

  const isLast = idx === SLIDES.length - 1;

  function finish() {
    setTutorialSeen(true);
    navigation.replace("Home");
  }

  function next() {
    if (isLast) {
      finish();
      return;
    }
    const target = (idx + 1) * screenWidth;
    scrollRef.current?.scrollTo({ x: target, animated: true });
    setIdx(idx + 1);
  }

  function onMomentumEnd(e: NativeSyntheticEvent<NativeScrollEvent>) {
    const nextIdx = Math.round(e.nativeEvent.contentOffset.x / screenWidth);
    if (nextIdx !== idx) setIdx(nextIdx);
  }

  return (
    <SafeAreaView style={styles.safe}>
      <View style={styles.dotRow}>
        {SLIDES.map((_, i) => (
          <View key={i} style={[styles.dot, i === idx && styles.dotActive]} />
        ))}
      </View>

      <ScrollView
        ref={scrollRef}
        horizontal
        pagingEnabled
        showsHorizontalScrollIndicator={false}
        onMomentumScrollEnd={onMomentumEnd}
        onLayout={onPagerLayout}
        style={styles.scroller}
      >
        {SLIDES.map((slide, i) => (
          <View key={slide.chipKey} style={[styles.slide, { width: screenWidth }]}>
            <View style={styles.slideBody}>
              <Chip kind={slide.chipKind} size="sm">
                {t("tutorial.step")} {i + 1} / {SLIDES.length} · {t(slide.chipKey)}
              </Chip>
              <View style={styles.glyphWrap}>{slide.glyph(slide.accent)}</View>
              <Text
                style={[styles.title, { fontSize: fs(38), lineHeight: fs(42) }]}
                adjustsFontSizeToFit
                numberOfLines={2}
                minimumFontScale={0.7}
              >
                {t(slide.titleKey)}
              </Text>
              <Text style={styles.text}>{t(slide.bodyKey)}</Text>
            </View>
          </View>
        ))}
      </ScrollView>

      <View style={styles.actions}>
        <PrimaryButton onPress={next}>
          {isLast ? t("common.start") : t("common.next")}
        </PrimaryButton>
        {!isLast && (
          <Pressable onPress={finish} hitSlop={8} style={styles.skipBtn}>
            <Text style={styles.skipText}>{t("common.skip")}</Text>
          </Pressable>
        )}
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: PACE.bg, justifyContent: "space-between" },
  dotRow: { flexDirection: "row", gap: 6, paddingHorizontal: 24, paddingTop: 20 },
  dot: { width: 18, height: 4, borderRadius: 2, backgroundColor: PACE.surface2 },
  dotActive: { backgroundColor: PACE.orange, width: 24 },
  scroller: { flex: 1 },
  slide: { flex: 1, paddingHorizontal: 28, paddingVertical: 16 },
  slideBody: { flex: 1, justifyContent: "center", alignItems: "center", gap: 16 },
  glyphWrap: { alignItems: "center", marginBottom: 4 },
  title: {
    color: PACE.text,
    fontFamily: FONTS.displayBlackItalic,
    fontSize: 38,
    lineHeight: 42,
    letterSpacing: -1.3,
    textAlign: "center",
  },
  text: { color: PACE.textDim, fontFamily: FONTS.display, fontSize: 16, lineHeight: 24, textAlign: "center" },
  actions: { paddingHorizontal: 24, paddingBottom: 24, gap: 10 },
  skipBtn: { alignSelf: "center", paddingVertical: 8, paddingHorizontal: 12 },
  skipText: { color: PACE.textDim, fontFamily: FONTS.monoBold, fontSize: 12, letterSpacing: 0.6 },
});
