import type { NativeStackScreenProps } from "@react-navigation/native-stack";
import { useCallback, useEffect, useState } from "react";
import { Pressable, RefreshControl, SafeAreaView, ScrollView, StyleSheet, Text, View } from "react-native";
import { ErrorState } from "../components/ErrorState";
import { Card } from "../components/paceline/Card";
import { Chip } from "../components/paceline/Chip";
import { teamColorHex } from "../components/TeamColorPicker";
import type { RootStackParamList } from "../navigation/AppNavigator";
import { getTeamChallenges, type TeamChallengeEntry, type TeamChallenges } from "../services/teamsApi";
import { FONTS, PACE } from "../theme/paceline";

type Props = NativeStackScreenProps<RootStackParamList, "Challenges">;

export function ChallengesScreen({ navigation }: Props) {
  const [data, setData] = useState<TeamChallenges | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async () => {
    setError(null);
    try {
      setData(await getTeamChallenges());
    } catch (err) {
      setError((err as Error).message || "load_failed");
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    await load();
    setRefreshing(false);
  }, [load]);

  const grouped: Record<string, TeamChallengeEntry[]> = {};
  (data?.entries ?? []).forEach((e) => {
    grouped[e.team_color] = grouped[e.team_color] ?? [];
    grouped[e.team_color].push(e);
  });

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
          <Chip kind="ghost">Wöchentliche Ziele</Chip>
        </View>

        <Text style={styles.title}>Team <Text style={styles.titleAccent}>Challenge</Text>.</Text>
        <Text style={styles.subtitle}>
          Diese Woche zwei Ziele pro Team. Targets skalieren mit der Anzahl der Mitglieder, kleine
          Teams haben realistische Hürden, große haben mehr zu stemmen.
        </Text>

        {error && <ErrorState message={error} onRetry={load} />}

        {Object.entries(grouped).map(([color, entries]) => (
          <Card key={color} title={color.toUpperCase()}>
            {entries.map((entry) => (
              <ChallengeRow key={entry.id} entry={entry} isMyTeam={color === data?.me_color} />
            ))}
          </Card>
        ))}
      </ScrollView>
    </SafeAreaView>
  );
}

function ChallengeRow({ entry, isMyTeam }: { entry: TeamChallengeEntry; isMyTeam: boolean }) {
  const color = teamColorHex(entry.team_color) ?? PACE.orange;
  const targetLabel = entry.metric === "distance_m" ? `${Math.round(entry.target / 1000)} km` : `${entry.target}`;
  const progressLabel = entry.metric === "distance_m" ? `${(entry.progress / 1000).toFixed(1)} km` : `${entry.progress}`;
  return (
    <View style={styles.row}>
      <View style={styles.rowHead}>
        <Text style={[styles.rowLabel, entry.completed && { color }]}>
          {entry.metric_label}
          {entry.completed ? " ✓" : ""}
          {isMyTeam ? "  ·  Dein Team" : ""}
        </Text>
        <Text style={styles.rowMeta}>{progressLabel} / {targetLabel}</Text>
      </View>
      <View style={styles.barTrack}>
        <View
          style={[
            styles.barFill,
            { width: `${entry.percent}%`, backgroundColor: color },
            entry.completed && styles.barCompleted,
          ]}
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: PACE.bg },
  content: { padding: 18, gap: 12 },
  headerRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  back: { paddingHorizontal: 12, paddingVertical: 6, borderRadius: 12, backgroundColor: PACE.surface, borderColor: PACE.border, borderWidth: 1 },
  backText: { color: PACE.text, fontFamily: FONTS.monoBold, fontSize: 11, letterSpacing: 0.5, textTransform: "uppercase" },
  title: { color: PACE.text, fontFamily: FONTS.displayBlackItalic, fontSize: 40, lineHeight: 42, letterSpacing: -1.3, marginTop: 6 },
  titleAccent: { color: PACE.orange },
  subtitle: { color: PACE.textDim, fontFamily: FONTS.display, fontSize: 14, lineHeight: 20 },
  row: { gap: 6, marginTop: 6 },
  rowHead: { flexDirection: "row", justifyContent: "space-between", alignItems: "baseline" },
  rowLabel: { color: PACE.text, fontFamily: FONTS.displaySemiBold, fontSize: 13 },
  rowMeta: { color: PACE.textDim, fontFamily: FONTS.mono, fontSize: 11 },
  barTrack: { height: 8, borderRadius: 4, backgroundColor: PACE.surface2, overflow: "hidden" },
  barFill: { height: 8, borderRadius: 4 },
  barCompleted: { opacity: 1.0 },
  error: { color: PACE.danger, fontFamily: FONTS.displaySemiBold, fontSize: 13 },
});
