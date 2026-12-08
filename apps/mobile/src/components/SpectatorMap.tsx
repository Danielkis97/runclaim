import { useEffect, useRef } from "react";
import { StyleSheet, Text, View } from "react-native";
import MapView, { Marker, PROVIDER_DEFAULT, type Region } from "react-native-maps";

import { PulseRing } from "./paceline/PulseRing";
import type { LivePosition } from "../services/spectatorApi";
import { FONTS, PACE } from "../theme/paceline";

type Props = { position: LivePosition | null; runnerUsername: string };

/** Full-bleed live map for the spectator view (native). The `.web.tsx` sibling
 * renders a placeholder so importing this never pulls react-native-maps —
 * which references native-only modules — into the web bundle. */
export function SpectatorMap({ position, runnerUsername }: Props) {
  const mapRef = useRef<MapView>(null);

  // Recenter the camera on each new fix.
  useEffect(() => {
    if (!position?.active || !mapRef.current || position.lat == null || position.lng == null) return;
    mapRef.current.animateCamera(
      { center: { latitude: position.lat, longitude: position.lng } },
      { duration: 600 },
    );
  }, [position?.lat, position?.lng, position?.active]);

  const initialRegion: Region = position?.active && position.lat != null && position.lng != null
    ? { latitude: position.lat, longitude: position.lng, latitudeDelta: 0.005, longitudeDelta: 0.005 }
    : { latitude: 52.505, longitude: 13.405, latitudeDelta: 0.04, longitudeDelta: 0.04 };

  return (
    <MapView
      ref={mapRef}
      provider={PROVIDER_DEFAULT}
      style={styles.map}
      initialRegion={initialRegion}
      pitchEnabled={false}
      toolbarEnabled={false}
    >
      {position?.active && position.lat != null && position.lng != null && (
        <Marker
          coordinate={{ latitude: position.lat, longitude: position.lng }}
          anchor={{ x: 0.5, y: 0.5 }}
          tracksViewChanges
        >
          <View style={styles.runnerMarkerWrap}>
            <PulseRing size={56} color={PACE.violet} durationSec={1.8} style={{ left: -10, top: -10 }} />
            <View style={styles.runnerMarker}>
              <Text style={styles.runnerInitial}>{(runnerUsername || "?").slice(0, 1).toUpperCase()}</Text>
            </View>
          </View>
        </Marker>
      )}
    </MapView>
  );
}

const styles = StyleSheet.create({
  map: { ...StyleSheet.absoluteFillObject },
  runnerMarkerWrap: { width: 36, height: 36, alignItems: "center", justifyContent: "center" },
  runnerMarker: {
    width: 36, height: 36, borderRadius: 18,
    backgroundColor: PACE.orange,
    borderColor: PACE.bg, borderWidth: 3,
    alignItems: "center", justifyContent: "center",
    shadowColor: "#000", shadowOpacity: 0.4, shadowRadius: 6, elevation: 8,
  },
  runnerInitial: { color: "#0B0D12", fontFamily: FONTS.displayBlack, fontSize: 16 },
});
