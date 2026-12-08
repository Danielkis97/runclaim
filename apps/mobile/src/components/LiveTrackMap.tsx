import { useEffect, useMemo, useRef, useState } from "react";
import { Platform, Pressable, StyleSheet, Text, View } from "react-native";
import * as Location from "expo-location";
import MapView, { Marker, Polyline, PROVIDER_DEFAULT, type Region } from "react-native-maps";
import { HexGridOverlay } from "./HexGridOverlay";
import { useUserStore } from "../store/userStore";
import { FONTS, PACE } from "../theme/paceline";
import type { Bbox } from "../types/map";
import type { GpsPoint } from "../types/gps";

type Props = {
  points: GpsPoint[];
  finished?: boolean;
  // Optional reference polyline drawn underneath the live track (used by
  // the rerun feature so the user can see the friend's route as a ghost).
  referencePoints?: Array<{ lat: number; lng: number }>;
  // Optional buddies to render as markers — used by group-runs so each
  // member sees the others moving live on their own map.
  buddyPositions?: Array<{ id: string; username: string | null; lat: number; lng: number }>;
};

const FALLBACK_REGION: Region = {
  latitude: 52.505,
  longitude: 13.405,
  latitudeDelta: 0.01,
  longitudeDelta: 0.01,
};

export function LiveTrackMap({ points, finished = false, referencePoints, buddyPositions }: Props) {
  // Hooks must run on every render, in the same order. We do the
  // platform-specific branching *after* the hooks have all been called.
  const isWeb = Platform.OS === "web";
  const mapRef = useRef<MapView>(null);
  // Once the runner pans/zooms manually we stop yanking the camera back to
  // the latest GPS point — they're inspecting their own loop, not asking
  // for follow-mode. Recenter button re-enables it.
  const [followLatest, setFollowLatest] = useState(true);
  const mapType = useUserStore((state) => state.user.mapType ?? "standard");

  const initialRegion = useMemo<Region>(() => {
    if (points.length === 0) return FALLBACK_REGION;
    const first = points[0];
    return {
      latitude: first.lat,
      longitude: first.lng,
      latitudeDelta: 0.005,
      longitudeDelta: 0.005,
    };
    // initial only — we recenter via animateCamera as new points land
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Seed viewportBbox from the initial region so the hex grid paints
  // immediately rather than waiting for the first user pan.
  const [viewportBbox, setViewportBbox] = useState<Bbox | null>(() => ({
    minLat: initialRegion.latitude - initialRegion.latitudeDelta / 2,
    maxLat: initialRegion.latitude + initialRegion.latitudeDelta / 2,
    minLng: initialRegion.longitude - initialRegion.longitudeDelta / 2,
    maxLng: initialRegion.longitude + initialRegion.longitudeDelta / 2,
  }));

  useEffect(() => {
    if (isWeb) return;
    if (!followLatest) return;
    if (!mapRef.current || points.length === 0) return;
    const last = points[points.length - 1];
    mapRef.current.animateCamera(
      { center: { latitude: last.lat, longitude: last.lng } },
      { duration: 700 },
    );
  }, [isWeb, followLatest, points.length]);

  // One-shot location grab on mount so the map centres on the user before
  // the first GPS point lands. We use ONLY the cached last-known position
  // — never getCurrentPositionAsync, because that competes with the
  // activity recorder's own GPS lock and was causing the runner's points
  // to arrive several seconds late. If there's no cached position the
  // camera stays on FALLBACK_REGION until the recorder pushes the first
  // point; the [points.length] effect above then animates the camera.
  useEffect(() => {
    if (isWeb) return;
    if (points.length > 0) return;
    let cancelled = false;
    (async () => {
      try {
        const { status } = await Location.getForegroundPermissionsAsync();
        if (status !== "granted") return;
        const here = await Location.getLastKnownPositionAsync({});
        if (cancelled || !here || !mapRef.current) return;
        mapRef.current.animateCamera(
          { center: { latitude: here.coords.latitude, longitude: here.coords.longitude } },
          { duration: 400 },
        );
      } catch {
        // best effort
      }
    })();
    return () => { cancelled = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  if (isWeb) {
    return (
      <View style={styles.webFallback}>
        <Text style={styles.webText}>Open the app on iOS or Android to see the map.</Text>
      </View>
    );
  }

  const coordinates = points.map((p) => ({ latitude: p.lat, longitude: p.lng }));
  const start = coordinates.length > 0 ? coordinates[0] : null;
  const current = coordinates.length > 0 ? coordinates[coordinates.length - 1] : null;
  const showEndAsRed = finished && coordinates.length > 1;

  function onRegionChangeComplete(region: Region) {
    setViewportBbox({
      minLat: region.latitude - region.latitudeDelta / 2,
      maxLat: region.latitude + region.latitudeDelta / 2,
      minLng: region.longitude - region.longitudeDelta / 2,
      maxLng: region.longitude + region.longitudeDelta / 2,
    });
  }

  function onPanDrag() {
    if (followLatest) setFollowLatest(false);
  }

  function recenter() {
    setFollowLatest(true);
    if (mapRef.current && points.length > 0) {
      const last = points[points.length - 1];
      mapRef.current.animateCamera(
        { center: { latitude: last.lat, longitude: last.lng } },
        { duration: 400 },
      );
    }
  }

  return (
    <View style={styles.wrap}>
      <MapView
        ref={mapRef}
        provider={PROVIDER_DEFAULT}
        mapType={mapType}
        style={styles.map}
        initialRegion={initialRegion}
        showsUserLocation={false}
        showsMyLocationButton={false}
        showsCompass={false}
        showsScale={false}
        showsPointsOfInterest={false}
        pitchEnabled={false}
        rotateEnabled
        toolbarEnabled={false}
        onPanDrag={onPanDrag}
        onRegionChangeComplete={onRegionChangeComplete}
      >
        <HexGridOverlay bbox={viewportBbox} cells={[]} cellLimit={250} prominent />
        {referencePoints && referencePoints.length > 1 && (
          <Polyline
            coordinates={referencePoints.map((p) => ({ latitude: p.lat, longitude: p.lng }))}
            strokeColor="rgba(255,107,26,0.35)"
            strokeWidth={6}
            lineDashPattern={[8, 6]}
            lineCap="round"
            lineJoin="round"
          />
        )}
        {coordinates.length > 1 && (
          <Polyline
            coordinates={coordinates}
            strokeColor={PACE.orange}
            strokeWidth={5}
            lineCap="round"
            lineJoin="round"
          />
        )}
        {start && (
          <Marker coordinate={start} anchor={{ x: 0.5, y: 0.5 }} tracksViewChanges={false}>
            <View style={[styles.marker, styles.markerStart]} />
          </Marker>
        )}
        {!showEndAsRed && current && coordinates.length > 1 && (
          <Marker coordinate={current} anchor={{ x: 0.5, y: 0.5 }} tracksViewChanges>
            <View style={[styles.marker, styles.markerCurrent]} />
          </Marker>
        )}
        {showEndAsRed && current && (
          <Marker coordinate={current} anchor={{ x: 0.5, y: 0.5 }} tracksViewChanges={false}>
            <View style={[styles.marker, styles.markerEnd]} />
          </Marker>
        )}
        {buddyPositions?.map((buddy) => (
          <Marker
            key={buddy.id}
            coordinate={{ latitude: buddy.lat, longitude: buddy.lng }}
            anchor={{ x: 0.5, y: 0.5 }}
            tracksViewChanges
          >
            <View style={styles.buddyMarker}>
              <Text style={styles.buddyInitial}>{(buddy.username || "?").slice(0, 1).toUpperCase()}</Text>
            </View>
          </Marker>
        ))}
      </MapView>
      {!followLatest && (
        <Pressable style={styles.recenter} onPress={recenter}>
          <Text style={styles.recenterGlyph}>◎</Text>
        </Pressable>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { flex: 1 },
  map: { flex: 1 },
  recenter: {
    position: "absolute",
    right: 14,
    bottom: 14,
    width: 44, height: 44,
    borderRadius: 22,
    backgroundColor: "rgba(11,13,18,0.92)",
    borderColor: PACE.borderHi, borderWidth: 1,
    alignItems: "center", justifyContent: "center",
  },
  recenterGlyph: { color: PACE.orange, fontSize: 24, lineHeight: 26 },
  marker: {
    width: 16, height: 16, borderRadius: 12,
    borderWidth: 2, borderColor: "#0B0D12",
  },
  markerStart: { backgroundColor: PACE.teal },
  markerCurrent: { backgroundColor: PACE.orange },
  markerEnd: { backgroundColor: PACE.danger },
  buddyMarker: {
    width: 28, height: 28, borderRadius: 14,
    backgroundColor: PACE.violet,
    borderColor: PACE.bg, borderWidth: 2,
    alignItems: "center", justifyContent: "center",
  },
  buddyInitial: { color: PACE.text, fontFamily: FONTS.displayBold, fontSize: 12 },
  webFallback: {
    flex: 1,
    backgroundColor: PACE.surface,
    borderColor: PACE.border,
    borderWidth: 1,
    borderRadius: 16,
    alignItems: "center",
    justifyContent: "center",
    padding: 18,
  },
  webText: {
    color: PACE.textDim,
    fontFamily: FONTS.mono,
    fontSize: 12,
    textAlign: "center",
    letterSpacing: 0.4,
  },
});
