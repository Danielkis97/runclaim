import type { NativeStackScreenProps } from "@react-navigation/native-stack";
import { useCallback, useEffect, useState } from "react";
import { Alert, Pressable, RefreshControl, SafeAreaView, ScrollView, StyleSheet, Text, View } from "react-native";
import { ErrorState } from "../components/ErrorState";
import { Chip } from "../components/paceline/Chip";
import type { RootStackParamList } from "../navigation/AppNavigator";
import {
  banUserAsAdmin,
  listAdminReports,
  updateAdminReport,
  type AdminReport,
  type ReportStatus,
} from "../services/moderationApi";
import { FONTS, PACE } from "../theme/paceline";

type Props = NativeStackScreenProps<RootStackParamList, "AdminReports">;

type FilterKey = ReportStatus | "all";

const FILTERS: Array<{ key: FilterKey; label: string }> = [
  { key: "open", label: "Offen" },
  { key: "reviewed", label: "Bearbeitet" },
  { key: "dismissed", label: "Verworfen" },
  { key: "all", label: "Alle" },
];

const STATUS_COLOR: Record<ReportStatus, string> = {
  open: PACE.orange,
  reviewed: PACE.teal,
  dismissed: PACE.textFaint,
};

export function AdminReportsScreen({ navigation }: Props) {
  const [filter, setFilter] = useState<FilterKey>("open");
  const [items, setItems] = useState<AdminReport[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async () => {
    setError(null);
    try {
      setItems(await listAdminReports(filter));
    } catch (err) {
      setError((err as Error).message || "load_failed");
    }
  }, [filter]);

  useEffect(() => { load(); }, [load]);

  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    await load();
    setRefreshing(false);
  }, [load]);

  async function setReportStatus(report: AdminReport, status: ReportStatus) {
    // Optimistic update — drop from view when the current filter no longer
    // matches; restore on failure.
    const previous = items;
    setItems((cur) => cur.map((r) => r.id === report.id ? { ...r, status } : r)
      .filter((r) => filter === "all" || r.status === filter));
    try {
      await updateAdminReport(report.id, status);
    } catch (err) {
      setItems(previous);
      Alert.alert("Fehler", (err as Error).message || "update_failed");
    }
  }

  function confirmBan(report: AdminReport) {
    Alert.alert(
      "User bannen?",
      `${report.reported_username} wird unwiderruflich entfernt (Account + alle Daten).`,
      [
        { text: "Abbrechen", style: "cancel" },
        {
          text: "Bannen",
          style: "destructive",
          onPress: async () => {
            try {
              await banUserAsAdmin(report.reported_id);
              await setReportStatus(report, "reviewed");
            } catch (err) {
              Alert.alert("Fehler", (err as Error).message || "ban_failed");
            }
          },
        },
      ],
    );
  }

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
          <Chip kind="ghost">Admin</Chip>
        </View>

        <Text style={styles.title}>Report <Text style={styles.titleAccent}>queue</Text>.</Text>

        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.filterRow}>
          {FILTERS.map((opt) => {
            const active = filter === opt.key;
            return (
              <Pressable
                key={opt.key}
                onPress={() => setFilter(opt.key)}
                style={[styles.filterChip, active && styles.filterChipActive]}
              >
                <Text style={[styles.filterLabel, active && styles.filterLabelActive]}>
                  {opt.label.toUpperCase()}
                </Text>
              </Pressable>
            );
          })}
        </ScrollView>

        {error && <ErrorState message={error} onRetry={load} />}

        {items.length === 0 && !error && (
          <Text style={styles.empty}>Keine Reports in dieser Ansicht.</Text>
        )}

        {items.map((report) => (
          <View key={report.id} style={styles.row}>
            <View style={styles.rowHeader}>
              <Text style={styles.reportedName}>{report.reported_username}</Text>
              <View style={[styles.statusBadge, { borderColor: STATUS_COLOR[report.status] }]}>
                <Text style={[styles.statusText, { color: STATUS_COLOR[report.status] }]}>
                  {report.status.toUpperCase()}
                </Text>
              </View>
            </View>
            <Text style={styles.meta}>
              Reason: <Text style={styles.metaValue}>{report.reason}</Text>
            </Text>
            <Text style={styles.meta}>
              Von: <Text style={styles.metaValue}>{report.reporter_username}</Text>
              {"  ·  "}
              {new Date(report.created_at).toLocaleString()}
            </Text>
            {report.note && <Text style={styles.note}>"{report.note}"</Text>}

            {report.status === "open" && (
              <View style={styles.actionRow}>
                <Pressable
                  onPress={() => setReportStatus(report, "reviewed")}
                  style={[styles.actionBtn, styles.actionPrimary]}
                >
                  <Text style={styles.actionPrimaryLabel}>Bearbeitet</Text>
                </Pressable>
                <Pressable
                  onPress={() => setReportStatus(report, "dismissed")}
                  style={[styles.actionBtn, styles.actionGhost]}
                >
                  <Text style={styles.actionGhostLabel}>Verwerfen</Text>
                </Pressable>
                <Pressable
                  onPress={() => confirmBan(report)}
                  style={[styles.actionBtn, styles.actionDanger]}
                >
                  <Text style={styles.actionDangerLabel}>Bannen</Text>
                </Pressable>
              </View>
            )}
          </View>
        ))}
      </ScrollView>
    </SafeAreaView>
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
  filterRow: { gap: 6, paddingRight: 8 },
  filterChip: { paddingHorizontal: 12, paddingVertical: 8, borderRadius: 12, backgroundColor: PACE.surface, borderColor: PACE.border, borderWidth: 1 },
  filterChipActive: { backgroundColor: PACE.orange, borderColor: PACE.orange },
  filterLabel: { color: PACE.text, fontFamily: FONTS.monoBold, fontSize: 11, letterSpacing: 0.8 },
  filterLabelActive: { color: "#0B0D12" },
  error: { color: PACE.danger, fontFamily: FONTS.displaySemiBold, fontSize: 13 },
  empty: { color: PACE.textFaint, fontFamily: FONTS.display, fontSize: 14, marginTop: 16 },
  row: { backgroundColor: PACE.surface, borderColor: PACE.border, borderWidth: 1, borderRadius: 16, padding: 14, gap: 6 },
  rowHeader: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  reportedName: { color: PACE.text, fontFamily: FONTS.displaySemiBold, fontSize: 16 },
  statusBadge: { paddingHorizontal: 8, paddingVertical: 3, borderRadius: 6, borderWidth: 1 },
  statusText: { fontFamily: FONTS.monoBold, fontSize: 9, letterSpacing: 0.8 },
  meta: { color: PACE.textDim, fontFamily: FONTS.display, fontSize: 12 },
  metaValue: { color: PACE.text, fontFamily: FONTS.displaySemiBold },
  note: { color: PACE.textFaint, fontFamily: FONTS.display, fontSize: 13, fontStyle: "italic", marginTop: 4 },
  actionRow: { flexDirection: "row", gap: 8, marginTop: 8 },
  actionBtn: { flexGrow: 1, flexBasis: 0, paddingVertical: 8, borderRadius: 12, alignItems: "center", borderWidth: 1 },
  actionPrimary: { backgroundColor: PACE.teal, borderColor: PACE.teal },
  actionPrimaryLabel: { color: "#0B0D12", fontFamily: FONTS.monoBold, fontSize: 11, letterSpacing: 0.5 },
  actionGhost: { backgroundColor: PACE.surface2, borderColor: PACE.border },
  actionGhostLabel: { color: PACE.textDim, fontFamily: FONTS.monoBold, fontSize: 11, letterSpacing: 0.5 },
  actionDanger: { backgroundColor: PACE.surface, borderColor: PACE.danger },
  actionDangerLabel: { color: PACE.danger, fontFamily: FONTS.monoBold, fontSize: 11, letterSpacing: 0.5 },
});
