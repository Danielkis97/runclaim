import { useMemo } from "react";
import { StyleSheet, Text, View } from "react-native";
import Svg, { Circle, Polyline as SvgPolyline, Rect } from "react-native-svg";
import { FONTS, PACE } from "../theme/paceline";
import type { GpsPoint } from "../types/gps";

type Props = {
  points: GpsPoint[];
  height?: number;
};

const VIEW_W = 360;
const PADDING = 16;

export function RoutePreviewMap({ points, height = 280 }: Props) {
  const VIEW_H = height;
  const polyline = useMemo(() => {
    if (points.length === 0) return null;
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
    const latRange = Math.max(maxLat - minLat, 0.0005);
    const lngRange = Math.max(maxLng - minLng, 0.0005);
    const innerW = VIEW_W - PADDING * 2;
    const innerH = VIEW_H - PADDING * 2;
    const scale = Math.min(innerW / lngRange, innerH / latRange);
    const offsetX = PADDING + (innerW - lngRange * scale) / 2;
    const offsetY = PADDING + (innerH - latRange * scale) / 2;
    return points.map((p) => ({
      x: offsetX + (p.lng - minLng) * scale,
      y: offsetY + (maxLat - p.lat) * scale,
    }));
  }, [points, VIEW_H]);

  if (points.length === 0) {
    return (
      <View style={[styles.wrap, styles.empty, { height }]}>
        <Text style={styles.title}>No GPS points recorded</Text>
        <Text style={styles.body}>
          Recording on this device used the fake walker but didn&apos;t capture any samples, try starting another activity.
        </Text>
      </View>
    );
  }

  return (
    <View style={[styles.wrap, { height }]}>
      <Svg width="100%" height="100%" viewBox={`0 0 ${VIEW_W} ${VIEW_H}`} preserveAspectRatio="xMidYMid meet">
        <Rect x={0} y={0} width={VIEW_W} height={VIEW_H} fill={PACE.surface} />
        {polyline && polyline.length > 1 && (
          <SvgPolyline
            points={polyline.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(" ")}
            stroke={PACE.orange}
            strokeWidth={5}
            strokeLinecap="round"
            strokeLinejoin="round"
            fill="none"
          />
        )}
        {polyline && polyline.length > 0 && (
          <Circle cx={polyline[0].x} cy={polyline[0].y} r={6} fill={PACE.teal} stroke="#0B0D12" strokeWidth={2} />
        )}
        {polyline && polyline.length > 1 && (
          <Circle
            cx={polyline[polyline.length - 1].x}
            cy={polyline[polyline.length - 1].y}
            r={6}
            fill={PACE.orange}
            stroke="#0B0D12"
            strokeWidth={2}
          />
        )}
      </Svg>
      <View pointerEvents="none" style={styles.label}>
        <Text style={styles.labelText}>Web preview · {points.length} samples · open the iOS app for the real map</Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    width: "100%",
    backgroundColor: PACE.surface,
    borderColor: PACE.border,
    borderWidth: 1,
    borderRadius: 16,
    overflow: "hidden",
  },
  empty: { alignItems: "center", justifyContent: "center", padding: 24, gap: 8 },
  title: { color: PACE.text, fontFamily: FONTS.displayBlackItalic, fontSize: 16 },
  body: { color: PACE.textDim, fontFamily: FONTS.mono, fontSize: 12, textAlign: "center" },
  label: { position: "absolute", bottom: 8, left: 12, right: 12 },
  labelText: { color: PACE.textFaint, fontFamily: FONTS.mono, fontSize: 10, letterSpacing: 0.5 },
});
