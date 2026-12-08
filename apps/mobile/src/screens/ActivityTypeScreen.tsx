import type { NativeStackScreenProps } from "@react-navigation/native-stack";
import { useState } from "react";
import { Pressable, SafeAreaView, ScrollView, StyleSheet, Text, View } from "react-native";
import { ActivityTile } from "../components/paceline/ActivityTile";
import { Chip } from "../components/paceline/Chip";
import { Card } from "../components/paceline/Card";
import { PrimaryButton } from "../components/PrimaryButton";
import type { RootStackParamList } from "../navigation/AppNavigator";
import type { ActivityType } from "../types/activity";
import { WORKOUT_PRESETS } from "../services/workouts";
import { useActivityStore } from "../store/activityStore";
import { FONTS, PACE } from "../theme/paceline";

type Props = NativeStackScreenProps<RootStackParamList, "ActivityType">;

const TYPES: Array<{ label: string; value: ActivityType; sub: string; kind: "loop" | "back" | "free" }> = [
  { label: "Walk", value: "walk", sub: "Streak + km", kind: "back" },
  { label: "Walk-Capture", value: "walk_capture", sub: "Touch · 0.5×", kind: "loop" },
  { label: "Power walk", value: "power_walk", sub: "Streak + km", kind: "back" },
  { label: "Jog", value: "jog", sub: "Loop erobern", kind: "loop" },
  { label: "Run", value: "run", sub: "Loop erobern", kind: "loop" },
];

export function ActivityTypeScreen({ navigation }: Props) {
  const [selectedWorkout, setSelectedWorkout] = useState<string | null>(null);
  const setPendingWorkoutId = useActivityStore((state) => state.setPendingWorkoutId);

  function startWithType(type: ActivityType) {
    setPendingWorkoutId(selectedWorkout);
    navigation.navigate("LiveActivity", { type });
  }

  return (
    <SafeAreaView style={styles.safe}>
      <ScrollView contentContainerStyle={styles.content}>
        <Chip kind="ghost">Modus wählen</Chip>
        <Text style={styles.title}>Was wird&apos;s <Text style={styles.titleAccent}>heute</Text>?</Text>
        <Text style={styles.body}>Loops erobern Turf. Offene Routen bauen deinen Streak.</Text>

        <View style={styles.grid}>
          {TYPES.map((type) => (
            <View key={type.value} style={styles.cell}>
              <ActivityTile kind={type.kind} label={type.label} sub={type.sub} onPress={() => startWithType(type.value)} />
            </View>
          ))}
        </View>

        <Card title="Workout (optional)">
          <Text style={styles.workoutHint}>
            Voice-Coach kündigt Phasen-Wechsel an. Ohne Workout = freier Run wie sonst.
          </Text>
          <Pressable
            style={[styles.workoutChip, selectedWorkout === null && styles.workoutChipActive]}
            onPress={() => setSelectedWorkout(null)}
          >
            <Text style={[styles.workoutLabel, selectedWorkout === null && styles.workoutLabelActive]}>
              FREI · KEIN WORKOUT
            </Text>
          </Pressable>
          {WORKOUT_PRESETS.map((preset) => (
            <Pressable
              key={preset.id}
              style={[styles.workoutChip, selectedWorkout === preset.id && styles.workoutChipActive]}
              onPress={() => setSelectedWorkout(preset.id)}
            >
              <Text style={[styles.workoutLabel, selectedWorkout === preset.id && styles.workoutLabelActive]}>
                {preset.title.toUpperCase()}
              </Text>
              <Text style={styles.workoutSub}>{preset.description}</Text>
            </Pressable>
          ))}
        </Card>

        <PrimaryButton variant="secondary" onPress={() => navigation.goBack()}>Abbrechen</PrimaryButton>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: PACE.bg },
  content: { padding: 20, gap: 12 },
  title: {
    color: PACE.text,
    fontFamily: FONTS.displayBlackItalic,
    fontSize: 38,
    lineHeight: 40,
    letterSpacing: -1.2,
    marginTop: 6,
  },
  titleAccent: { color: PACE.orange },
  body: { color: PACE.textDim, fontFamily: FONTS.display, fontSize: 14, lineHeight: 21 },
  grid: { flexDirection: "row", flexWrap: "wrap", gap: 10, marginTop: 8 },
  cell: { flexBasis: "47%", flexGrow: 1 },
  workoutHint: { color: PACE.textDim, fontFamily: FONTS.display, fontSize: 13, lineHeight: 18, marginBottom: 4 },
  workoutChip: {
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: 12,
    borderColor: PACE.border,
    borderWidth: 1,
    backgroundColor: PACE.surface2,
    marginTop: 6,
  },
  workoutChipActive: {
    borderColor: PACE.orange,
    backgroundColor: "rgba(255,107,26,0.10)",
  },
  workoutLabel: { color: PACE.text, fontFamily: FONTS.monoBold, fontSize: 11, letterSpacing: 0.6 },
  workoutLabelActive: { color: PACE.orange },
  workoutSub: { color: PACE.textDim, fontFamily: FONTS.display, fontSize: 12, marginTop: 2 },
});
