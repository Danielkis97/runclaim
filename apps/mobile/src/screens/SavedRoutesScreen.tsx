import type { NativeStackScreenProps } from "@react-navigation/native-stack";
import { useCallback, useEffect, useState } from "react";
import { Alert, Pressable, RefreshControl, SafeAreaView, ScrollView, StyleSheet, Text, View } from "react-native";
import { ErrorState } from "../components/ErrorState";
import { RouteThumb, isLoopPolyline } from "../components/RouteThumb";
import { Card } from "../components/paceline/Card";
import { Chip } from "../components/paceline/Chip";
import { Jersey } from "../components/paceline/Jersey";
import { PrimaryButton } from "../components/PrimaryButton";
import { useToast } from "../components/Toast";
import type { RootStackParamList } from "../navigation/AppNavigator";
import { deleteSavedRoute, getSavedRoute, listSavedRoutes, type SavedRouteListItem } from "../services/savedRoutesApi";
import { useActivityStore } from "../store/activityStore";
import { FONTS, PACE } from "../theme/paceline";
import { formatDistance } from "../utils/distance";

type Props = NativeStackScreenProps<RootStackParamList, "SavedRoutes">;

type FilterKey = "all" | "loop" | "open" | "long";

const FILTERS: Array<{ key: FilterKey; label: string }> = [
  { key: "all", label: "ALLE" },
  { key: "loop", label: "LOOPS" },
  { key: "open", label: "OPEN" },
  { key: "long", label: "≥ 5 KM" },
];

