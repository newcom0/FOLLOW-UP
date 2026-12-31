// The round body of a circle on the map: plain in the colours, and in each world what that world makes of it (a bauble, a
// seal of glazed stone, a lantern, enamel, a planet: app/world-*.css), with the ring that says how far it is.
import { memo, useId } from "react";
import { StyleSheet, View } from "react-native";
import Svg, { Circle, Defs, Ellipse, Path, Pattern, RadialGradient, Stop } from "react-native-svg";
import type { Look } from "@/shared/lib/look";
import { fade, mix } from "@/shared/theme/theme";

/** Every circle is drawn in this size and only made larger or smaller: nothing is laid out while it grows. */
export const R = 48;

interface Body {
  look: Look;
  bg: string;
  ink: string;
  /** How large one point is in the drawn size, once the circle is at rest. */
  k: number;
  /** add: dashed. todo: an empty box to tick. plain: nothing of the world on it (finished ones). none: the world draws it itself, or it is the flag. */
  kind: "full" | "plain" | "add" | "todo" | "none" | "flag";
  ring?: number;
  thin: boolean;
  mirror: boolean;
}

/** The moon of Noir, and its seas: where each is and how large, in parts of the circle (app/world-noir.css). */
export const MOON = "#fbf5e6";
const SEAS = [[0.76, 0.22, 0.075], [0.88, 0.5, 0.043], [0.22, 0.78, 0.06], [0.16, 0.36, 0.033]] as const;

/** From the top, the way one reads. */
function arcOf(part: number, r: number, mirror: boolean): string {
  const a = part * Math.PI * 2, way = mirror ? -1 : 1;
  return `M${R} ${R - r}A${r} ${r} 0 ${part > 0.5 ? 1 : 0} ${mirror ? 0 : 1} ${R + way * r * Math.sin(a)} ${R - r * Math.cos(a)}`;
}

export const Disc = memo(function Disc({ look, bg, ink, k, kind, ring, thin, mirror }: Body) {
  const world = kind === "full" && (look === "christmas" || look === "babylon" || look === "halloween" || look === "iraq" || look === "baghdad" || look === "noir");
  const drawn = world || kind === "flag" || kind === "add" || kind === "todo" || ring !== undefined;
  const flat = kind !== "none" && kind !== "flag" && !world;
  const wide = (thin ? 0.026 : 0.05) * R * 2, at = 0.92 * R, part = ring === undefined ? 0 : Math.min(1, Math.round(ring * 100) / 100);
  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill}>
      {flat && <View style={[s.flat, { backgroundColor: bg }]} />}
      {drawn && (
        <Svg width={R * 2} height={R * 2} viewBox={`0 0 ${R * 2} ${R * 2}`}>
          {world && <World look={look} bg={bg} k={k} open={thin} />}
          {kind === "flag" && <Circle cx={R} cy={R} r={R - k} stroke="#e3b457" strokeWidth={2 * k} fill="none" />}
          {kind === "add" && <Circle cx={R} cy={R} r={R - k} stroke={ink} strokeWidth={2 * k} strokeDasharray={[5.4 * k, 4 * k]} fill="none" />}
          {kind === "todo" && <Circle cx={R} cy={R} r={R - 1.25 * k} stroke={ink} strokeWidth={2.5 * k} fill="none" />}
          {ring !== undefined && <Circle cx={R} cy={R} r={at} stroke={fade(ink, 0.22)} strokeWidth={wide} fill="none" />}
          {part >= 1 ? <Circle cx={R} cy={R} r={at} stroke={ink} strokeWidth={wide} fill="none" /> : part > 0 && <Path d={arcOf(part, at, mirror)} stroke={ink} strokeWidth={wide} strokeLinecap="round" fill="none" />}
        </Svg>
      )}
    </View>
  );
});

