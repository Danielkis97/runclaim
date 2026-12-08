import type { NativeStackScreenProps } from "@react-navigation/native-stack";
import { useCallback, useEffect, useMemo, useState } from "react";
import {
  Alert,
  Modal,
  Pressable,
  RefreshControl,
  SafeAreaView,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { ErrorState } from "../components/ErrorState";
import { Chip } from "../components/paceline/Chip";
import type { RootStackParamList } from "../navigation/AppNavigator";
import {
  deletePlannerDay,
  getPlannerWeek,
  upsertPlannerDay,
  type PlannedDay,
  type PlannerWeek,
  type WorkoutType,
} from "../services/plannerApi";
import { FONTS, PACE } from "../theme/paceline";

type Props = NativeStackScreenProps<RootStackParamList, "Planner">;

const WORKOUT_TYPES: Array<{ key: WorkoutType; label: string; color: string }> = [
  { key: "easy", label: "Easy", color: PACE.teal },
  { key: "tempo", label: "Tempo", color: PACE.orange },
  { key: "intervals", label: "Intervalle", color: PACE.violet },
  { key: "long", label: "Long", color: PACE.yellow },
  { key: "race", label: "Race", color: PACE.danger },
  { key: "rest", label: "Rest", color: PACE.textFaint },
];

const WORKOUT_COLOR: Record<WorkoutType, string> = WORKOUT_TYPES.reduce(
  (acc, w) => ({ ...acc, [w.key]: w.color }),
  {} as Record<WorkoutType, string>,
);

const WEEKDAY_LABELS = ["Mo", "Di", "Mi", "Do", "Fr", "Sa", "So"];

export function PlannerScreen({ navigation }: Props) {
  const [week, setWeek] = useState<PlannerWeek | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [weekOffset, setWeekOffset] = useState(0);
  const [editing, setEditing] = useState<{ date: string; plan: PlannedDay | null } | null>(null);

  const startIso = useMemo(() => {
    const today = new Date();
    const day = today.getUTCDay() || 7; // Sun=0 → 7 so Mon=1 stays Mon
    const monday = new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate() - (day - 1)));
    monday.setUTCDate(monday.getUTCDate() + weekOffset * 7);
    return monday.toISOString().slice(0, 10);
  }, [weekOffset]);

  const load = useCallback(async () => {
    setError(null);
    try {
      setWeek(await getPlannerWeek(startIso));
    } catch (err) {
      setError((err as Error).message || "load_failed");
    }
  }, [startIso]);

  useEffect(() => { load(); }, [load]);

  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    await load();
    setRefreshing(false);
  }, [load]);

  return (
    <SafeAreaView style={styles.safe}>
      <ScrollView
        contentContainerStyle={styles.content}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={PACE.orange} colors={[PACE.orange]} />}
      >
        <View style={styles.headerRow}>
          <Pressable onPress={() => navigation.goBack()} style={styles.back}>
            <Text style={styles.backText}>← Back</Text>
          </Pressable>
          <Chip kind="ghost">Plan</Chip>
        </View>

        <Text style={styles.title}>Deine <Text style={styles.titleAccent}>Woche</Text>.</Text>

        <View style={styles.weekNav}>
          <Pressable onPress={() => setWeekOffset((n) => n - 1)} style={styles.navBtn}>
            <Text style={styles.navLabel}>← {weekOffset === 1 ? "Diese" : "Vorherige"}</Text>
          </Pressable>
          <Text style={styles.weekRange}>{week?.week_start ?? "—"}</Text>
          <Pressable onPress={() => setWeekOffset((n) => n + 1)} style={styles.navBtn}>
            <Text style={styles.navLabel}>{weekOffset === -1 ? "Diese" : "Nächste"} →</Text>
          </Pressable>
        </View>

        {error && <ErrorState message={error} onRetry={load} />}

        {/* Weekly progress strip: done count + km vs total target */}
        {week && (() => {
          const planned = week.days.filter((d) => d.plan && d.plan.workout_type !== "rest");
          const done = planned.filter((d) => d.plan?.completed_at).length;
          const targetKm = planned.reduce((sum, d) => sum + (d.plan?.target_distance_m ?? 0), 0) / 1000;
          const doneKm = planned
            .filter((d) => d.plan?.completed_at)
            .reduce((sum, d) => sum + (d.plan?.target_distance_m ?? 0), 0) / 1000;
          const ratio = planned.length > 0 ? done / planned.length : 0;
          if (planned.length === 0) return null;
          return (
            <View style={styles.progressStrip}>
              <View style={styles.progressHead}>
                <Text style={styles.progressLabel}>
                  {done} / {planned.length} DONE
                </Text>
                <Text style={styles.progressKm}>
                  {doneKm.toFixed(0)} / {targetKm.toFixed(0)} km
                </Text>
              </View>
              <View style={styles.progressTrack}>
                <View style={[styles.progressFill, { width: `${Math.round(ratio * 100)}%` }]} />
              </View>
            </View>
          );
        })()}

        {(() => {
          const todayKey = new Date().toISOString().slice(0, 10);
          return week?.days.map((day, i) => {
            const plan = day.plan;
            const dayDate = new Date(day.date + "T00:00:00Z");
            const isToday = day.date === todayKey;
            return (
              <Pressable
                key={day.date}
                onPress={() => setEditing({ date: day.date, plan })}
                style={[
                  styles.row,
                  plan && { borderColor: WORKOUT_COLOR[plan.workout_type] },
                  plan?.completed_at && styles.rowDone,
                  isToday && !plan?.completed_at && styles.rowToday,
                ]}
              >
                {/* 4px color stripe on the left edge replaces the full border accent */}
                {plan && (
                  <View style={[styles.colorStripe, { backgroundColor: WORKOUT_COLOR[plan.workout_type] }]} />
                )}
                <View style={styles.dayCol}>
                  <Text style={styles.weekday}>{WEEKDAY_LABELS[i]}</Text>
                  <Text style={styles.dayNum}>{dayDate.getUTCDate()}</Text>
                </View>
                <View style={styles.bodyCol}>
                  {plan ? (
                    <>
                      <View style={styles.workoutLabelRow}>
                        <Text style={[styles.workoutLabel, { color: WORKOUT_COLOR[plan.workout_type] }]}>
                          {plan.workout_type.toUpperCase()}
                          {plan.completed_at ? " · ✓" : ""}
                        </Text>
                        {isToday && <Chip kind="orange" size="sm">TODAY</Chip>}
                      </View>
                      <Text style={styles.meta}>{formatPlan(plan)}</Text>
                      {plan.note && <Text style={styles.note}>{plan.note}</Text>}
                    </>
                  ) : (
                    <View style={styles.workoutLabelRow}>
                      <Text style={styles.emptyLabel}>+ Workout planen</Text>
                      {isToday && <Chip kind="ghost" size="sm">TODAY</Chip>}
                    </View>
                  )}
                </View>
              </Pressable>
            );
          });
        })()}

        {/* "Run today's session →" CTA, only when today is planned + not done */}
        {(() => {
          const todayKey = new Date().toISOString().slice(0, 10);
          const todayPlan = week?.days.find((d) => d.date === todayKey)?.plan;
          if (!todayPlan || todayPlan.completed_at || todayPlan.workout_type === "rest") return null;
          return (
            <Pressable
              onPress={() => navigation.navigate("LiveActivity", { type: "run" })}
              style={({ pressed }) => [styles.todayCta, pressed && { opacity: 0.85 }]}
            >
              <Text style={styles.todayCtaLabel}>RUN TODAY'S SESSION →</Text>
            </Pressable>
          );
        })()}
      </ScrollView>

      {editing && (
        <PlanEditorModal
          date={editing.date}
          plan={editing.plan}
          onClose={() => setEditing(null)}
          onSaved={async () => { setEditing(null); await load(); }}
        />
      )}
    </SafeAreaView>
  );
}

