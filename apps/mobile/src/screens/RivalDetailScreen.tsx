import type { NativeStackScreenProps } from "@react-navigation/native-stack";
import { useEffect, useState } from "react";
import { ActivityIndicator, Pressable, SafeAreaView, ScrollView, StyleSheet, Text, View } from "react-native";
import { ErrorState } from "../components/ErrorState";
import type { RootStackParamList } from "../navigation/AppNavigator";
import { Chip } from "../components/paceline/Chip";
import { Jersey } from "../components/paceline/Jersey";
import { getRivalDetail } from "../services/rivalsApi";
import type { RivalDetail } from "../types/rivals";
import { FONTS, PACE, SHADOW_ORANGE_SOFT } from "../theme/paceline";

type Props = NativeStackScreenProps<RootStackParamList, "RivalDetail">;

export function RivalDetailScreen({ navigation, route }: Props) {
  const { rivalId } = route.params;
  const [detail, setDetail] = useState<RivalDetail | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    getRivalDetail(rivalId)
      .then(setDetail)
      .catch(() => setError("Rivale konnte nicht geladen werden."));
  }, [rivalId]);

  function reclaim() {
    if (!detail || detail.reclaim.count === 0 || !detail.reclaim.center) return;
    navigation.navigate("TerritoryMap", {
      centerLat: detail.reclaim.center.lat,
      centerLng: detail.reclaim.center.lng,
      reclaimCells: detail.reclaim.cells,
    });
  }

  if (!detail && !error) {
    return (
      <SafeAreaView style={styles.safe}>
        <View style={styles.loading}>
          <ActivityIndicator color={PACE.orange} />
        </View>
      </SafeAreaView>
    );
  }

  const rival = detail?.rival;
  const canReclaim = (detail?.reclaim.count ?? 0) > 0;

  return (
    <SafeAreaView style={styles.safe}>
      <ScrollView contentContainerStyle={styles.content}>
        <View style={styles.headerRow}>
          <Pressable onPress={() => navigation.goBack()} style={styles.back}>
            <Text style={styles.backText}>← Rivals</Text>
          </Pressable>
          <Chip kind="ghost">Head-to-head</Chip>
        </View>

        {error && <ErrorState message={error} />}

        {rival && (
          <>
            <Text style={styles.name}>{rival.username}</Text>
            <View style={styles.statsGrid}>
              <View style={styles.statCell}>
                <Jersey size={30} color={PACE.pink}>{String(rival.taken_from_me)}</Jersey>
                <Text style={styles.statLabel}>Nahm dir</Text>
              </View>
              <View style={styles.statCell}>
                <Jersey size={30} color={PACE.teal}>{String(rival.taken_by_me)}</Jersey>
                <Text style={styles.statLabel}>Du nahmst</Text>
              </View>
              <View style={styles.statCell}>
                <Jersey size={30} color={rival.net < 0 ? PACE.pink : PACE.teal}>
                  {rival.net > 0 ? `+${rival.net}` : String(rival.net)}
                </Jersey>
                <Text style={styles.statLabel}>Netto</Text>
              </View>
            </View>

            {canReclaim ? (
              <Pressable onPress={reclaim} style={({ pressed }) => [styles.reclaimBtn, SHADOW_ORANGE_SOFT, pressed && { opacity: 0.85 }]}>
                <Text style={styles.reclaimLabel}>
                  {detail!.reclaim.count} Zelle{detail!.reclaim.count > 1 ? "n" : ""} zurückerobern →
                </Text>
              </Pressable>
            ) : (
              <View style={styles.notice}>
                <Text style={styles.noticeText}>Aktuell hält dieser Rivale keine deiner Zellen.</Text>
              </View>
            )}
          </>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: PACE.bg },
  content: { padding: 18, gap: 16 },
  headerRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  back: { paddingHorizontal: 12, paddingVertical: 6, borderRadius: 12, backgroundColor: PACE.surface, borderColor: PACE.border, borderWidth: 1 },
  backText: { color: PACE.text, fontFamily: FONTS.monoBold, fontSize: 11, letterSpacing: 0.5, textTransform: "uppercase" },
  error: { color: PACE.danger, fontFamily: FONTS.displaySemiBold, fontSize: 13 },
  name: { color: PACE.text, fontFamily: FONTS.displayBlackItalic, fontSize: 36, letterSpacing: -1.2, marginTop: 6 },
  statsGrid: { flexDirection: "row", gap: 8 },
  statCell: { flex: 1, backgroundColor: PACE.surface, borderColor: PACE.border, borderWidth: 1, borderRadius: 16, padding: 12 },
  statLabel: { color: PACE.textFaint, fontFamily: FONTS.monoBold, fontSize: 10, letterSpacing: 1, textTransform: "uppercase", marginTop: 6 },
  reclaimBtn: { backgroundColor: PACE.orange, borderRadius: 16, paddingVertical: 16, alignItems: "center", justifyContent: "center" },
  reclaimLabel: { color: "#0B0D12", fontFamily: FONTS.displayBlackItalic, fontSize: 15, letterSpacing: 0.3 },
  loading: { flex: 1, alignItems: "center", justifyContent: "center" },
  notice: { backgroundColor: PACE.surface, borderColor: PACE.border, borderWidth: 1, borderRadius: 16, padding: 14 },
  noticeText: { color: PACE.textDim, fontFamily: FONTS.display, fontSize: 13 },
});
