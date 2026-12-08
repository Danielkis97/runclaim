import { forwardRef } from "react";
import { StyleSheet, Text, View } from "react-native";
import Svg, { Circle, Polyline, Rect } from "react-native-svg";
import type { GpsPoint } from "../types/gps";
import { FONTS, PACE } from "../theme/paceline";
import { formatDistance } from "../utils/distance";
import { formatDuration } from "../utils/time";
import { formatPace } from "../utils/pace";

type Props = {
  username: string;
  type: string;
  distanceM: number;
  durationSeconds: number;
  avgPaceSecKm: number;
  caption?: string | null;
  points: GpsPoint[];
};

const PREVIEW_WIDTH = 316;     // = card width (360) - 2 * 22 padding
const PREVIEW_HEIGHT = 220;
const PREVIEW_PADDING = 14;

// Static visual rendered off-screen and captured by react-native-view-shot.
// Sized for a 1080 × 1350 portrait Instagram story crop; kept simple so the
// raster shot has no layout drift across devices.
export const ShareCard = forwardRef<View, Props>(function ShareCard(
  { username, type, distanceM, durationSeconds, avgPaceSecKm, caption, points },
  ref,
) {
  return (
    <View ref={ref} style={styles.card} collapsable={false}>
      <View style={styles.header}>
        <Text style={styles.brand}>RUNCLAIM</Text>
        <Text style={styles.kicker}>{type.toUpperCase()}</Text>
      </View>

      <RoutePolylinePreview points={points} />

      <Text style={styles.distance}>{formatDistance(distanceM)}</Text>

      <View style={styles.statsRow}>
        <View style={styles.statBlock}>
          <Text style={styles.statValue}>{formatDuration(durationSeconds)}</Text>
          <Text style={styles.statLabel}>TIME</Text>
        </View>
        <View style={styles.statBlock}>
          <Text style={styles.statValue}>{formatPace(avgPaceSecKm)}</Text>
          <Text style={styles.statLabel}>AVG PACE</Text>
        </View>
      </View>

      {caption ? <Text style={styles.caption}>“{caption}”</Text> : null}

      <View style={styles.footer}>
        <Text style={styles.username}>@{username}</Text>
        <Text style={styles.tag}>runclaim.app</Text>
      </View>
    </View>
  );
});

// Renders the route as an SVG polyline so the share card stays self-contained
// (MapView snapshots are unreliable inside view-shot). Lat/lng is projected
// onto the preview's pixel space with the longest axis filling the box and
// the shorter axis centered, so a square loop and a long linear walk both
// look right.
function RoutePolylinePreview({ points }: { points: GpsPoint[] }) {
  if (points.length < 2) {
    return (
      <View style={[styles.photo, styles.photoEmpty]}>
        <Text style={styles.photoEmptyText}>No route data</Text>
      </View>
    );
  }

  const lats = points.map((p) => p.lat);
  const lngs = points.map((p) => p.lng);
  const minLat = Math.min(...lats);
  const maxLat = Math.max(...lats);
  const minLng = Math.min(...lngs);
  const maxLng = Math.max(...lngs);
  const latSpan = Math.max(maxLat - minLat, 1e-6);
  const lngSpan = Math.max(maxLng - minLng, 1e-6);

  // Aspect-correct scale: pick the limiting axis so the route fills the box.
  const innerW = PREVIEW_WIDTH - 2 * PREVIEW_PADDING;
  const innerH = PREVIEW_HEIGHT - 2 * PREVIEW_PADDING;
  const scale = Math.min(innerW / lngSpan, innerH / latSpan);
  const projectedW = lngSpan * scale;
  const projectedH = latSpan * scale;
  const offsetX = PREVIEW_PADDING + (innerW - projectedW) / 2;
  const offsetY = PREVIEW_PADDING + (innerH - projectedH) / 2;

  const project = (lat: number, lng: number): [number, number] => {
    const x = offsetX + (lng - minLng) * scale;
    // Invert Y so north is up.
    const y = offsetY + (maxLat - lat) * scale;
    return [x, y];
  };

  const polylinePoints = points.map((p) => project(p.lat, p.lng).join(",")).join(" ");
  const [startX, startY] = project(points[0].lat, points[0].lng);
  const [endX, endY] = project(points[points.length - 1].lat, points[points.length - 1].lng);

  return (
    <View style={styles.routeBox}>
      <Svg width={PREVIEW_WIDTH} height={PREVIEW_HEIGHT}>
        <Rect width="100%" height="100%" rx={12} fill={PACE.surface2} />
        <Polyline
          points={polylinePoints}
          fill="none"
          stroke={PACE.orange}
          strokeWidth={4}
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <Circle cx={startX} cy={startY} r={6} fill={PACE.teal} stroke={PACE.bg} strokeWidth={2} />
        <Circle cx={endX} cy={endY} r={6} fill={PACE.danger} stroke={PACE.bg} strokeWidth={2} />
      </Svg>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    width: 360,
    backgroundColor: PACE.bg,
    padding: 22,
    gap: 14,
    borderRadius: 18,
  },
  header: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  brand: {
    color: PACE.orange,
    fontFamily: FONTS.displayBlackItalic,
    fontSize: 18,
    letterSpacing: 1.2,
  },
  kicker: { color: PACE.textDim, fontFamily: FONTS.monoBold, fontSize: 11, letterSpacing: 1 },
  photo: {
    width: "100%",
    height: PREVIEW_HEIGHT,
    borderRadius: 16,
    backgroundColor: PACE.surface2,
  },
  photoEmpty: { alignItems: "center", justifyContent: "center" },
  photoEmptyText: { color: PACE.textFaint, fontFamily: FONTS.mono, fontSize: 12 },
  routeBox: {
    width: PREVIEW_WIDTH,
    height: PREVIEW_HEIGHT,
    borderRadius: 16,
    overflow: "hidden",
  },
  distance: {
    color: PACE.text,
    fontFamily: FONTS.displayBlackItalic,
    fontSize: 56,
    lineHeight: 60,
    letterSpacing: -2,
  },
  statsRow: { flexDirection: "row", gap: 16 },
  statBlock: { flex: 1, backgroundColor: PACE.surface, borderRadius: 14, padding: 10 },
  statValue: { color: PACE.text, fontFamily: FONTS.displayBlackItalic, fontSize: 26, letterSpacing: -0.8 },
  statLabel: { color: PACE.textFaint, fontFamily: FONTS.monoBold, fontSize: 10, letterSpacing: 1, marginTop: 2 },
  caption: { color: PACE.textDim, fontFamily: FONTS.display, fontSize: 14, fontStyle: "italic" },
  footer: { flexDirection: "row", justifyContent: "space-between", marginTop: 4 },
  username: { color: PACE.text, fontFamily: FONTS.displayBold, fontSize: 14 },
  tag: { color: PACE.orange, fontFamily: FONTS.monoBold, fontSize: 12 },
});
