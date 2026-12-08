import Svg, { Defs, LinearGradient, Path, Stop } from "react-native-svg";
import { PACE } from "../../theme/paceline";

type Props = {
  values: number[];
  width?: number;
  height?: number;
  color?: string;
  // When true, fill the area between the line and the baseline with a
  // top-to-bottom gradient at low opacity. Matches shared.jsx:184.
  fill?: boolean;
};

// Tiny area / line chart for inline use in cards. Computes the y-axis
// from min/max so the chart fills the box; if all values are equal we
// draw a flat midline.
export function Sparkline({
  values,
  width = 120,
  height = 32,
  color = PACE.orange,
  fill = true,
}: Props) {
  if (values.length === 0) return null;
  const max = Math.max(...values);
  const min = Math.min(...values);
  const range = max - min || 1;
  const dx = values.length > 1 ? width / (values.length - 1) : 0;
  const linePoints = values.map((v, i) => {
    const x = i * dx;
    const y = height - ((v - min) / range) * height;
    return `${x.toFixed(2)},${y.toFixed(2)}`;
  });
  const linePath = `M ${linePoints.join(" L ")}`;
  const areaPath = `${linePath} L ${width},${height} L 0,${height} Z`;

  const gradientId = `sparkline-fill-${color.replace(/[^a-zA-Z0-9]/g, "")}`;

  return (
    <Svg width={width} height={height} viewBox={`0 0 ${width} ${height}`}>
      {fill && (
        <Defs>
          <LinearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
            <Stop offset="0" stopColor={color} stopOpacity={0.28} />
            <Stop offset="1" stopColor={color} stopOpacity={0} />
          </LinearGradient>
        </Defs>
      )}
      {fill && <Path d={areaPath} fill={`url(#${gradientId})`} />}
      <Path d={linePath} stroke={color} strokeWidth={1.6} fill="none" strokeLinecap="round" strokeLinejoin="round" />
    </Svg>
  );
}
