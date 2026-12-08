import type { NativeStackScreenProps } from "@react-navigation/native-stack";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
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
import { Card } from "../components/paceline/Card";
import { Chip } from "../components/paceline/Chip";
import { Jersey } from "../components/paceline/Jersey";
import { SkeletonRouteRow } from "../components/Skeleton";
import type { RootStackParamList } from "../navigation/AppNavigator";
import { listRoutes, type RouteFilter, type RouteListItem } from "../services/routesApi";
import { useUserStore } from "../store/userStore";
import type { SavedRouteFilter } from "../types/user";
import { FONTS, PACE } from "../theme/paceline";
import { formatDistance } from "../utils/distance";
import { formatDuration } from "../utils/time";

type Props = NativeStackScreenProps<RootStackParamList, "Routes">;

// Stable reference for the "no saved filters" case so the Zustand selector
// doesn't return a new [] each call (which would re-trigger renders forever).
const EMPTY_FILTERS: SavedRouteFilter[] = [];

const TYPE_FILTERS: Array<{ key: string | undefined; label: string }> = [
  { key: undefined, label: "Alle" },
  { key: "run", label: "Run" },
  { key: "walk_capture", label: "Walk" },
  { key: "intervals", label: "Intervalle" },
  { key: "tempo", label: "Tempo" },
  { key: "easy", label: "Easy" },
];

