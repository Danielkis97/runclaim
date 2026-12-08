import { StyleSheet, Text, View } from "react-native";
import type { TerritoryCell } from "../types/map";
import { FONTS, PACE } from "../theme/paceline";
import { getCellBorderColor, getCellFillColor, getCellOpacity } from "../utils/mapStyles";

declare const require: any;

type Props = {
  cells: TerritoryCell[];
  token?: string;
  onSelectCell: (cell: TerritoryCell) => void;
  onViewportBboxChange?: (bbox: { minLng: number; minLat: number; maxLng: number; maxLat: number }) => void;
};

export function MapboxTerritoryMap({ cells, token, onSelectCell, onViewportBboxChange }: Props) {
  if (!token) return <Fallback message="Mapbox token missing. Territory API is ready." />;
  let Mapbox: any;
  try {
    Mapbox = require("@rnmapbox/maps");
  } catch {
    return <Fallback message="Mapbox native module missing. Install @rnmapbox/maps and use Expo prebuild/EAS to render polygons." />;
  }

  Mapbox.setAccessToken(token);
  const collection = {
    type: "FeatureCollection",
    features: cells.map((cell) => ({
      type: "Feature",
      id: cell.h3_cell_id,
      properties: {
        h3_cell_id: cell.h3_cell_id,
        fill: getCellFillColor(cell),
        stroke: getCellBorderColor(cell),
        opacity: getCellOpacity(cell),
      },
      geometry: { type: "Polygon", coordinates: [[...cell.boundary, cell.boundary[0]]] },
    })),
  };

  return (
    <View style={styles.map}>
      <Mapbox.MapView style={styles.map} onMapIdle={(event: any) => {
        const bounds = event.properties?.bounds;
        const ne = bounds?.ne;
        const sw = bounds?.sw;
        if (ne && sw) onViewportBboxChange?.({ minLng: sw[0], minLat: sw[1], maxLng: ne[0], maxLat: ne[1] });
      }}>
        <Mapbox.Camera zoomLevel={12} centerCoordinate={[13.405, 52.505]} />
        <Mapbox.ShapeSource id="territory-cells" shape={collection} onPress={(event: any) => {
          const id = event.features?.[0]?.properties?.h3_cell_id;
          const cell = cells.find((item) => item.h3_cell_id === id);
          if (cell) onSelectCell(cell);
        }}>
          <Mapbox.FillLayer id="territory-fill" style={{ fillColor: ["get", "fill"], fillOpacity: ["get", "opacity"] }} />
          <Mapbox.LineLayer id="territory-border" style={{ lineColor: ["get", "stroke"], lineWidth: 1.5, lineOpacity: 0.9 }} />
        </Mapbox.ShapeSource>
      </Mapbox.MapView>
    </View>
  );
}

function Fallback({ message }: { message: string }) {
  return (
    <View style={styles.fallback}>
      <Text style={styles.fallbackText}>{message}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  map: { height: 360, overflow: "hidden", width: "100%", borderRadius: 16 },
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
