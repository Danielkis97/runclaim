import type { NativeStackScreenProps } from "@react-navigation/native-stack";
import * as Location from "expo-location";
import { useEffect, useMemo, useRef, useState } from "react";
import { Platform, Pressable, SafeAreaView, ScrollView, StyleSheet, Text, View } from "react-native";
import type { RootStackParamList } from "../navigation/AppNavigator";
import { Card, Row } from "../components/paceline/Card";
import { Chip } from "../components/paceline/Chip";
import { Jersey } from "../components/paceline/Jersey";
import { EmptyState } from "../components/EmptyState";
import { ErrorState } from "../components/ErrorState";
import { LoadingState } from "../components/LoadingState";
import { MapFilterBar } from "../components/MapFilterBar";
import { NativeTerritoryMap } from "../components/NativeTerritoryMap";
import { PrimaryButton } from "../components/PrimaryButton";
import { TerritoryCellDetail } from "../components/TerritoryCellDetail";
import { getCells, getMapSummary } from "../services/mapApi";
import { getHeatmap } from "../services/fitnessApi";
import { getRoute } from "../services/routesApi";
import type { HeatmapCell } from "../types/fitness";
import { mapEmptyState, mapFailureMessage, ownerLabel, statusLabel } from "../services/mapFormatter";
import type { MapSummary, TerritoryCell } from "../types/map";
import { useUserStore } from "../store/userStore";
import { DEFAULT_MAP_BBOX, MAP_FETCH_DEBOUNCE_MS, validateBbox } from "../utils/mapViewport";
import { filterCells, type MapFilter, type MapViewMode } from "../utils/mapStyles";
import { FONTS, PACE } from "../theme/paceline";

type Props = NativeStackScreenProps<RootStackParamList, "TerritoryMap">;