export function RoutesScreen({ navigation }: Props) {
  const [routes, setRoutes] = useState<RouteListItem[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [tag, setTag] = useState("");
  const [activityType, setActivityType] = useState<string | undefined>(undefined);
  const [showSavePrompt, setShowSavePrompt] = useState(false);
  const [presetName, setPresetName] = useState("");

  // CRITICAL: do NOT use `?? []` in a Zustand selector. The inline empty
  // array is a new reference every call, which makes React's
  // useSyncExternalStore think the snapshot keeps changing and triggers
  // an infinite update loop. Subscribe to the raw value (possibly
  // undefined) and default to a module-level constant below.
  const savedFiltersRaw = useUserStore((s) => s.user.savedRouteFilters);
  const savedFilters = savedFiltersRaw ?? EMPTY_FILTERS;
  const addSavedFilter = useUserStore((s) => s.addSavedRouteFilter);
  const removeSavedFilter = useUserStore((s) => s.removeSavedRouteFilter);

  const filter: RouteFilter = useMemo(() => ({
    tag: tag.trim() || undefined,
    activityType,
  }), [tag, activityType]);

  const isFilterActive = !!(filter.tag || filter.activityType);

  const loadRoutes = useCallback(async () => {
    setError(null);
    try {
      const next = await listRoutes(50, 0, filter);
      setRoutes(next);
    } catch (err) {
      setError(humanizeRoutesError((err as Error).message));
    }
  }, [filter]);

  // The [loadRoutes]-effect below handles the initial load AND filter
  // changes. The focus listener only needs to fire on subsequent focuses
  // (e.g. user navigates back from RouteDetail after deleting a route).
  // Skip the first invocation so we don't double-load on mount.
  // Found by code review.
  const skipNextFocus = useRef(true);
  useEffect(() => {
    const unsubscribe = navigation.addListener("focus", () => {
      if (skipNextFocus.current) {
        skipNextFocus.current = false;
        return;
      }
      loadRoutes();
    });
    return unsubscribe;
  }, [navigation, loadRoutes]);

  useEffect(() => { loadRoutes(); }, [loadRoutes]);

  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    await loadRoutes();
    setRefreshing(false);
  }, [loadRoutes]);

  function applyPreset(preset: SavedRouteFilter) {
    setTag(preset.tag ?? "");
    setActivityType(preset.activityType);
  }

  function saveCurrentFilter() {
    if (!isFilterActive) {
      Alert.alert("Nichts zu speichern", "Setze erst einen Filter, dann kannst du ihn speichern.");
      return;
    }
    setPresetName("");
    setShowSavePrompt(true);
  }

  function confirmSave() {
    const name = presetName.trim();
    if (!name) return;
    const preset: SavedRouteFilter = {
      id: `f-${Date.now().toString(36)}`,
      name,
      tag: filter.tag,
      activityType: filter.activityType,
    };
    addSavedFilter(preset);
    setShowSavePrompt(false);
  }

  function clearFilter() {
    setTag("");
    setActivityType(undefined);
  }

  return (
    <SafeAreaView style={styles.safe}>
      <ScrollView
        contentContainerStyle={styles.content}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={PACE.orange} colors={[PACE.orange]} />}
      >
        <View style={styles.headerRow}>
          <Chip kind="ghost">History</Chip>
          <Pressable onPress={() => navigation.popToTop()} style={styles.homeBtn}>
            <Text style={styles.homeBtnLabel}>← Home</Text>
          </Pressable>
        </View>
        <Text style={styles.title}>
          Your <Text style={styles.titleAccent}>routes</Text>.
        </Text>

        <TextInput
          value={tag}
          onChangeText={setTag}
          placeholder="Tag-Suche (z.B. tempo)"
          placeholderTextColor={PACE.textFaint}
          style={styles.search}
          autoCapitalize="none"
          autoCorrect={false}
        />

        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipRow}>
          {TYPE_FILTERS.map((opt) => {
            const active = activityType === opt.key;
            return (
              <Pressable
                key={opt.label}
                onPress={() => setActivityType(opt.key)}
                style={[styles.typeChip, active && styles.typeChipActive]}
              >
                <Text style={[styles.typeChipLabel, active && styles.typeChipLabelActive]}>
                  {opt.label.toUpperCase()}
                </Text>
              </Pressable>
            );
          })}
        </ScrollView>

        {savedFilters.length > 0 && (
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipRow}>
            {savedFilters.map((preset) => (
              <Pressable
                key={preset.id}
                onPress={() => applyPreset(preset)}
                onLongPress={() => removeSavedFilter(preset.id)}
                style={styles.presetChip}
              >
                <Text style={styles.presetChipLabel}>★ {preset.name}</Text>
              </Pressable>
            ))}
          </ScrollView>
        )}

        <View style={styles.filterActions}>
          {isFilterActive && (
            <>
              <Pressable onPress={clearFilter} style={[styles.smallBtn, styles.smallBtnGhost]}>
                <Text style={styles.smallBtnGhostLabel}>Filter zurücksetzen</Text>
              </Pressable>
              <Pressable onPress={saveCurrentFilter} style={[styles.smallBtn, styles.smallBtnPrimary]}>
                <Text style={styles.smallBtnPrimaryLabel}>Als Preset speichern</Text>
              </Pressable>
            </>
          )}
        </View>

        {routes === null && !error && (
          <>
            <SkeletonRouteRow />
            <SkeletonRouteRow />
            <SkeletonRouteRow />
          </>
        )}

        {error && (
          <Card>
            <Text style={styles.error}>{error}</Text>
          </Card>
        )}

        {routes && routes.length === 0 && (
          <Card>
            <Text style={styles.muted}>
              {isFilterActive
                ? "Keine Treffer für diesen Filter."
                : "No routes yet. Start a run and your line will show up here."}
            </Text>
          </Card>
        )}

        {routes?.map((r) => (
          <Pressable key={r.id} style={styles.row} onPress={() => navigation.navigate("RouteDetail", { activityId: r.id })}>
            <View style={styles.rowIcon}>
              <Jersey size={20} color={r.is_valid_for_capture ? PACE.orange : PACE.textDim}>
                {r.type.slice(0, 1).toUpperCase()}
              </Jersey>
            </View>
            <View style={styles.rowBody}>
              <Text style={styles.rowTitle}>
                {r.type.replace("_", " ")} · {formatDate(r.started_at)}
              </Text>
              <Text style={styles.rowMeta}>
                {formatDistance(r.distance_m)} · {formatDuration(r.duration_seconds)} · {r.avg_speed_kmh.toFixed(1)} km/h
              </Text>
              <Text style={styles.rowStatus}>{statusLabel(r.analysis_status)}</Text>
            </View>
            <Text style={styles.chev}>→</Text>
          </Pressable>
        ))}
      </ScrollView>

      <Modal visible={showSavePrompt} transparent animationType="fade" onRequestClose={() => setShowSavePrompt(false)}>
        <View style={styles.modalBackdrop}>
          <View style={styles.modalSheet}>
            <Text style={styles.modalTitle}>Filter benennen</Text>
            <TextInput
              value={presetName}
              onChangeText={setPresetName}
              placeholder="z.B. Tempo-Läufe Q1"
              placeholderTextColor={PACE.textFaint}
              style={styles.search}
              autoFocus
            />
            <View style={styles.modalRow}>
              <Pressable onPress={() => setShowSavePrompt(false)} style={[styles.smallBtn, styles.smallBtnGhost]}>
                <Text style={styles.smallBtnGhostLabel}>Abbrechen</Text>
              </Pressable>
              <Pressable onPress={confirmSave} style={[styles.smallBtn, styles.smallBtnPrimary]}>
                <Text style={styles.smallBtnPrimaryLabel}>Speichern</Text>
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

function humanizeRoutesError(message: string): string {
  if (message.includes("routes_list_failed_500")) {
    return "Server-Fehler beim Laden, Backend prüft seine Datenbank. Refresh in einem Moment.";
  }
  if (message.includes("routes_list_failed_401")) {
    return "Anmeldung abgelaufen. Bitte neu einloggen.";
  }
  if (message.includes("routes_list_failed_502") || message.includes("routes_list_failed_503")) {
    return "Server gerade offline. Versuche es gleich nochmal.";
  }
  if (message.includes("Failed to fetch") || message.includes("Network request failed")) {
    return "Keine Verbindung zum Server.";
  }
  if (message.startsWith("routes_list_failed_")) {
    return `Server antwortet mit ${message.replace("routes_list_failed_", "Status ")}.`;
  }
  return `Konnte Routen nicht laden: ${message}`;
}

