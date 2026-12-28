import Svg, { Circle, G, Path } from "react-native-svg";
import { useTheme } from "@/shared/theme/theme";
import { DOTS, TIES } from "./mark";

/** The platform's mark: a full circle in the page's ink, and in it three circles that make a tick (mark.ts). */
export function NodesMark({ size = 24, color, on }: { size?: number; className?: string; /** Another colour than the words', and what is cut out of it. */ color?: string; on?: string }) {
  const { c } = useTheme();
  return (
    <Svg viewBox="0 0 24 24" width={size} height={size} accessible={false} importantForAccessibility="no">
      <Circle cx={12} cy={12} r={12} fill={color ?? c.text} />
      <G fill={on ?? c.bg}>
        <Path d={TIES} />
        {DOTS.map((d) => (
          <Circle key={d.x} cx={d.x} cy={d.y} r={d.r} />
        ))}
      </G>
    </Svg>
  );
}
