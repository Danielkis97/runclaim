import type { NativeStackScreenProps } from "@react-navigation/native-stack";
import { useCallback, useEffect, useState } from "react";
import { ActivityIndicator, Pressable, RefreshControl, SafeAreaView, ScrollView, StyleSheet, Text, View } from "react-native";
import { BundeslandPicker } from "../components/BundeslandPicker";
import { Card } from "../components/paceline/Card";
import { Chip } from "../components/paceline/Chip";
import { Jersey } from "../components/paceline/Jersey";
import type { RootStackParamList } from "../navigation/AppNavigator";
import { changeHomeRegion, getBundeslandBattle, type BattleEntry, type BundeslandBattle } from "../services/regionsApi";
import { FONTS, PACE } from "../theme/paceline";

type Props = NativeStackScreenProps<RootStackParamList, "BundeslandBattle">;
type Week = "current" | "last";

export function BundeslandBattleScreen({ navigation }: Props) {
  const [week, setWeek] = useState<Week>("current");
  const [battle, setBattle] = useState<BundeslandBattle | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [pickingRegion, setPickingRegion] = useState(false);
  const [savingRegion, setSavingRegion] = useState(false);

  const load = useCallback(async (w: Week) => {
    setError(null);
    try {
      setBattle(await getBundeslandBattle(w));
    } catch (err) {
      setError((err as Error).message || "load_failed");
    }
  }, []);

  useEffect(() => {
    load(week);
  }, [week, load]);

  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    await load(week);
    setRefreshing(false);
  }, [week, load]);

  async function handlePickRegion(code: string) {
    setSavingRegion(true);
    try {
      await changeHomeRegion(code);
      setPickingRegion(false);
      await load(week);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setSavingRegion(false);
    }
  }

  // Show the "choose your home Bundesland" picker only when the user has NO
  // region set (my_region_code === null). Do NOT trigger on my_region === null
  // — that just means their region had no activity this week.
  const noHomeRegion = battle !== null && battle.my_region_code === null;
  const showPicker = noHomeRegion || pickingRegion;

  return (
    <SafeAreaView style={styles.safe}>
      <ScrollView
        contentContainerStyle={styles.content}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={PACE.orange} colors={[PACE.orange]} />}
      >
        {/* Header */}
        <View style={styles.headerRow}>
          <Pressable onPress={() => navigation.goBack()} style={styles.back}>
            <Text style={styles.backText}>← Back</Text>
          </Pressable>
          <Chip kind="ghost">Battle</Chip>
        </View>

        <Text style={styles.title}>Bundesland <Text style={styles.titleAccent}>Battle</Text>.</Text>
        <Text style={styles.subtitle}>
          Wöchentliche Per-Capita-Wertung, deine Captures zählen für dein Heimat-Bundesland.
          Mindestens 3 aktive Läufer qualifizieren sich.
        </Text>

        {/* Week toggle */}
        <View style={styles.scopeRow}>
          {(["current", "last"] as const).map((w) => (
            <Pressable
              key={w}
              style={[styles.scopeBtn, week === w && styles.scopeBtnActive]}
              onPress={() => setWeek(w)}
            >
              <Text style={[styles.scopeLabel, week === w && styles.scopeLabelActive]}>
                {w === "current" ? "DIESE WOCHE" : "LETZTE WOCHE"}
              </Text>
            </Pressable>
          ))}
        </View>

        {error ? <Text style={styles.error}>{error}</Text> : null}

        {!battle ? (
          <ActivityIndicator color={PACE.orange} style={{ marginTop: 32 }} />
        ) : showPicker ? (
          /* Empty state: user has no home region — let them pick one */
          <Card>
            <Chip kind="ghost">Heimat-Bundesland wählen</Chip>
            <Text style={styles.emptyBody}>
              Wähle dein Heimat-Bundesland, um an der Bundesland-Battle teilzunehmen. Du kannst
              es später im Profil ändern (14-Tage-Sperre).
            </Text>
            <BundeslandPicker
              selected={battle.my_region_code}
              onSelect={handlePickRegion}
              disabled={savingRegion}
            />
          </Card>
        ) : (
          <>
            {/* Champion banner */}
            {battle.champion ? (
              <View style={styles.championBanner}>
                <Text style={styles.championKicker}>
                  {week === "current" ? "CHAMPION DIESE WOCHE" : "CHAMPION LETZTE WOCHE"}
                </Text>
                <Text style={styles.championName}>{battle.champion.name}</Text>
                <Text style={styles.championScore}>{battle.champion.score.toFixed(2)} Captures/Läufer</Text>
              </View>
            ) : (
              <Card>
                <Text style={styles.muted}>Noch keine qualifizierten Bundesländer diese Woche.</Text>
              </Card>
            )}

            {/* Ranking list */}
            {battle.entries.length > 0 && (
              <View style={styles.list}>
                {battle.entries.map((entry) => (
                  <EntryRow
                    key={entry.region_code}
                    entry={entry}
                    isMe={entry.region_code === battle.my_region?.region_code}
                  />
                ))}
              </View>
            )}

            {/* "Dein Bundesland" card */}
            {battle.my_region && (
              <View style={styles.myRegionCard}>
                <Text style={styles.myRegionKicker}>DEIN BUNDESLAND</Text>
                <View style={styles.myRegionRow}>
                  <Text style={styles.myRegionName}>{battle.my_region.name}</Text>
                  {battle.my_region.rank != null && (
                    <Text style={styles.myRegionRank}>#{battle.my_region.rank}</Text>
                  )}
                </View>
                <Text style={styles.myRegionMeta}>
                  {battle.my_region.score.toFixed(2)} Captures/Läufer · {battle.my_region.active_members} Läufer
                </Text>
                {battle.my_region.gap_to_first != null && battle.my_region.gap_to_first > 0 && (
                  <Text style={styles.myRegionGap}>
                    {battle.my_region.gap_to_first.toFixed(2)} hinter #1
                  </Text>
                )}
                {battle.my_contribution && (
                  <Text style={styles.myContribution}>
                    Dein Beitrag: {battle.my_contribution.captures} Captures
                    {battle.my_contribution.rank_in_region != null
                      ? ` · Platz ${battle.my_contribution.rank_in_region} / ${battle.my_contribution.region_active_count}`
                      : ""}
                  </Text>
                )}
              </View>
            )}

            {/* If user has a region but no activity this week */}
            {battle.my_region_code && !battle.my_region && (
              <View style={styles.myRegionCard}>
                <Text style={styles.myRegionKicker}>DEIN BUNDESLAND</Text>
                <Text style={styles.myRegionName}>{battle.my_region_code}</Text>
                <Text style={styles.muted}>
                  Noch keine Aktivitäten diese Woche, lauf los!
                </Text>
              </View>
            )}

            {/* MVP list */}
            {battle.my_region_top.length > 0 && (
              <Card title="Top-Läufer deines Bundeslandes">
                {battle.my_region_top.map((contributor) => (
                  <View key={contributor.user_id} style={styles.mvpRow}>
                    <Text style={styles.mvpRank}>#{contributor.rank}</Text>
                    <Text style={styles.mvpName}>
                      {contributor.display_name}
                      {contributor.is_anonymous ? " (anonym)" : ""}
                    </Text>
                    <Text style={styles.mvpCaptures}>{contributor.captures}</Text>
                  </View>
                ))}
              </Card>
            )}

            {/* Change region button */}
            {battle.my_region_code && (
              <Pressable style={styles.changeRegionBtn} onPress={() => setPickingRegion(true)}>
                <Text style={styles.changeRegionLabel}>Bundesland ändern</Text>
              </Pressable>
            )}
          </>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

function EntryRow({ entry, isMe }: { entry: BattleEntry; isMe: boolean }) {
  const muted = !entry.qualified;
  return (
    <View style={[styles.row, isMe && styles.rowMine, muted && styles.rowMuted]}>
      <Jersey size={22} color={entry.rank === 1 ? PACE.orange : isMe ? PACE.teal : muted ? PACE.textFaint : PACE.text}>
        {entry.rank != null ? `#${entry.rank}` : "–"}
      </Jersey>
      <View style={styles.rowBody}>
        <Text style={[styles.rowName, muted && styles.rowNameMuted]}>{entry.name}</Text>
        <Text style={styles.rowMeta}>
          {muted
            ? "noch zu wenige Läufer"
            : `${entry.score.toFixed(2)} Captures/Läufer · ${entry.active_members} Läufer`}
        </Text>
      </View>
      {!muted && (
        <View style={styles.rowRight}>
          <Text style={styles.rowMetric}>{entry.score.toFixed(2)}</Text>
          <Text style={styles.rowMetricLabel}>cap/L</Text>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: PACE.bg },
  content: { padding: 18, gap: 14 },
  headerRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  back: {
    paddingHorizontal: 12, paddingVertical: 6, borderRadius: 12,
    backgroundColor: PACE.surface, borderColor: PACE.border, borderWidth: 1,
  },
  backText: { color: PACE.text, fontFamily: FONTS.monoBold, fontSize: 11, letterSpacing: 0.5, textTransform: "uppercase" },
  title: { color: PACE.text, fontFamily: FONTS.displayBlackItalic, fontSize: 40, lineHeight: 42, letterSpacing: -1.3, marginTop: 6 },
  titleAccent: { color: PACE.orange },
  subtitle: { color: PACE.textDim, fontFamily: FONTS.display, fontSize: 14, lineHeight: 20 },
  scopeRow: { flexDirection: "row", gap: 8 },
  scopeBtn: {
    flexGrow: 1, paddingVertical: 8, borderRadius: 12,
    borderWidth: 1, borderColor: PACE.border, alignItems: "center",
  },
  scopeBtnActive: { backgroundColor: PACE.surface, borderColor: PACE.orange },
  scopeLabel: { color: PACE.textFaint, fontFamily: FONTS.monoBold, fontSize: 11, letterSpacing: 0.8 },
  scopeLabelActive: { color: PACE.orange },
  error: { color: PACE.danger, fontFamily: FONTS.displaySemiBold, fontSize: 13 },
  emptyBody: { color: PACE.textDim, fontFamily: FONTS.display, fontSize: 13, lineHeight: 19, marginBottom: 8 },
  muted: { color: PACE.textDim, fontFamily: FONTS.display, fontSize: 13 },
  championBanner: {
    backgroundColor: "rgba(255,107,26,0.10)",
    borderColor: PACE.orange, borderWidth: 1,
    borderRadius: 16, padding: 14, gap: 4,
  },
  championKicker: { color: PACE.orange, fontFamily: FONTS.monoBold, fontSize: 10, letterSpacing: 1.2 },
  championName: { color: PACE.text, fontFamily: FONTS.displayBlackItalic, fontSize: 28, letterSpacing: -0.8 },
  championScore: { color: PACE.textDim, fontFamily: FONTS.mono, fontSize: 12 },
  list: { gap: 8 },
  row: {
    flexDirection: "row", alignItems: "center", gap: 12,
    backgroundColor: PACE.surface, borderColor: PACE.border,
    borderWidth: 1, borderRadius: 14, padding: 12,
  },
  rowMine: { borderColor: PACE.teal },
  rowMuted: { opacity: 0.55 },
  rowBody: { flex: 1, gap: 2 },
  rowName: { color: PACE.text, fontFamily: FONTS.displaySemiBold, fontSize: 14 },
  rowNameMuted: { color: PACE.textDim },
  rowMeta: { color: PACE.textDim, fontFamily: FONTS.mono, fontSize: 11 },
  rowRight: { alignItems: "flex-end" },
  rowMetric: { color: PACE.text, fontFamily: FONTS.displayBlackItalic, fontSize: 18 },
  rowMetricLabel: { color: PACE.textFaint, fontFamily: FONTS.monoBold, fontSize: 9, letterSpacing: 0.8 },
  myRegionCard: {
    backgroundColor: "rgba(61,214,140,0.08)",
    borderColor: PACE.teal, borderWidth: 1,
    borderRadius: 16, padding: 14, gap: 4,
  },
  myRegionKicker: { color: PACE.teal, fontFamily: FONTS.monoBold, fontSize: 10, letterSpacing: 1.2 },
  myRegionRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  myRegionName: { color: PACE.text, fontFamily: FONTS.displayBlackItalic, fontSize: 24, letterSpacing: -0.6 },
  myRegionRank: { color: PACE.orange, fontFamily: FONTS.displayBlackItalic, fontSize: 22 },
  myRegionMeta: { color: PACE.textDim, fontFamily: FONTS.mono, fontSize: 12 },
  myRegionGap: { color: PACE.textDim, fontFamily: FONTS.display, fontSize: 12 },
  myContribution: { color: PACE.text, fontFamily: FONTS.displaySemiBold, fontSize: 13, marginTop: 4 },
  mvpRow: {
    flexDirection: "row", alignItems: "center", gap: 10,
    paddingVertical: 6, borderBottomWidth: 1, borderBottomColor: PACE.border,
  },
  mvpRank: { color: PACE.textFaint, fontFamily: FONTS.monoBold, fontSize: 11, width: 28 },
  mvpName: { flex: 1, color: PACE.text, fontFamily: FONTS.displaySemiBold, fontSize: 13 },
  mvpCaptures: { color: PACE.orange, fontFamily: FONTS.displayBold, fontSize: 14 },
  changeRegionBtn: { alignItems: "center", paddingVertical: 10 },
  changeRegionLabel: { color: PACE.textDim, fontFamily: FONTS.display, fontSize: 13 },
});
