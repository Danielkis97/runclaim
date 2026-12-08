import { useMemo } from "react";
import { Platform, StyleSheet, Text, View } from "react-native";
import MapView, { Marker, Polyline, PROVIDER_DEFAULT, type Region } from "react-native-maps";
import { FONTS, PACE } from "../theme/paceline";
import type { GpsPoint } from "../types/gps";

type Props = {
  points: GpsPoint[];
  height?: number;
};

const FALLBACK_REGION: Region = {
  latitude: 52.505,
  longitude: 13.405,
  latitudeDelta: 0.005,
  longitudeDelta: 0.005,
};

/**
 * Static (no-follow) map that frames an entire finished route. Used on
 * PostActivitySummary so the runner sees the line they ran.
 */
export function RoutePreviewMap({ points, height = 280 }: Props) {
  const isWeb = Platform.OS === "web";

  const region = useMemo<Region>(() => {
    if (points.length === 0) return FALLBACK_REGION;
    let minLat = Infinity;
    let maxLat = -Infinity;
    let minLng = Infinity;
    let maxLng = -Infinity;
    for (const p of points) {
      if (p.lat < minLat) minLat = p.lat;
      if (p.lat > maxLat) maxLat = p.lat;
      if (p.lng < minLng) minLng = p.lng;
      if (p.lng > maxLng) maxLng = p.lng;
    }
    const latitude = (minLat + maxLat) / 2;
    const longitude = (minLng + maxLng) / 2;
    // Add 35 % padding around the bounding box so the line doesn't kiss
    // the edges of the map.
    const latitudeDelta = Math.max((maxLat - minLat) * 1.35, 0.002);
    const longitudeDelta = Math.max((maxLng - minLng) * 1.35, 0.002);
    return { latitude, longitude, latitudeDelta, longitudeDelta };
  }, [points]);

  if (isWeb || points.length === 0) {
    return (
      <View style={[styles.fallback, { height }]}>
        <Text style={styles.fallbackText}>
          {points.length === 0 ? `No GPS points recorded.` : `Open on iOS or Android to see the route.`}
        </Text>
      </View>
    );
  }

  const coordinates = points.map((p) => ({ latitude: p.lat, longitude: p.lng }));
  const start = coordinates[0];
  const end = coordinates[coordinates.length - 1];

  return (
    <View style={[styles.wrap, { height }]}>
      <MapView
        provider={PROVIDER_DEFAULT}
        style={styles.map}
        initialRegion={region}
        pitchEnabled={false}
        rotateEnabled={false}
        scrollEnabled={false}
        zoomEnabled={false}
        toolbarEnabled={false}
        showsCompass={false}
        showsScale={false}
        showsPointsOfInterest={false}
      >
        <Polyline
          coordinates={coordinates}
          strokeColor={PACE.orange}
          strokeWidth={5}
          lineCap="round"
          lineJoin="round"
        />
        <Marker coordinate={start} anchor={{ x: 0.5, y: 0.5 }}>
          <View style={[styles.marker, styles.markerStart]} />
        </Marker>
        {coordinates.length > 1 && (
          <Marker coordinate={end} anchor={{ x: 0.5, y: 0.5 }}>
            <View style={[styles.marker, styles.markerEnd]} />
          </Marker>
        )}
      </MapView>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    width: "100%",
    borderRadius: 16,
    overflow: "hidden",
    backgroundColor: PACE.bg,
    borderColor: PACE.border,
    borderWidth: 1,
  },
  map: { flex: 1 },
  fallback: {
    width: "100%",
    backgroundColor: PACE.bg,
    borderColor: PACE.border,
    borderWidth: 1,
    borderRadius: 16,
    alignItems: "center",
    justifyContent: "center",
    padding: 16,
  },
  fallbackText: {
    color: PACE.textDim,
    fontFamily: FONTS.mono,
    fontSize: 12,
    letterSpacing: 0.4,
  },
  marker: {
    width: 14,
    height: 14,
    borderRadius: 7,
    borderWidth: 2,
    borderColor: "#0B0D12",
  },
  markerStart: { backgroundColor: PACE.teal },
  markerEnd: { backgroundColor: PACE.orange },
});