export function TerritoryMapScreen({ navigation, route }: Props) {
  const routeCenter = useMemo(() => {
    if (route.params?.centerLat && route.params?.centerLng) {
      return { lat: route.params.centerLat, lng: route.params.centerLng };
    }
    return undefined;
  }, [route.params?.centerLat, route.params?.centerLng]);
  const reclaimCellIds = useMemo(
    () => (route.params?.reclaimCells ? new Set(route.params.reclaimCells) : undefined),
    [route.params?.reclaimCells],
  );
  const [cells, setCells] = useState<TerritoryCell[]>([]);
  const [summary, setSummary] = useState<MapSummary | null>(null);
  const [filter, setFilter] = useState<MapFilter>("all");
  const [selectedCell, setSelectedCell] = useState<TerritoryCell | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [statsOpen, setStatsOpen] = useState(false);
  const [heatmap, setHeatmap] = useState<HeatmapCell[]>([]);
  const [heatmapVisible, setHeatmapVisible] = useState(false);
  const [initialCenter, setInitialCenter] = useState<{ lat: number; lng: number } | undefined>(routeCenter);
  const [viewMode, setViewMode] = useState<MapViewMode>("default");
  // Polyline overlay loaded when navigated from PostActivity with a routeActivityId.
  const [routePolyline, setRoutePolyline] = useState<Array<{ latitude: number; longitude: number }>>([]);
  const authUser = useUserStore((state) => state.authUser);
  // Most recently emitted viewport bbox; Refresh uses this so tapping the
  // button keeps the user where they panned to instead of jumping to Berlin.
  const currentBboxRef = useRef<typeof DEFAULT_MAP_BBOX | null>(null);

  useEffect(() => {
    getHeatmap(50).then((r) => setHeatmap(r.items)).catch(() => setHeatmap([]));
  }, []);

  // When navigated from PostActivitySummary with a routeActivityId, fetch
  // the activity's GPS points so we can overlay the run as a polyline.
  useEffect(() => {
    const activityId = route.params?.routeActivityId;
    if (!activityId) { setRoutePolyline([]); return; }
    getRoute(activityId)
      .then((r) => {
        setRoutePolyline(r.points.map((p) => ({ latitude: p.lat, longitude: p.lng })));
      })
      .catch(() => setRoutePolyline([]));
  }, [route.params?.routeActivityId]);
  const debounce = useRef<ReturnType<typeof setTimeout> | null>(null);
  const visibleCells = filterCells(cells, filter);

  async function load(bbox = DEFAULT_MAP_BBOX) {
    if (!validateBbox(bbox)) {
      setError("Map area unavailable. Try again later.");
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const [nextCells, nextSummary] = await Promise.all([getCells(bbox), getMapSummary(bbox)]);
      setCells(nextCells);
      setSummary(nextSummary);
    } catch {
      setError(mapFailureMessage());
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    // Three-tier centering: explicit route param > user's GPS > Berlin
    // fallback. We don't request a permission prompt just to open this screen
    // — only use the location if permission was already granted earlier.
    let cancelled = false;
    async function init() {
      if (routeCenter) {
        const d = 0.005;
        load({
          minLat: routeCenter.lat - d,
          maxLat: routeCenter.lat + d,
          minLng: routeCenter.lng - d,
          maxLng: routeCenter.lng + d,
        });
        return;
      }
      // expo-location is native-only; skip it on web and use the default load
      // directly instead of throwing into the catch on every map open.
      try {
        if (Platform.OS === "web") throw new Error("web");
        const { status } = await Location.getForegroundPermissionsAsync();
        if (status === "granted") {
          const here = await Location.getLastKnownPositionAsync({})
            ?? await Location.getCurrentPositionAsync({});
          if (!cancelled && here) {
            const center = { lat: here.coords.latitude, lng: here.coords.longitude };
            setInitialCenter(center);
            const d = 0.005;
            load({
              minLat: center.lat - d,
              maxLat: center.lat + d,
              minLng: center.lng - d,
              maxLng: center.lng + d,
            });
            return;
          }
        }
      } catch {
        // Falls through to default load below.
      }
      if (!cancelled) load();
    }
    init();
    return () => { cancelled = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function scheduleViewportLoad(bbox: typeof DEFAULT_MAP_BBOX) {
    currentBboxRef.current = bbox;
    if (debounce.current) clearTimeout(debounce.current);
    debounce.current = setTimeout(() => load(bbox), MAP_FETCH_DEBOUNCE_MS);
  }

  function refreshCurrentViewport() {
    load(currentBboxRef.current ?? DEFAULT_MAP_BBOX);
  }

  const emptyMessage = !error && !loading ? mapEmptyState(visibleCells.length) : null;

  return (
    <View style={styles.root}>
      <NativeTerritoryMap
        cells={visibleCells}
        reclaimCellIds={reclaimCellIds}
        onSelectCell={setSelectedCell}
        onViewportBboxChange={scheduleViewportLoad}
        initialCenter={initialCenter}
        heatmap={heatmapVisible ? heatmap : undefined}
        viewMode={viewMode}
        meTeamColor={authUser?.team_color ?? null}
        meRegionCode={authUser?.region_code ?? null}
        routePolyline={routePolyline}
      />

      <SafeAreaView style={styles.overlay} pointerEvents="box-none">
        {/* Top row: explicit Back button + location label. The native-stack
            header back was unreliable on this screen, the map's bbox-
            change handlers fire async loads that occasionally race the
            navigation transition. An explicit overlay Pressable bypasses
            the header path entirely. */}
        <View style={styles.topActionRow} pointerEvents="box-none">
          <Pressable
            onPress={() => {
              if (navigation.canGoBack()) navigation.goBack();
              else navigation.navigate("Home");
            }}
            style={styles.backBtn}
            hitSlop={10}
          >
            <Text style={styles.backGlyph}>←</Text>
          </Pressable>
          <View style={styles.locationBar}>
            <Text style={styles.locationGlyph}>⌖</Text>
            <Text style={styles.locationLabel} numberOfLines={1}>
              {authUser?.region_code ? authUser.region_code.toUpperCase() : "TERRITORY"}
            </Text>
          </View>
          <View style={{ width: 38 }} />
        </View>

        <View style={styles.topRow} pointerEvents="box-none">
          <View style={styles.filterWrap}>
            <MapFilterBar value={filter} onChange={setFilter} />
          </View>
          <Pressable onPress={() => setHeatmapVisible((v) => !v)} style={[styles.iconBtn, heatmapVisible && styles.iconBtnActive]}>
            <Text style={[styles.iconGlyph, heatmapVisible && styles.iconGlyphActive]}>🔥</Text>
          </Pressable>
          <Pressable onPress={() => setStatsOpen((v) => !v)} style={styles.iconBtn}>
            <Text style={styles.iconGlyph}>{statsOpen ? "×" : "ℹ"}</Text>
          </Pressable>
        </View>

        <View style={styles.modeRow} pointerEvents="box-none">
          {(["default", "team", "region"] as const).map((mode) => {
            const active = mode === viewMode;
            const label = mode === "default" ? "ALL" : mode === "team" ? "TEAM" : "BUNDESLAND";
            return (
              <Pressable key={mode} onPress={() => setViewMode(mode)} style={[styles.modeChip, active && styles.modeChipActive]}>
                <Text style={[styles.modeLabel, active && styles.modeLabelActive]}>{label}</Text>
              </Pressable>
            );
          })}
        </View>

        <ScrollView style={styles.statsScroll} contentContainerStyle={styles.statsContent} pointerEvents="box-none">
          {loading && <LoadingState message="Loading territory..." />}
          {error && <ErrorState message={error} />}
          {statsOpen && summary && (
            <Card title="Summary">
              <View style={styles.statsGrid}>
                <StatCell label="Total" value={String(summary.total_cells)} accent={PACE.text} />
                <StatCell label="Protected" value={String(summary.protected_cells)} accent={PACE.teal} />
                <StatCell label="Vulnerable" value={String(summary.vulnerable_cells)} accent={PACE.yellow} />
                <StatCell label="Decayed" value={String(summary.decayed_cells)} accent={PACE.pink} />
                <StatCell label="Private" value={String(summary.private_cells)} accent={PACE.violet} />
              </View>
            </Card>
          )}
          {emptyMessage && <EmptyState message={emptyMessage} />}
          {selectedCell && (
            <Card title={statusLabel(selectedCell.status)}>
              <Row label="Owner" value={ownerLabel(selectedCell)} />
              <Row label="Cell ID" value={selectedCell.h3_cell_id} />
              <Row label="Points / hour" value={selectedCell.points_per_hour.toFixed(2)} />
              <TerritoryCellDetail cell={selectedCell} />
            </Card>
          )}
          {statsOpen && heatmap.length > 0 && (
            <Card title="Deine Hot-Cells">
              <Text style={styles.heatHint}>Wo du am häufigsten erobert hast, Capture-Frequency aller Zeiten.</Text>
              {heatmap.slice(0, 5).map((cell, idx) => (
                <View key={cell.h3_cell_id} style={styles.heatRow}>
                  <View
                    style={[
                      styles.heatBlock,
                      { backgroundColor: `rgba(255,107,26,${0.25 + cell.intensity * 0.7})` },
                    ]}
                  />
                  <View style={{ flex: 1 }}>
                    <Text style={styles.heatTitle}>
                      #{idx + 1} · {cell.h3_cell_id.slice(0, 12)}…
                    </Text>
                    <Text style={styles.heatMeta}>
                      {cell.capture_count} capture{cell.capture_count === 1 ? "" : "s"} · {cell.total_points} pts
                    </Text>
                  </View>
                </View>
              ))}
            </Card>
          )}
        </ScrollView>

        <View style={styles.footer}>
          <PrimaryButton onPress={refreshCurrentViewport}>
            {loading ? "Loading →" : "Refresh →"}
          </PrimaryButton>
        </View>
      </SafeAreaView>
    </View>
  );
}

function StatCell({ label, value, accent }: { label: string; value: string; accent: string }) {
  return (
    <View style={styles.statCell}>
      <Jersey size={22} color={accent}>{value}</Jersey>
      <Text style={styles.statLabel}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: PACE.bg },
  overlay: { ...StyleSheet.absoluteFillObject, padding: 14, flexDirection: "column" },

  topActionRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
    marginBottom: 8,
  },
  backBtn: {
    width: 38, height: 38, borderRadius: 14,
    backgroundColor: "rgba(11,13,18,0.85)",
    borderColor: PACE.borderHi, borderWidth: 1,
    alignItems: "center", justifyContent: "center",
  },
  backGlyph: { color: PACE.text, fontFamily: FONTS.displayBlack, fontSize: 18, lineHeight: 20 },
  locationBar: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 999,
    backgroundColor: "rgba(11,13,18,0.85)",
    borderColor: PACE.borderHi,
    borderWidth: 1,
  },
  locationGlyph: { color: PACE.orange, fontSize: 14 },
  locationLabel: {
    color: PACE.text,
    fontFamily: FONTS.monoBold,
    fontSize: 11,
    letterSpacing: 1,
  },
  topRow: { flexDirection: "row", gap: 8, alignItems: "flex-start" },
  filterWrap: { flex: 1 },
  modeRow: { flexDirection: "row", gap: 6, marginTop: 8 },
  modeChip: {
    paddingHorizontal: 13,
    paddingVertical: 6,
    borderRadius: 999,
    backgroundColor: "rgba(11,13,18,0.85)",
    borderColor: PACE.border,
    borderWidth: 1,
  },
  modeChipActive: {
    backgroundColor: PACE.orange,
    borderColor: PACE.orange,
  },
  modeLabel: {
    color: PACE.text,
    fontFamily: FONTS.monoBold,
    fontSize: 10,
    letterSpacing: 0.8,
  },
  modeLabelActive: { color: "#0B0D12" },
  iconBtn: {
    width: 36,
    height: 36,
    borderRadius: 999,
    backgroundColor: "rgba(11,13,18,0.85)",
    borderColor: PACE.border,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  iconGlyph: { color: PACE.text, fontFamily: FONTS.displayBlack, fontSize: 18 },
  iconBtnActive: { backgroundColor: "rgba(255,107,26,0.95)", borderColor: PACE.orange },
  iconGlyphActive: { color: "#0B0D12" },

  statsScroll: { marginTop: 12, maxHeight: "55%" },
  statsContent: { gap: 12, paddingBottom: 12 },

  statsGrid: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  statCell: {
    flexGrow: 1,
    flexBasis: "30%",
    backgroundColor: PACE.bg,
    borderColor: PACE.border,
    borderWidth: 1,
    borderRadius: 14,
    padding: 10,
  },
  statLabel: {
    color: PACE.textFaint,
    fontFamily: FONTS.monoBold,
    fontSize: 10,
    letterSpacing: 1,
    textTransform: "uppercase",
    marginTop: 4,
  },

  footer: { marginTop: "auto", flexDirection: "row" },

  heatHint: { color: PACE.textDim, fontFamily: FONTS.display, fontSize: 12, marginBottom: 8 },
  heatRow: { flexDirection: "row", alignItems: "center", gap: 10, marginTop: 6 },
  heatBlock: { width: 18, height: 18, borderRadius: 4, borderColor: PACE.border, borderWidth: 1 },
  heatTitle: { color: PACE.text, fontFamily: FONTS.displaySemiBold, fontSize: 12 },
  heatMeta: { color: PACE.textDim, fontFamily: FONTS.mono, fontSize: 10, marginTop: 2 },
});
