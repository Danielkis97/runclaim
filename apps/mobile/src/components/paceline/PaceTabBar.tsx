import { Pressable, StyleSheet, Text, View } from "react-native";
import Svg, { Circle, Path, Rect } from "react-native-svg";
import { FONTS, PACE, RADII, SHADOW_ORANGE } from "../../theme/paceline";

export type PaceTab = "home" | "map" | "run" | "board" | "me";

type Props = {
  active: PaceTab;
  onSelect: (tab: PaceTab) => void;
};

// 5-slot tab bar with a raised Run FAB in the middle slot. Active tab
// gets a 6x6 orange square dot above its label. Spec: paceline.jsx:142-178.
export function PaceTabBar({ active, onSelect }: Props) {
  return (
    <View style={styles.wrap}>
      <TabSlot active={active === "home"} onPress={() => onSelect("home")} label="HOME">
        <HomeIcon active={active === "home"} />
      </TabSlot>
      <TabSlot active={active === "map"} onPress={() => onSelect("map")} label="KARTE">
        <MapIcon active={active === "map"} />
      </TabSlot>
      <RunSlot active={active === "run"} onPress={() => onSelect("run")} />
      <TabSlot active={active === "board"} onPress={() => onSelect("board")} label="BOARD">
        <BoardIcon active={active === "board"} />
      </TabSlot>
      <TabSlot active={active === "me"} onPress={() => onSelect("me")} label="ICH">
        <MeIcon active={active === "me"} />
      </TabSlot>
    </View>
  );
}

function TabSlot({
  active,
  onPress,
  label,
  children,
}: {
  active: boolean;
  onPress: () => void;
  label: string;
  children: React.ReactNode;
}) {
  return (
    <Pressable onPress={onPress} hitSlop={8} style={styles.slot}>
      {active ? <View style={styles.activeDot} /> : <View style={styles.activeDotPlaceholder} />}
      {children}
      <Text style={[styles.label, active && styles.labelActive]}>{label}</Text>
    </Pressable>
  );
}

function RunSlot({ active, onPress }: { active: boolean; onPress: () => void }) {
  return (
    <Pressable onPress={onPress} hitSlop={10} style={styles.runSlot}>
      <View style={[styles.runButton, SHADOW_ORANGE]}>
        <Svg width={22} height={22} viewBox="0 0 22 22">
          <Path d="M5 18 L9 8 L13 14 L17 4" stroke="#0B0D12" strokeWidth={2.4} strokeLinecap="round" strokeLinejoin="round" fill="none" />
        </Svg>
      </View>
      <Text style={[styles.label, active ? styles.labelActive : styles.runLabel]}>RUN</Text>
    </Pressable>
  );
}

function HomeIcon({ active }: { active: boolean }) {
  const color = active ? PACE.text : PACE.textDim;
  return (
    <Svg width={20} height={20} viewBox="0 0 20 20">
      <Path d="M3 9 L10 3 L17 9 V17 H3 Z" stroke={color} strokeWidth={1.6} fill="none" strokeLinejoin="round" />
    </Svg>
  );
}

function MapIcon({ active }: { active: boolean }) {
  const color = active ? PACE.text : PACE.textDim;
  return (
    <Svg width={20} height={20} viewBox="0 0 20 20">
      <Path d="M10 2 L17 6 V14 L10 18 L3 14 V6 Z" stroke={color} strokeWidth={1.6} fill="none" strokeLinejoin="round" />
      <Circle cx={10} cy={10} r={2} fill={color} />
    </Svg>
  );
}

function BoardIcon({ active }: { active: boolean }) {
  const color = active ? PACE.text : PACE.textDim;
  return (
    <Svg width={20} height={20} viewBox="0 0 20 20">
      <Rect x={3} y={11} width={4} height={6} rx={1} stroke={color} strokeWidth={1.6} fill="none" />
      <Rect x={8} y={6} width={4} height={11} rx={1} stroke={color} strokeWidth={1.6} fill="none" />
      <Rect x={13} y={3} width={4} height={14} rx={1} stroke={color} strokeWidth={1.6} fill="none" />
    </Svg>
  );
}

function MeIcon({ active }: { active: boolean }) {
  const color = active ? PACE.text : PACE.textDim;
  return (
    <Svg width={20} height={20} viewBox="0 0 20 20">
      <Circle cx={10} cy={7} r={3} stroke={color} strokeWidth={1.6} fill="none" />
      <Path d="M3 18 Q 10 12 17 18" stroke={color} strokeWidth={1.6} fill="none" strokeLinecap="round" />
    </Svg>
  );
}

const styles = StyleSheet.create({
  wrap: {
    flexDirection: "row",
    backgroundColor: PACE.bg,
    borderTopColor: PACE.border,
    borderTopWidth: 1,
    paddingTop: 10,
    paddingBottom: 18,
    paddingHorizontal: 10,
    alignItems: "flex-end",
  },
  slot: {
    flex: 1,
    alignItems: "center",
    gap: 5,
  },
  runSlot: {
    flex: 1,
    alignItems: "center",
    gap: 4,
    marginTop: -18,
  },
  runButton: {
    width: 52,
    height: 52,
    borderRadius: RADII.md,
    backgroundColor: PACE.orange,
    alignItems: "center",
    justifyContent: "center",
  },
  activeDot: {
    width: 6,
    height: 6,
    backgroundColor: PACE.orange,
  },
  activeDotPlaceholder: { width: 6, height: 6 },
  label: {
    color: PACE.textDim,
    fontFamily: FONTS.monoBold,
    fontSize: 9,
    letterSpacing: 0.8,
  },
  labelActive: { color: PACE.text },
  runLabel: { color: PACE.text },
});