function PlanEditorModal({
  date,
  plan,
  onClose,
  onSaved,
}: {
  date: string;
  plan: PlannedDay | null;
  onClose: () => void;
  onSaved: () => void;
}) {
  const [workoutType, setWorkoutType] = useState<WorkoutType>(plan?.workout_type ?? "easy");
  const [distanceKm, setDistanceKm] = useState(
    plan?.target_distance_m ? (plan.target_distance_m / 1000).toString() : "",
  );
  const [paceMin, setPaceMin] = useState(
    plan?.target_pace_sec_km ? Math.floor(plan.target_pace_sec_km / 60).toString() : "",
  );
  const [paceSec, setPaceSec] = useState(
    plan?.target_pace_sec_km ? (plan.target_pace_sec_km % 60).toString().padStart(2, "0") : "",
  );
  const [note, setNote] = useState(plan?.note ?? "");
  const [busy, setBusy] = useState(false);

  async function save() {
    setBusy(true);
    try {
      const distance = Number(distanceKm) * 1000;
      const paceSecTotal = Number(paceMin || "0") * 60 + Number(paceSec || "0");
      await upsertPlannerDay({
        scheduled_date: date,
        workout_type: workoutType,
        target_distance_m: distance > 0 ? distance : undefined,
        target_pace_sec_km: paceSecTotal >= 120 ? paceSecTotal : undefined,
        note: note.trim() || undefined,
      });
      onSaved();
    } catch (err) {
      Alert.alert("Fehler", (err as Error).message || "save_failed");
    } finally {
      setBusy(false);
    }
  }

  async function remove() {
    if (!plan) return;
    setBusy(true);
    try {
      await deletePlannerDay(plan.id);
      onSaved();
    } catch (err) {
      Alert.alert("Fehler", (err as Error).message || "delete_failed");
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal visible transparent animationType="slide" onRequestClose={onClose}>
      <View style={styles.modalBackdrop}>
        <View style={styles.modalSheet}>
          <Text style={styles.modalKicker}>{date}</Text>
          <Text style={styles.modalTitle}>Workout</Text>

          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.typeRow}>
            {WORKOUT_TYPES.map((t) => {
              const active = workoutType === t.key;
              return (
                <Pressable
                  key={t.key}
                  onPress={() => setWorkoutType(t.key)}
                  style={[styles.typeChip, active && { backgroundColor: t.color, borderColor: t.color }]}
                >
                  <Text style={[styles.typeChipLabel, active && { color: "#0B0D12" }]}>
                    {t.label.toUpperCase()}
                  </Text>
                </Pressable>
              );
            })}
          </ScrollView>

          {workoutType !== "rest" && (
            <>
              <View style={styles.inputRow}>
                <View style={styles.inputCol}>
                  <Text style={styles.inputLabel}>Distanz (km)</Text>
                  <TextInput
                    value={distanceKm}
                    onChangeText={setDistanceKm}
                    keyboardType="decimal-pad"
                    placeholder="10"
                    placeholderTextColor={PACE.textFaint}
                    style={styles.input}
                  />
                </View>
                <View style={styles.inputCol}>
                  <Text style={styles.inputLabel}>Pace (min/km)</Text>
                  <View style={styles.paceRow}>
                    <TextInput
                      value={paceMin}
                      onChangeText={setPaceMin}
                      keyboardType="number-pad"
                      placeholder="5"
                      placeholderTextColor={PACE.textFaint}
                      style={[styles.input, styles.paceInput]}
                    />
                    <Text style={styles.paceColon}>:</Text>
                    <TextInput
                      value={paceSec}
                      onChangeText={setPaceSec}
                      keyboardType="number-pad"
                      placeholder="30"
                      placeholderTextColor={PACE.textFaint}
                      style={[styles.input, styles.paceInput]}
                    />
                  </View>
                </View>
              </View>
              <Text style={styles.inputLabel}>Notiz</Text>
              <TextInput
                value={note}
                onChangeText={setNote}
                placeholder="5x1km @ 4:00, 90s Trab"
                placeholderTextColor={PACE.textFaint}
                style={[styles.input, styles.inputNote]}
                multiline
                maxLength={500}
              />
            </>
          )}

          <View style={styles.modalActions}>
            <Pressable onPress={onClose} style={[styles.actionBtn, styles.actionGhost]}>
              <Text style={styles.actionGhostLabel}>Abbrechen</Text>
            </Pressable>
            {plan && (
              <Pressable onPress={remove} disabled={busy} style={[styles.actionBtn, styles.actionDanger]}>
                <Text style={styles.actionDangerLabel}>Löschen</Text>
              </Pressable>
            )}
            <Pressable onPress={save} disabled={busy} style={[styles.actionBtn, styles.actionPrimary]}>
              <Text style={styles.actionPrimaryLabel}>{busy ? "..." : "Speichern"}</Text>
            </Pressable>
          </View>
        </View>
      </View>
    </Modal>
  );
}

