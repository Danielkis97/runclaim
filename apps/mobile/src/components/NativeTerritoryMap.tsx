import { useEffect, useMemo, useRef, useState } from "react";
import { Platform, StyleSheet, Text, View } from "react-native";
import MapView, { Polygon, Polyline, PROVIDER_DEFAULT, type Region } from "react-native-maps";
import { HexGridOverlay } from "./HexGridOverlay";
import { useUserStore } from "../store/userStore";
import { FONTS, PACE } from "../theme/paceline";
import type { Bbox, TerritoryCell } from "../types/map";
import type { HeatmapCell } from "../types/fitness";
import { getCellBorderColor, getCellFillColor, getCellOpacity, type MapViewMode } from "../utils/mapStyles";

type Props = {
  cells: TerritoryCell[];
  onSelectCell: (cell: TerritoryCell) => void;
  onViewportBboxChange?: (bbox: Bbox) => void;
  initialCenter?: { lat: number; lng: number };
  heatmap?: HeatmapCell[];
  viewMode?: MapViewMode;
  meTeamColor?: string | null;
  meRegionCode?: string | null;
  // Optional polyline overlay for "View map after finishing a run" flow.
  // Drawn last so it sits on top of any cells / heatmap polygons.
  routePolyline?: Array<{ latitude: number; longitude: number }>;
  // h3 ids to highlight as "reclaim targets" (cells a rival took from you and
  // still holds). Drawn with a thick danger outline over the owner colour.
  reclaimCellIds?: Set<string>;
};

const FALLBACK_REGION: Region = {
  latitude: 52.505,
  longitude: 13.405,
  latitudeDelta: 0.04,
  longitudeDelta: 0.04,
};