export function SavedRoutesScreen({ navigation }: Props) {
  const { showToast } = useToast();
  const [items, setItems] = useState<SavedRouteListItem[]>([]);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [filter, setFilter] = useState<FilterKey>("all");
  // Lazy-fetched polylines per saved-route id for the SVG thumbnail row.
  const [thumbCache, setThumbCache] = useState<Record<number, Array<{ lat: number; lng: number }>>>({});
  const setPlannedRouteId = useActivityStore((s) => s.setPlannedRouteId);

  const load = useCallback(async () => {
    setError(null);
    try {
      setItems(await listSavedRoutes());
    } catch (err) {
      setError((err as Error).message || "load_failed");
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  // Fetch polylines for visible rows. Cached so re-renders don't re-fetch.
  useEffect(() => {
    let cancelled = false;
    (async () => {
      for (const item of items) {
        if (thumbCache[item.id]) continue;
        try {
          const full = await getSavedRoute(item.id);
          if (cancelled) return;
          setThumbCache((cur) => ({ ...cur, [item.id]: full.polyline }));
        } catch {
          // skip; row falls back to placeholder
        }
      }
    })();
    return () => { cancelled = true; };
    // thumbCache deliberately omitted from deps.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [items]);

  function visible(item: SavedRouteListItem): boolean {
    if (filter === "all") return true;
    if (filter === "long") return item.distance_m >= 5_000;
    const looped = isLoopPolyline(thumbCache[item.id]);
    if (filter === "loop") return looped;
    if (filter === "open") return !looped;
    return true;
  }

  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    await load();
    setRefreshing(false);
  }, [load]);

  function confirmDelete(item: SavedRouteListItem) {
    Alert.alert(
      "Route löschen?",
      item.name,
      [
        { text: "Abbrechen", style: "cancel" },
        {
          text: "Löschen",
          style: "destructive",
          onPress: async () => {
            try {
              await deleteSavedRoute(item.id);
              setItems((prev) => prev.filter((r) => r.id !== item.id));
            } catch (err) {
              showToast(`Löschen fehlgeschlagen: ${(err as Error).message}`, "error");
            }
          },
        },
      ],
    );
  }

  function startRoute(item: SavedRouteListItem) {
    setPlannedRouteId(item.id);
    navigation.navigate("LiveActivity", { type: "run" });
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
          <Chip kind="ghost">Saved routes</Chip>
        </View>

        <Text style={styles.title}>Geplante <Text style={styles.titleAccent}>Routen</Text>.</Text>
        <Text style={styles.subtitle}>
          Gespeicherte Routen kannst du nachlaufen, die Original-Spur erscheint als Ghost-Linie über dem Live-Track.
        </Text>

        {error && <ErrorState message={error} onRetry={load} />}

        {/* Filter chip rail */}
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.filterRow}>
          {FILTERS.map((opt) => {
            const active = filter === opt.key;
            return (
              <Pressable
                key={opt.key}
                onPress={() => setFilter(opt.key)}
                style={[styles.filterChip, active && styles.filterChipActive]}
              >
                <Text style={[styles.filterLabel, active && styles.filterLabelActive]}>{opt.label}</Text>
              </Pressable>
            );
          })}
        </ScrollView>

        {items.length === 0 && (
          <Card>
            <Text style={styles.muted}>
              Noch keine gespeicherten Routen. Tippe "Als Route speichern" auf einer Aktivität, um sie hier abzulegen.
            </Text>
          </Card>
        )}

        {items.filter(visible).map((item) => {
          const polyline = thumbCache[item.id];
          const looped = isLoopPolyline(polyline);
          return (
            <View key={item.id} style={styles.routeRow}>
              <RouteThumb points={polyline} width={78} height={60} loop={looped} />
              <View style={{ flex: 1, gap: 4 }}>
                <View style={styles.routeHeaderRow}>
                  <Text style={styles.routeName} numberOfLines={1}>{item.name}</Text>
                  {looped && <Chip kind="orange" size="sm">LOOP</Chip>}
                </View>
                <Text style={styles.routeMeta}>
                  {formatDistance(item.distance_m)} · {new Date(item.created_at).toLocaleDateString()}
                </Text>
                <View style={styles.routeActions}>
                  <Pressable onPress={() => startRoute(item)} style={[styles.routeBtn, styles.routeBtnPrimary]}>
                    <Text style={styles.routeBtnPrimaryLabel}>▶ START</Text>
                  </Pressable>
                  <Pressable onPress={() => confirmDelete(item)} style={[styles.routeBtn, styles.routeBtnGhost]}>
                    <Text style={styles.routeBtnGhostLabel}>DEL</Text>
                  </Pressable>
                </View>
              </View>
            </View>
          );
        })}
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
  title: { color: PACE.text, fontFamily: FONTS.displayBlackItalic, fontSize: 36, lineHeight: 40, letterSpacing: -1.2, marginTop: 6 },
  titleAccent: { color: PACE.orange },
  subtitle: { color: PACE.textDim, fontFamily: FONTS.display, fontSize: 14, lineHeight: 20 },
  row: { flexDirection: "row", gap: 12, alignItems: "center" },
  meta: { color: PACE.textDim, fontFamily: FONTS.mono, fontSize: 11, marginTop: 2 },
  actions: { gap: 6 },
  muted: { color: PACE.textDim, fontFamily: FONTS.display, fontSize: 13 },
  error: { color: PACE.danger, fontFamily: FONTS.displaySemiBold, fontSize: 13 },

  filterRow: { gap: 6, paddingRight: 8 },
  filterChip: {
    paddingHorizontal: 12, paddingVertical: 8,
    borderRadius: 12,
    backgroundColor: PACE.surface,
    borderColor: PACE.border, borderWidth: 1,
  },
  filterChipActive: { backgroundColor: PACE.orange, borderColor: PACE.orange },
  filterLabel: { color: PACE.text, fontFamily: FONTS.monoBold, fontSize: 11, letterSpacing: 0.8 },
  filterLabelActive: { color: "#0B0D12" },

  routeRow: {
    flexDirection: "row", alignItems: "center", gap: 12,
    paddingVertical: 12, paddingHorizontal: 12,
    backgroundColor: PACE.surface,
    borderColor: PACE.border, borderWidth: 1,
    borderRadius: 16,
  },
  routeHeaderRow: { flexDirection: "row", alignItems: "center", gap: 8 },
  routeName: {
    flexShrink: 1,
    color: PACE.text, fontFamily: FONTS.displaySemiBold, fontSize: 14,
  },
  routeMeta: { color: PACE.textDim, fontFamily: FONTS.mono, fontSize: 11, letterSpacing: 0.3 },
  routeActions: { flexDirection: "row", gap: 6, marginTop: 4 },
  routeBtn: { paddingHorizontal: 10, paddingVertical: 6, borderRadius: 12 },
  routeBtnPrimary: { backgroundColor: PACE.orange },
  routeBtnPrimaryLabel: { color: "#0B0D12", fontFamily: FONTS.monoBold, fontSize: 10, letterSpacing: 0.6 },
  routeBtnGhost: { borderWidth: 1, borderColor: PACE.border },
  routeBtnGhostLabel: { color: PACE.textDim, fontFamily: FONTS.monoBold, fontSize: 10, letterSpacing: 0.6 },
});
