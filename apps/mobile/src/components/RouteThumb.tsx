import { StyleSheet, Text, View } from "react-native";
import Svg, { Polyline as SvgPolyline } from "react-native-svg";
import { PACE } from "../theme/paceline";

type Props = {
  points: Array<{ lat: number; lng: number }> | undefined;
  width?: number;
  height?: number;
  // Loop runs render orange; open routes teal. If undefined, default to
  // orange so the thumb still reads as a route on screens that don't
  // distinguish (e.g. Profile feed).
  loop?: boolean;
};

// Tiny SVG polyline thumbnail. Normalises the points into a fixed box so
// every row looks consistent regardless of run length. Used by Profile's
// activity feed and SavedRoutes — same component, no duplication.
// Renders a placeholder glyph when fewer than 2 points are available.
export function RouteThumb({ points, width = 80, height = 52, loop }: Props) {
  if (!points || points.length < 2) {
    return (
      <View style={[styles.box, { width, height }]}>
        <Text style={styles.placeholder}>⌖</Text>
      </View>
    );
  }
  const lats = points.map((p) => p.lat);
  const lngs = points.map((p) => p.lng);
  const minLat = Math.min(...lats);
  const maxLat = Math.max(...lats);
  const minLng = Math.min(...lngs);
  const maxLng = Math.max(...lngs);
  const pad = 4;
  const rangeLat = maxLat - minLat || 0.0001;
  const rangeLng = maxLng - minLng || 0.0001;
  const scale = Math.min((width - 2 * pad) / rangeLng, (height - 2 * pad) / rangeLat);
  const offsetX = (width - rangeLng * scale) / 2;
  const offsetY = (height - rangeLat * scale) / 2;
  const polyline = points
    .map((p) => {
      const x = (p.lng - minLng) * scale + offsetX;
      // Flip Y so north is up in the SVG box.
      const y = height - ((p.lat - minLat) * scale + offsetY);
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    })
    .join(" ");
  const stroke = loop === false ? PACE.teal : PACE.orange;
  return (
    <View style={[styles.box, { width, height }]}>
      <Svg width={width} height={height} viewBox={`0 0 ${width} ${height}`}>
        <SvgPolyline
          points={polyline}
          fill="none"
          stroke={stroke}
          strokeWidth={2}
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </Svg>
    </View>
  );
}

// Loop detection helper — exported so callers can render a LOOP chip
// alongside the thumb without duplicating the heuristic. Start and end
// within ~55 m (0.0005°) counts as closed.
export function isLoopPolyline(points: Array<{ lat: number; lng: number }> | undefined): boolean {
  if (!points || points.length < 4) return false;
  const a = points[0];
  const b = points[points.length - 1];
  return Math.abs(a.lat - b.lat) < 0.0005 && Math.abs(a.lng - b.lng) < 0.0005;
}

const styles = StyleSheet.create({
  box: {
    borderRadius: 12,
    backgroundColor: PACE.bg,
    borderColor: PACE.border,
    borderWidth: 1,
    overflow: "hidden",
    alignItems: "center",
    justifyContent: "center",
  },
  placeholder: { color: PACE.textFaint, fontSize: 18 },
});
