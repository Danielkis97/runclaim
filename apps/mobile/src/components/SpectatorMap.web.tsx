import { StyleSheet, Text, View } from "react-native";

import type { LivePosition } from "../services/spectatorApi";
import { FONTS, PACE } from "../theme/paceline";

type Props = { position: LivePosition | null; runnerUsername: string };

/** Web stand-in for the native spectator map. react-native-maps is native-only,
 * so on web we show a coordinate-aware placeholder instead of the live map. */
export function SpectatorMap({ position, runnerUsername }: Props) {
  const live = position?.active && position.lat != null && position.lng != null;
  return (
    <View style={styles.map}>
      <Text style={styles.title}>Live-Karte</Text>
      <Text style={styles.body}>
        {live
          ? `@${runnerUsername} läuft bei ${position!.lat!.toFixed(4)}, ${position!.lng!.toFixed(4)}, die Echtzeit-Karte gibt es in der nativen App.`
          : "Sobald der Läufer startet, erscheint die Position hier, die Live-Karte gibt es in der nativen App."}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  map: {
    ...StyleSheet.absoluteFillObject,
    alignItems: "center",
    justifyContent: "center",
    padding: 24,
    gap: 8,
    backgroundColor: PACE.surface,
  },
  title: { color: PACE.text, fontFamily: FONTS.displayBlackItalic, fontSize: 18 },
  body: { color: PACE.textDim, fontFamily: FONTS.mono, fontSize: 12, textAlign: "center", maxWidth: 360 },
});
