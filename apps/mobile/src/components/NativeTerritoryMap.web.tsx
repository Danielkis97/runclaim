import { StyleSheet, Text, View } from "react-native";
import { FONTS, PACE } from "../theme/paceline";
import type { Bbox, TerritoryCell } from "../types/map";

type Props = {
  cells: TerritoryCell[];
  onSelectCell: (cell: TerritoryCell) => void;
  onViewportBboxChange?: (bbox: Bbox) => void;
};

export function NativeTerritoryMap({ cells }: Props) {
  return (
    <View style={styles.fallback}>
      <Text style={styles.title}>Territory map runs on native</Text>
      <Text style={styles.body}>
        Apple Maps / Google Maps render only on iOS and Android. Open the app on your phone via Expo Go to see polygons.
        {cells.length > 0 ? ` ${cells.length} cells loaded.` : ""}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  fallback: {
    flex: 1,
    backgroundColor: PACE.surface,
    borderColor: PACE.border,
    borderWidth: 1,
    borderRadius: 16,
    alignItems: "center",
    justifyContent: "center",
    padding: 24,
    gap: 8,
    minHeight: 320,
  },
  title: { color: PACE.text, fontFamily: FONTS.displayBlackItalic, fontSize: 18, letterSpacing: -0.3 },
  body: { color: PACE.textDim, fontFamily: FONTS.mono, fontSize: 12, lineHeight: 18, textAlign: "center", letterSpacing: 0.3 },
});
