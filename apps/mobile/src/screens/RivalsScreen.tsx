import { useNavigation } from "@react-navigation/native";
import type { NativeStackNavigationProp } from "@react-navigation/native-stack";
import { useCallback, useEffect, useState } from "react";
import { Pressable, RefreshControl, SafeAreaView, ScrollView, StyleSheet, Text, View } from "react-native";
import { ErrorState } from "../components/ErrorState";
import type { RootStackParamList } from "../navigation/AppNavigator";
import { Chip } from "../components/paceline/Chip";
import { Jersey } from "../components/paceline/Jersey";
import { getRivals } from "../services/rivalsApi";
import type { RivalSummary, RivalsOverview } from "../types/rivals";
import { FONTS, PACE } from "../theme/paceline";

export function RivalsScreen() {
  const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const [data, setData] = useState<RivalsOverview | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async () => {
    setError(null);
    try {
      setData(await getRivals());
    } catch {
      setError("Rivalen konnten nicht geladen werden.");
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    await load();
    setRefreshing(false);
  }, [load]);

  const nemesis = data?.nemesis ?? null;
  const rivals = data?.rivals ?? [];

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
          <Chip kind="ghost">Rivals</Chip>
        </View>
        <Text style={styles.title}>Your <Text style={styles.titleAccent}>rivals</Text>.</Text>

        {error && <ErrorState message={error} onRetry={load} />}

        {nemesis && (
          <Pressable
            onPress={() => navigation.navigate("RivalDetail", { rivalId: nemesis.user_id })}
            style={styles.nemesisCard}
          >
            <Text style={styles.nemesisKicker}>👿 NEMESIS</Text>
            <Text style={styles.nemesisName}>{nemesis.username}</Text>
            <View style={styles.nemesisStatsRow}>
              <View style={styles.nemesisStat}>
                <Jersey size={24} color={PACE.pink}>{String(nemesis.taken_from_me)}</Jersey>
                <Text style={styles.nemesisStatLabel}>nahm dir</Text>
              </View>
              <View style={styles.nemesisStat}>
                <Jersey size={24} color={PACE.teal}>{String(nemesis.taken_by_me)}</Jersey>
                <Text style={styles.nemesisStatLabel}>du nahmst</Text>
              </View>
              <View style={styles.nemesisStat}>
                <Jersey size={24} color={nemesis.net < 0 ? PACE.pink : PACE.teal}>
                  {nemesis.net > 0 ? `+${nemesis.net}` : String(nemesis.net)}
                </Jersey>
                <Text style={styles.nemesisStatLabel}>netto</Text>
              </View>
            </View>
            <Text style={styles.nemesisCta}>Zurückerobern →</Text>
          </Pressable>
        )}

        {!error && data && rivals.length === 0 && (
          <View style={styles.notice}>
            <Text style={styles.noticeText}>
              Noch keine Rivalen, erobere Zellen, die jemandem gehören, um den Kampf zu starten.
            </Text>
          </View>
        )}

        {rivals.map((r) => (
          <RivalRow
            key={r.user_id}
            rival={r}
            onPress={() => navigation.navigate("RivalDetail", { rivalId: r.user_id })}
          />
        ))}
      </ScrollView>
    </SafeAreaView>
  );
}

function RivalRow({ rival, onPress }: { rival: RivalSummary; onPress: () => void }) {
  const losing = rival.net < 0;
  return (
    <Pressable onPress={onPress} style={styles.row}>
      <View style={{ flex: 1 }}>
        <Text style={styles.rowName}>{rival.username}</Text>
        <Text style={styles.rowMeta}>
          {rival.taken_from_me > 0 ? `−${rival.taken_from_me}` : "0"} / +{rival.taken_by_me}
        </Text>
      </View>
      <View style={[styles.netChip, { borderColor: losing ? PACE.pink : PACE.teal }]}>
        <Text style={[styles.netChipText, { color: losing ? PACE.pink : PACE.teal }]}>
          {rival.net > 0 ? `+${rival.net}` : String(rival.net)}
        </Text>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: PACE.bg },
  content: { padding: 18, gap: 14 },
  headerRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  back: { paddingHorizontal: 12, paddingVertical: 6, borderRadius: 12, backgroundColor: PACE.surface, borderColor: PACE.border, borderWidth: 1 },
  backText: { color: PACE.text, fontFamily: FONTS.monoBold, fontSize: 11, letterSpacing: 0.5, textTransform: "uppercase" },
  title: { color: PACE.text, fontFamily: FONTS.displayBlackItalic, fontSize: 40, lineHeight: 42, letterSpacing: -1.3, marginTop: 6 },
  titleAccent: { color: PACE.orange },
  error: { color: PACE.danger, fontFamily: FONTS.displaySemiBold, fontSize: 13 },
  nemesisCard: { backgroundColor: "rgba(255,107,26,0.10)", borderColor: PACE.orange, borderWidth: 1, borderRadius: 14, padding: 16, gap: 10 },
  nemesisKicker: { color: PACE.orange, fontFamily: FONTS.monoBold, fontSize: 11, letterSpacing: 1.4 },
  nemesisName: { color: PACE.text, fontFamily: FONTS.displayBlackItalic, fontSize: 28, letterSpacing: -0.8 },
  nemesisStatsRow: { flexDirection: "row", gap: 18 },
  nemesisStat: { alignItems: "flex-start" },
  nemesisStatLabel: { color: PACE.textFaint, fontFamily: FONTS.monoBold, fontSize: 9, letterSpacing: 0.8, textTransform: "uppercase", marginTop: 2 },
  nemesisCta: { color: PACE.orange, fontFamily: FONTS.displayBold, fontSize: 14, marginTop: 2 },
  notice: { backgroundColor: PACE.surface, borderColor: PACE.border, borderWidth: 1, borderRadius: 16, padding: 14 },
  noticeText: { color: PACE.textDim, fontFamily: FONTS.display, fontSize: 13, lineHeight: 18 },
  row: { flexDirection: "row", alignItems: "center", gap: 12, backgroundColor: PACE.surface, borderColor: PACE.border, borderWidth: 1, borderRadius: 16, padding: 14 },
  rowName: { color: PACE.text, fontFamily: FONTS.displayBold, fontSize: 16 },
  rowMeta: { color: PACE.textDim, fontFamily: FONTS.mono, fontSize: 11, marginTop: 3, letterSpacing: 0.3 },
  netChip: { paddingHorizontal: 10, paddingVertical: 6, borderRadius: 12, borderWidth: 1 },
  netChipText: { fontFamily: FONTS.displayBlackItalic, fontSize: 16, letterSpacing: 0.3 },
});
