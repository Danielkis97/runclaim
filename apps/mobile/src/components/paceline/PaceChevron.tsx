import Svg, { Path } from "react-native-svg";
import { PACE } from "../../theme/paceline";

type Props = {
  color?: string;
  width?: number;
  height?: number;
};

// Decorative chevron stripe used as a section divider. Spec: paceline.jsx:90.
// Three forward slashes at a steep angle, evoking pace lines.
export function PaceChevron({ color = PACE.orange, width = 60, height = 10 }: Props) {
  return (
    <Svg width={width} height={height} viewBox="0 0 60 10">
      <Path d="M2 8 L8 2" stroke={color} strokeWidth={2} strokeLinecap="round" />
      <Path d="M16 8 L22 2" stroke={color} strokeWidth={2} strokeLinecap="round" />
      <Path d="M30 8 L36 2" stroke={color} strokeWidth={2} strokeLinecap="round" />
    </Svg>
  );
}
