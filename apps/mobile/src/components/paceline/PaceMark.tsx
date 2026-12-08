import Svg, { Rect, G } from "react-native-svg";
import { PACE } from "../../theme/paceline";

type Props = {
  size?: number;
  fg?: string;
  bg?: string;
};

export function PaceMark({ size = 56, fg = PACE.orange, bg = PACE.bg }: Props) {
  return (
    <Svg width={size} height={size} viewBox="0 0 56 56">
      <Rect width={56} height={56} rx={10} fill={fg} />
      <G transform="skewX(-18)">
        {[0, 1, 2, 3].map((i) => (
          <Rect
            key={i}
            x={10 + i * 5.5}
            y={18 - i * 1.5}
            width={6}
            height={20 + i * 3}
            rx={1.5}
            fill={bg}
          />
        ))}
        <Rect x={42} y={20} width={3} height={22} rx={1.5} fill={bg} />
      </G>
    </Svg>
  );
}