/** The glass, stone or light of a world. The numbers are the parts of the website's gradients. */
function World({ look, bg, k, open }: { look: Look; bg: string; k: number; open: boolean }) {
  const id = useId();
  const light = (name: string, x: number, y: number, far: number, stops: [number, string, number?][]) => (
    <RadialGradient id={`${id}${name}`} gradientUnits="userSpaceOnUse" cx={x * R * 2} cy={y * R * 2} r={far * R * 2} fx={x * R * 2} fy={y * R * 2}>
      {stops.map(([at, color, strong = 1]) => (
        <Stop key={at} offset={at} stopColor={color} stopOpacity={strong} />
      ))}
    </RadialGradient>
  );
  /** A bright spot on it: an ellipse that ends softly. */
  const shine = (x: number, y: number, rx: number, ry: number) => <Ellipse cx={x * R * 2} cy={y * R * 2} rx={rx * R * 2} ry={ry * R * 2} fill={`url(#${id}shine)`} />;
  const spot = (strong: number) => (
    <RadialGradient id={`${id}shine`} cx="50%" cy="50%" r="50%">
      <Stop offset={0} stopColor="#ffffff" stopOpacity={strong} />
      <Stop offset={1} stopColor="#ffffff" stopOpacity={0} />
    </RadialGradient>
  );
  const fill = `url(#${id}body)`;
  if (look === "christmas")
    return (
      <>
        <Defs>
          {light("body", 0.42, 0.34, 0.879, [[0, mix(bg, "#ffffff", 0.82)], [0.46, bg], [1, mix(bg, "#06141a", 0.62)]])}
          {spot(0.75)}
        </Defs>
        <Circle cx={R} cy={R} r={R} fill={fill} />
        {shine(0.33, 0.25, 0.187, 0.122)}
      </>
    );
  if (look === "halloween")
    return (
      <>
        <Defs>{light("body", 0.5, 0.58, 0.766, [[0, mix(bg, "#fff3c9", 0.84)], [0.48, bg], [1, mix(bg, "#12060a", 0.58)]])}</Defs>
        <Circle cx={R} cy={R} r={R} fill={fill} />
      </>
    );
  if (look === "iraq")
    return (
      <>
        <Defs>{spot(0.2)}</Defs>
        <Circle cx={R} cy={R} r={R} fill={bg} />
        {shine(0.4, 0.3, 0.38, 0.28)}
        <Circle cx={R} cy={R} r={R - 3 * k} stroke="#000000" strokeOpacity={0.18} strokeWidth={2 * k} fill="none" />
        <Circle cx={R} cy={R} r={R - k} stroke="#e3b457" strokeWidth={2 * k} fill="none" />
      </>
    );
  // Glaze over the star of eight, with the light of the sky on it; the open one is plain, for the words on it.
  if (look === "baghdad") {
    const tile = 30 * k;
    return (
      <>
        <Defs>
          {spot(open ? 0.26 : 0.34)}
          {open
            ? light("body", 0.5, 0.42, 0.766, [[0, "#14808a"], [1, "#0b4c5a"]])
            : light("body", 0.5, 0.5, 0.5, [[0, "#000000", 0], [0.62, "#000000", 0], [1, "#000000", 0.2]])}
          <Pattern id={`${id}star`} patternUnits="userSpaceOnUse" x={R - tile / 2} y={R - tile / 2} width={tile} height={tile} viewBox="0 0 36 36">
            <Path d="M18 0L36 18L18 36L0 18ZM5.3 5.3H30.7V30.7H5.3Z" stroke="#ffffff" strokeOpacity={0.2} strokeWidth={1.3} fill="none" />
          </Pattern>
        </Defs>
        {!open && <Circle cx={R} cy={R} r={R} fill={bg} />}
        {!open && <Circle cx={R} cy={R} r={R} fill={`url(#${id}star)`} />}
        <Circle cx={R} cy={R} r={R} fill={fill} />
        {shine(0.42, open ? 0.13 : 0.15, 0.43, open ? 0.26 : 0.29)}
      </>
    );
  }
  // A button of gold with the pen's strokes at its foot; the open one is the moon, with its seas.
  if (look === "noir") {
    if (open)
      return (
        <>
          <Circle cx={R} cy={R} r={R} fill={MOON} />
          {SEAS.map(([x, y, r]) => (
            <Circle key={x} cx={x * R * 2} cy={y * R * 2} r={r * R * 2} fill="#ded5bf" />
          ))}
        </>
      );
    const space = 6.3 * k;
    return (
      <>
        <Defs>
          {light("body", 0.42, 0.32, 0.9, [[0, bg], [0.48, bg], [0.76, bg, 0]])}
          <Pattern id={`${id}pen`} patternUnits="userSpaceOnUse" width={space} height={space} viewBox="0 0 10 10">
            <Path d="M-2 2L2 -2M0 10L10 0M8 12L12 8" stroke="#000000" strokeOpacity={0.34} strokeWidth={2} fill="none" />
          </Pattern>
        </Defs>
        <Circle cx={R} cy={R} r={R} fill={bg} />
        <Circle cx={R} cy={R} r={R} fill={`url(#${id}pen)`} />
        <Circle cx={R} cy={R} r={R} fill={fill} />
      </>
    );
  }
  if (look === "babylon") {
    // The gold round it is beaten: light and dark by turns, in short pieces.
    const edge = Math.min(5 * k, Math.max(1.5 * k, R * 0.085)), r = R - edge / 2, n = METAL.length;
    return (
      <>
        <Defs>
          {light("body", 0.5, 0.38, 0.796, [[0, mix(bg, "#ffffff", 0.9)], [0.52, bg], [1, mix(bg, "#02060f", 0.6)]])}
          {spot(0.26)}
        </Defs>
        <Circle cx={R} cy={R} r={R - edge / 2} fill={fill} />
        {shine(0.38, 0.24, 0.36, 0.2)}
        {METAL.map((color, i) => {
          const from = ((i / n) * 360 + 125) * (Math.PI / 180), to = (((i + 1.12) / n) * 360 + 125) * (Math.PI / 180);
          return <Path key={i} d={`M${R + r * Math.cos(from)} ${R + r * Math.sin(from)}A${r} ${r} 0 0 1 ${R + r * Math.cos(to)} ${R + r * Math.sin(to)}`} stroke={color} strokeWidth={edge} fill="none" />;
        })}
      </>
    );
  }
  return null;
}

/** Once round the gold edge: the website's gradient that turns, in 36 steps. */
const METAL = (() => {
  const stops: [number, string][] = [[0, "#8a5f1f"], [0.12, "#f3d692"], [0.26, "#b98932"], [0.42, "#7d551a"], [0.58, "#ecc97f"], [0.74, "#a87a2b"], [0.86, "#f0d08a"], [1, "#8a5f1f"]];
  return Array.from({ length: 36 }, (_, i) => {
    const at = (i + 0.5) / 36, to = stops.findIndex(([p]) => p >= at), [a, from] = stops[to - 1], [b, next] = stops[to];
    return mix(next, from, (at - a) / (b - a));
  });
})();

const s = StyleSheet.create({ flat: { position: "absolute", left: 0, top: 0, width: R * 2, height: R * 2, borderRadius: R } });