function formatPlan(plan: PlannedDay): string {
  const bits: string[] = [];
  if (plan.target_distance_m) bits.push(`${(plan.target_distance_m / 1000).toFixed(1)} km`);
  if (plan.target_pace_sec_km) {
    const m = Math.floor(plan.target_pace_sec_km / 60);
    const s = (plan.target_pace_sec_km % 60).toString().padStart(2, "0");
    bits.push(`@ ${m}:${s}/km`);
  }
  return bits.join(" · ") || "—";
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: PACE.bg },
  content: { padding: 18, gap: 10 },
  headerRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  back: { paddingHorizontal: 12, paddingVertical: 6, borderRadius: 12, backgroundColor: PACE.surface, borderColor: PACE.border, borderWidth: 1 },
  backText: { color: PACE.text, fontFamily: FONTS.monoBold, fontSize: 11, letterSpacing: 0.5, textTransform: "uppercase" },
  title: { color: PACE.text, fontFamily: FONTS.displayBlackItalic, fontSize: 40, lineHeight: 42, letterSpacing: -1.3, marginTop: 6 },
  titleAccent: { color: PACE.orange },
  weekNav: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginVertical: 6 },
  navBtn: { paddingHorizontal: 10, paddingVertical: 6, borderRadius: 12, backgroundColor: PACE.surface, borderColor: PACE.border, borderWidth: 1 },
  navLabel: { color: PACE.text, fontFamily: FONTS.monoBold, fontSize: 10, letterSpacing: 0.5 },
  weekRange: { color: PACE.textDim, fontFamily: FONTS.monoBold, fontSize: 11, letterSpacing: 0.6 },
  row: {
    flexDirection: "row", alignItems: "center", gap: 12,
    backgroundColor: PACE.surface,
    borderColor: PACE.border, borderWidth: 1,
    borderRadius: 14, padding: 12,
    paddingLeft: 14,
    position: "relative",
    overflow: "hidden",
  },
  rowDone: { opacity: 0.6 },
  rowToday: { borderColor: PACE.orange, borderWidth: 2 },
  colorStripe: {
    position: "absolute",
    left: 0, top: 0, bottom: 0,
    width: 4,
  },
  workoutLabelRow: { flexDirection: "row", alignItems: "center", gap: 8 },

  progressStrip: {
    backgroundColor: PACE.surface,
    borderColor: PACE.border, borderWidth: 1,
    borderRadius: 14,
    padding: 12,
    gap: 6,
  },
  progressHead: { flexDirection: "row", justifyContent: "space-between", alignItems: "baseline" },
  progressLabel: {
    color: PACE.text,
    fontFamily: FONTS.monoBold,
    fontSize: 11,
    letterSpacing: 0.8,
  },
  progressKm: {
    color: PACE.textDim,
    fontFamily: FONTS.monoBold,
    fontSize: 11,
    letterSpacing: 0.6,
  },
  progressTrack: {
    height: 6, borderRadius: 3,
    backgroundColor: PACE.bg,
    overflow: "hidden",
  },
  progressFill: {
    height: 6, borderRadius: 3,
    backgroundColor: PACE.orange,
  },

  todayCta: {
    marginTop: 8,
    backgroundColor: PACE.orange,
    paddingVertical: 14, paddingHorizontal: 18,
    borderRadius: 16,
    alignItems: "center",
  },
  todayCtaLabel: {
    color: "#0B0D12",
    fontFamily: FONTS.displayBlackItalic,
    fontSize: 14,
    letterSpacing: 0.3,
  },
  dayCol: { width: 50, alignItems: "center" },
  weekday: { color: PACE.textFaint, fontFamily: FONTS.monoBold, fontSize: 10, letterSpacing: 0.8 },
  dayNum: { color: PACE.text, fontFamily: FONTS.displayBlackItalic, fontSize: 26, lineHeight: 28 },
  bodyCol: { flex: 1, gap: 2 },
  workoutLabel: { fontFamily: FONTS.monoBold, fontSize: 11, letterSpacing: 0.8 },
  meta: { color: PACE.textDim, fontFamily: FONTS.display, fontSize: 12 },
  note: { color: PACE.textFaint, fontFamily: FONTS.display, fontSize: 11, fontStyle: "italic" },
  emptyLabel: { color: PACE.textFaint, fontFamily: FONTS.display, fontSize: 13 },
  error: { color: PACE.danger, fontFamily: FONTS.displaySemiBold, fontSize: 13 },
  modalBackdrop: { flex: 1, backgroundColor: "rgba(11,13,18,0.85)", justifyContent: "flex-end" },
  modalSheet: { backgroundColor: PACE.surface, borderTopLeftRadius: 18, borderTopRightRadius: 18, padding: 18, gap: 10, maxHeight: "90%" },
  modalKicker: { color: PACE.textFaint, fontFamily: FONTS.monoBold, fontSize: 10, letterSpacing: 1 },
  modalTitle: { color: PACE.text, fontFamily: FONTS.displayBlackItalic, fontSize: 26 },
  typeRow: { gap: 6, paddingRight: 8 },
  typeChip: { paddingHorizontal: 12, paddingVertical: 8, borderRadius: 12, backgroundColor: PACE.surface2, borderColor: PACE.border, borderWidth: 1 },
  typeChipLabel: { color: PACE.text, fontFamily: FONTS.monoBold, fontSize: 11, letterSpacing: 0.6 },
  inputRow: { flexDirection: "row", gap: 12 },
  inputCol: { flex: 1 },
  inputLabel: { color: PACE.textFaint, fontFamily: FONTS.monoBold, fontSize: 10, letterSpacing: 0.8, marginBottom: 4 },
  input: { color: PACE.text, fontFamily: FONTS.display, fontSize: 14, backgroundColor: PACE.surface2, borderColor: PACE.border, borderWidth: 1, borderRadius: 12, paddingHorizontal: 10, paddingVertical: 8 },
  inputNote: { minHeight: 60, textAlignVertical: "top" },
  paceRow: { flexDirection: "row", alignItems: "center", gap: 4 },
  paceInput: { flex: 1, textAlign: "center" },
  paceColon: { color: PACE.text, fontFamily: FONTS.displayBlackItalic, fontSize: 18 },
  modalActions: { flexDirection: "row", gap: 8, marginTop: 6 },
  actionBtn: { flexGrow: 1, flexBasis: 0, paddingVertical: 12, borderRadius: 14, alignItems: "center", borderWidth: 1 },
  actionGhost: { backgroundColor: PACE.surface2, borderColor: PACE.border },
  actionGhostLabel: { color: PACE.textDim, fontFamily: FONTS.monoBold, fontSize: 11 },
  actionDanger: { backgroundColor: PACE.surface, borderColor: PACE.danger },
  actionDangerLabel: { color: PACE.danger, fontFamily: FONTS.monoBold, fontSize: 11 },
  actionPrimary: { backgroundColor: PACE.orange, borderColor: PACE.orange },
  actionPrimaryLabel: { color: "#0B0D12", fontFamily: FONTS.displaySemiBold, fontSize: 13 },
});