function formatDate(iso: string | null): string {
  if (!iso) return "—";
  const d = new Date(iso);
  return `${d.toLocaleDateString()} ${d.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}`;
}

function statusLabel(status: string): string {
  switch (status) {
    case "valid_capture":
      return "Capture · counted";
    case "valid_activity_no_capture":
      return "Valid · no zone closed";
    case "invalid_for_capture":
      return "Logged · not eligible";
    case "error":
      return "Error · not analyzed";
    default:
      return status;
  }
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: PACE.bg },
  content: { padding: 18, gap: 14 },
  title: { color: PACE.text, fontFamily: FONTS.displayBlackItalic, fontSize: 40, lineHeight: 42, letterSpacing: -1.3, marginTop: 4 },
  titleAccent: { color: PACE.orange },
  headerRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginBottom: 4 },
  homeBtn: { paddingHorizontal: 12, paddingVertical: 6, borderRadius: 12, backgroundColor: PACE.surface, borderColor: PACE.border, borderWidth: 1 },
  homeBtnLabel: { color: PACE.text, fontFamily: FONTS.monoBold, fontSize: 11, letterSpacing: 0.5, textTransform: "uppercase" },
  search: {
    color: PACE.text,
    fontFamily: FONTS.display,
    fontSize: 14,
    backgroundColor: PACE.surface,
    borderColor: PACE.border,
    borderWidth: 1,
    borderRadius: 14,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  chipRow: { gap: 6, paddingRight: 8 },
  typeChip: { paddingHorizontal: 12, paddingVertical: 8, borderRadius: 12, backgroundColor: PACE.surface, borderColor: PACE.border, borderWidth: 1 },
  typeChipActive: { backgroundColor: PACE.orange, borderColor: PACE.orange },
  typeChipLabel: { color: PACE.text, fontFamily: FONTS.monoBold, fontSize: 11, letterSpacing: 0.8 },
  typeChipLabelActive: { color: "#0B0D12" },
  presetChip: { paddingHorizontal: 12, paddingVertical: 8, borderRadius: 12, backgroundColor: PACE.surface2, borderColor: PACE.violet, borderWidth: 1 },
  presetChipLabel: { color: PACE.violet, fontFamily: FONTS.monoBold, fontSize: 11, letterSpacing: 0.5 },
  filterActions: { flexDirection: "row", gap: 8, flexWrap: "wrap" },
  smallBtn: { paddingHorizontal: 12, paddingVertical: 8, borderRadius: 12, alignItems: "center", borderWidth: 1 },
  smallBtnGhost: { backgroundColor: PACE.surface, borderColor: PACE.border },
  smallBtnGhostLabel: { color: PACE.textDim, fontFamily: FONTS.monoBold, fontSize: 10, letterSpacing: 0.6 },
  smallBtnPrimary: { backgroundColor: PACE.teal, borderColor: PACE.teal },
  smallBtnPrimaryLabel: { color: "#0B0D12", fontFamily: FONTS.monoBold, fontSize: 10, letterSpacing: 0.6 },
  error: { color: PACE.danger, fontFamily: FONTS.displaySemiBold, fontSize: 13 },
  muted: { color: PACE.textDim, fontFamily: FONTS.display, fontSize: 13 },
  row: { flexDirection: "row", alignItems: "center", gap: 12, backgroundColor: PACE.surface, borderColor: PACE.border, borderWidth: 1, borderRadius: 16, padding: 14 },
  rowIcon: { width: 40, height: 40, borderRadius: 14, backgroundColor: PACE.bg, borderColor: PACE.border, borderWidth: 1, alignItems: "center", justifyContent: "center" },
  rowBody: { flex: 1 },
  rowTitle: { color: PACE.text, fontFamily: FONTS.displaySemiBold, fontSize: 14, textTransform: "capitalize" },
  rowMeta: { color: PACE.textDim, fontFamily: FONTS.mono, fontSize: 11, marginTop: 3, letterSpacing: 0.3 },
  rowStatus: { color: PACE.textFaint, fontFamily: FONTS.monoBold, fontSize: 10, letterSpacing: 0.6, textTransform: "uppercase", marginTop: 4 },
  chev: { color: PACE.textDim, fontSize: 22, paddingHorizontal: 4 },
  modalBackdrop: { flex: 1, backgroundColor: "rgba(11,13,18,0.85)", justifyContent: "center", padding: 20 },
  modalSheet: { backgroundColor: PACE.surface, borderColor: PACE.border, borderWidth: 1, borderRadius: 16, padding: 16, gap: 10 },
  modalTitle: { color: PACE.text, fontFamily: FONTS.displayBlackItalic, fontSize: 22 },
  modalRow: { flexDirection: "row", gap: 8 },
});
