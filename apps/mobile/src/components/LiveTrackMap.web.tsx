import { useMemo, useState } from "react";
import { LayoutChangeEvent, StyleSheet, Text, View } from "react-native";
import Svg, { Circle, Polyline as SvgPolyline, Rect } from "react-native-svg";
import { FONTS, PACE } from "../theme/paceline";
import type { GpsPoint } from "../types/gps";

type Props = {
  points: GpsPoint[];
};

const PADDING = 40;

export function LiveTrackMap({ points }: Props) {
  // useWindowDimensions returns the full browser window, but the PhoneFrame
  // wrapper on Web clips us to ~480 px. Measuring our own rendered container
  // via onLayout is the only way to draw the SVG inside the visible region —
  // otherwise the polyline lands off-screen to the right of the phone frame.
  const [{ width: VIEW_W, height: VIEW_H }, setSize] = useState({ width: 360, height: 480 });
  function handleLayout(event: LayoutChangeEvent) {
    const { width, height } = event.nativeEvent.layout;
    if (width !== VIEW_W || height !== VIEW_H) setSize({ width, height });
  }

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
  }, [points, VIEW_W, VIEW_H]);

  return (
    <View style={styles.wrap} onLayout={handleLayout}>
      <Svg width={VIEW_W} height={VIEW_H} viewBox={`0 0 ${VIEW_W} ${VIEW_H}`}>
        <Rect x={0} y={0} width={VIEW_W} height={VIEW_H} fill={PACE.surface} />
        <HexBackground width={VIEW_W} height={VIEW_H} />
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
          <Circle cx={polyline[0].x} cy={polyline[0].y} r={7} fill={PACE.teal} stroke="#0B0D12" strokeWidth={2} />
        )}
        {polyline && polyline.length > 1 && (
          <Circle
            cx={polyline[polyline.length - 1].x}
            cy={polyline[polyline.length - 1].y}
            r={7}
            fill={PACE.orange}
            stroke="#0B0D12"
            strokeWidth={2}
          />
        )}
      </Svg>
      <View pointerEvents="none" style={styles.label}>
        <Text style={styles.labelText}>
          {points.length === 0
            ? "Waiting for fake GPS..."
            : `Web preview · ${points.length} sample${points.length === 1 ? "" : "s"}`}
        </Text>
      </View>
    </View>
  );
}

// Static decorative hex grid behind the polyline so the empty canvas
// doesn't look like a void on a desktop screen. Calculations are run
// once per resize via the useMemo above and rendered as raw SVG so we
// keep the file independent of HexGridOverlay (which targets MapView).
function HexBackground({ width, height }: { width: number; height: number }) {
  const edge = 50;
  const sqrt3 = Math.sqrt(3);
  const cells = useMemo(() => {
    const out: string[] = [];
    const colStep = 1.5 * edge;
    const rowStep = sqrt3 * edge;
    for (let col = 0, x = -edge; x < width + edge; x += colStep, col++) {
      const offset = col % 2 === 1 ? rowStep / 2 : 0;
      for (let y = -edge + offset; y < height + edge; y += rowStep) {
        const vertices: string[] = [];
        for (let i = 0; i < 6; i++) {
          const angle = (Math.PI / 3) * i;
          const vx = x + Math.cos(angle) * edge;
          const vy = y + Math.sin(angle) * edge;
          vertices.push(`${vx.toFixed(1)},${vy.toFixed(1)}`);
        }
        out.push(vertices.join(" "));
      }
    }
    return out;
  }, [width, height]);
  return (
    <>
      {cells.map((points, i) => (
        <SvgPolyline
          key={i}
          points={`${points} ${points.split(" ")[0]}`}
          stroke={PACE.border}
          strokeWidth={0.5}
          fill="rgba(245,242,238,0.025)"
        />
      ))}
    </>
  );
}

const styles = StyleSheet.create({
  wrap: {
    flex: 1,
    backgroundColor: PACE.surface,
    overflow: "hidden",
  },
  label: {
    position: "absolute",
    bottom: 8,
    left: 12,
    right: 12,
  },
  labelText: {
    color: PACE.textFaint,
    fontFamily: FONTS.mono,
    fontSize: 10,
    letterSpacing: 0.5,
  },
});
