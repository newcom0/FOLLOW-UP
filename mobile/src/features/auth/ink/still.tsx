// The ink standing still (the website draws it on a canvas, ./still.ts there): the ring, the node on it, and what it
// leaves behind as circles, each smaller and lighter. For people who asked for less motion, and for a phone that cannot
// draw the moving ink well.
import { StyleSheet } from "react-native";
import Svg, { Circle, Ellipse } from "react-native-svg";
import { onRing, ringRound, type Box } from "./layout";

const LAST = 13;

export function StillInk({ middle, w, h, soft, ink }: { middle: Box; w: number; h: number; soft: string; ink: string }) {
  const ring = ringRound(middle, w, h), small = w < 768;
  // From the last circle to the node itself, along the ring's upper side.
  const from = small ? -1.2 : -0.62, size = small ? 0.65 : 1;
  return (
    <Svg style={StyleSheet.absoluteFill} width={w} height={h}>
      <Ellipse cx={ring.x} cy={ring.y} rx={ring.rx} ry={ring.ry} stroke={soft} strokeWidth={3} fill="none" />
      {Array.from({ length: LAST + 1 }, (_, k) => {
        const i = LAST - k, at = onRing(ring, from - i * (0.05 + i * 0.006));
        return <Circle key={i} cx={at.x} cy={at.y} r={size * (i === 0 ? 20 : 15 * (1 - i / (LAST + 1)) + 1.5)} fill={i > 6 ? soft : ink} />;
      })}
    </Svg>
  );
}