export function NativeTerritoryMap({ cells, onSelectCell, onViewportBboxChange, initialCenter, heatmap, viewMode = "default", meTeamColor, meRegionCode, routePolyline, reclaimCellIds }: Props) {
  // All hooks run unconditionally so the platform fallback below is safe.
  const isWeb = Platform.OS === "web";
  const mapRef = useRef<MapView>(null);
  const lastBboxRef = useRef<string>("");
  const [visibleBbox, setVisibleBbox] = useState<Bbox | null>(null);
  const mapType = useUserStore((state) => state.user.mapType ?? "standard");

  const initialRegion = useMemo<Region>(() => {
    if (initialCenter) {
      return {
        latitude: initialCenter.lat,
        longitude: initialCenter.lng,
        latitudeDelta: 0.01,
        longitudeDelta: 0.01,
      };
    }
    if (cells.length === 0) return FALLBACK_REGION;
    const lats = cells.map((c) => c.center.lat);
    const lngs = cells.map((c) => c.center.lng);
    const minLat = Math.min(...lats);
    const maxLat = Math.max(...lats);
    const minLng = Math.min(...lngs);
    const maxLng = Math.max(...lngs);
    const latitude = (minLat + maxLat) / 2;
    const longitude = (minLng + maxLng) / 2;
    const latitudeDelta = Math.max(0.01, (maxLat - minLat) * 1.4);
    const longitudeDelta = Math.max(0.01, (maxLng - minLng) * 1.4);
    return { latitude, longitude, latitudeDelta, longitudeDelta };
    // initialCenter only matters on mount
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // When the parent passes a new initialCenter (e.g. after async GPS
  // resolution), animate the camera to it. `initialRegion` only applies
  // on mount, so without this the map stays on the FALLBACK_REGION even
  // after the parent learns the user's location.
  useEffect(() => {
    if (!initialCenter || isWeb) return;
    mapRef.current?.animateCamera(
      { center: { latitude: initialCenter.lat, longitude: initialCenter.lng } },
      { duration: 600 },
    );
  }, [initialCenter, isWeb]);

  function emitBbox(region: Region) {
    const minLat = region.latitude - region.latitudeDelta / 2;
    const maxLat = region.latitude + region.latitudeDelta / 2;
    const minLng = region.longitude - region.longitudeDelta / 2;
    const maxLng = region.longitude + region.longitudeDelta / 2;
    const bbox = { minLng, minLat, maxLng, maxLat };
    setVisibleBbox(bbox);
    const key = `${minLng.toFixed(5)},${minLat.toFixed(5)},${maxLng.toFixed(5)},${maxLat.toFixed(5)}`;
    if (key === lastBboxRef.current) return;
    lastBboxRef.current = key;
    onViewportBboxChange?.(bbox);
  }

  if (isWeb) {
    return (
      <View style={styles.fallback}>
        <Text style={styles.fallbackText}>
          Territory map renders on iOS / Android only.{"\n"}
          Open the app on your phone via Expo Go to see polygons.
        </Text>
      </View>
    );
  }

  return (
    <View style={styles.wrap}>
      <MapView
        ref={mapRef}
        provider={PROVIDER_DEFAULT}
        mapType={mapType}
        style={styles.map}
        initialRegion={initialRegion}
        // onMapReady fires once the native map has laid out. We synthesise
        // the initial bbox from initialRegion so the parent's
        // currentBboxRef is populated *before* the user pans — otherwise
        // tapping Refresh falls back to DEFAULT_MAP_BBOX (Berlin) and the
        // just-captured cells disappear. The native onRegionChangeComplete
        // doesn't fire on mount in react-native-maps.
        onMapReady={() => emitBbox(initialRegion)}
        onRegionChangeComplete={emitBbox}
        showsUserLocation
        showsMyLocationButton
      >
        <HexGridOverlay bbox={visibleBbox} cells={cells} />
        {heatmap && heatmap.map((hc) => {
          if (!hc.boundary || hc.boundary.length === 0) return null;
          const coords = hc.boundary.map(([lng, lat]) => ({ latitude: lat, longitude: lng }));
          // Orange intensity scales with capture frequency: 25% min, 95% max.
          const alpha = 0.25 + hc.intensity * 0.70;
          return (
            <Polygon
              key={`heat-${hc.h3_cell_id}`}
              coordinates={coords}
              fillColor={`rgba(255,107,26,${alpha.toFixed(2)})`}
              strokeColor="rgba(255,107,26,0.85)"
              strokeWidth={1.2}
            />
          );
        })}
        {cells.map((cell) => {
          const coordinates = cell.boundary.map(([lng, lat]) => ({ latitude: lat, longitude: lng }));
          const isReclaim = reclaimCellIds?.has(cell.h3_cell_id) ?? false;
          return (
            <Polygon
              key={cell.h3_cell_id}
              coordinates={coordinates}
              fillColor={hexToRgba(getCellFillColor(cell, viewMode, meTeamColor, meRegionCode), getCellOpacity(cell))}
              strokeColor={isReclaim ? PACE.danger : getCellBorderColor(cell)}
              strokeWidth={isReclaim ? 3.5 : 1.5}
              tappable
              onPress={() => onSelectCell(cell)}
            />
          );
        })}
        {routePolyline && routePolyline.length >= 2 && (
          <Polyline
            coordinates={routePolyline}
            strokeColor={PACE.orange}
            strokeWidth={4}
          />
        )}
      </MapView>
    </View>
  );
}

function hexToRgba(hex: string, opacity: number): string {
  if (!hex.startsWith("#")) return hex;
  const clean = hex.replace("#", "");
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  return `rgba(${r}, ${g}, ${b}, ${opacity.toFixed(2)})`;
}

const styles = StyleSheet.create({
  wrap: {
    flex: 1,
    width: "100%",
    overflow: "hidden",
    backgroundColor: PACE.bg,
  },
  map: { flex: 1 },
  fallback: {
    backgroundColor: PACE.bg,
    borderColor: PACE.border,
    borderWidth: 1,
    borderRadius: 16,
    minHeight: 180,
    justifyContent: "center",
    padding: 16,
  },
  fallbackText: {
    color: PACE.textDim,
    fontFamily: FONTS.mono,
    fontSize: 12,
    lineHeight: 18,
    letterSpacing: 0.4,
  },
});
