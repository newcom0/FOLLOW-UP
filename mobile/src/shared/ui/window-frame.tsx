// The edge of a window and the sheet behind what is in it, for each theme (the website's app/nodes.css .nd-win at a
// phone's width, and the frames in app/world-*.css): a line at its top in most themes, a frame of worn gold in Babylon, a
// candy cane at Christmas, one line of light in the city.
import { useMemo } from "react";
import { PixelRatio, StyleSheet, View, type ViewStyle } from "react-native";
import Svg, { Path } from "react-native-svg";
import type { Theme } from "@/shared/theme/theme";

/** It goes on under the end of the screen: a window that is pulled up, or springs a little too far, has no hole under it. */
const TAIL = 640;
/** The themes whose windows have the edge on their sides too. */
const AROUND = new Set(["babylon", "christmas", "halloween", "cyberpunk", "noir", "baghdad"]);

/** How wide the edge is: what is in the window starts after it. */
export const edgeOf = ({ look, frame }: Theme) => ({ top: frame.width, side: AROUND.has(look) ? PixelRatio.roundToNearestPixel(frame.width) : 0 });

const METAL = "linear-gradient(135deg, #8a5f1f, #f3d692 18%, #a87a2b 38%, #6f4b16 55%, #ecc97f 76%, #9a6d25)";
const GLOW: Partial<Record<string, string>> = {
  cyberpunk: "0 0 34px -4px rgba(25, 227, 255, 0.45)",
};

/** The red bands of the cane in a box: they all lie on lines where x + y is the same, so that they meet at the corners. */
const BAND = 9 * Math.SQRT2;
function cane(from: number, w: number, h: number) {
  let d = "";
  for (let s = Math.floor((from - BAND) / (2 * BAND)) * 2 * BAND; s < from + w + h; s += 2 * BAND) {
    const a = s - from, b = a + BAND;
    d += `M${a} 0L${b} 0L${b - h} ${h}L${a - h} ${h}Z`;
  }
  return d;
}
function Cane({ width, height, side, radius }: { width: number; height: number; side: number; radius: number }) {
  const top = radius + side;
  const d = useMemo(() => ({ top: cane(0, width, top), start: cane(top, side, height), end: cane(width - side + top, side, height) }), [width, height, side, top]);
  return (
    <>
      <View style={[styles.cane, { top: 0, left: 0, right: 0, height: top, borderTopLeftRadius: radius, borderTopRightRadius: radius }]}>
        <Svg width={width} height={top}>
          <Path d={d.top} fill="#c4253b" />
        </Svg>
      </View>
      {(["start", "end"] as const).map((k) => (
        <View key={k} style={[styles.cane, { top, width: side, height }, k === "start" ? { left: 0 } : { right: 0 }]}>
          <Svg width={side} height={height}>
            <Path d={d[k]} fill="#c4253b" />
          </Svg>
        </View>
      ))}
    </>
  );
}

export function WindowFrame({ theme, width, height }: { theme: Theme; width: number; height: number }) {
  const { look, frame, c } = theme;
  const { top, side } = edgeOf(theme);
  const r = frame.radius;
  const inside: ViewStyle = { position: "absolute", top, left: side, right: side, bottom: -TAIL, backgroundColor: c.card, borderTopLeftRadius: r - side, borderTopRightRadius: r - side };
  if (look === "christmas" || look === "babylon")
    return (
      <View pointerEvents="none" style={StyleSheet.absoluteFill}>
        {look === "christmas" ? <Cane width={width} height={height + 120} side={side} radius={r} /> : <View style={[styles.metal, { borderTopLeftRadius: r, borderTopRightRadius: r }]} />}
        <View style={inside} />
      </View>
    );
  // A course of brick, and the line of glaze inside it.
  const glaze: ViewStyle = { flex: 1, margin: 3, borderWidth: 1.5, borderColor: "#1f97a0", borderTopLeftRadius: r - side - 3, borderTopRightRadius: r - side - 3 };
  return (
    <View
      pointerEvents="none"
      style={{
        position: "absolute", top: 0, left: 0, right: 0, bottom: -TAIL,
        backgroundColor: c.card, borderColor: frame.color, borderTopWidth: top, borderLeftWidth: side, borderRightWidth: side,
        borderTopLeftRadius: r, borderTopRightRadius: r, boxShadow: GLOW[look],
      }}
    >
      {look === "baghdad" && <View style={glaze} />}
      {look === "noir" && <View style={styles.bar} />}
    </View>
  );
}

const styles = StyleSheet.create({
  cane: { position: "absolute", overflow: "hidden", backgroundColor: "#ffffff" },
  /** The gold bar on the edge of a comic's panel. */
  bar: { position: "absolute", top: 0, left: "18%", width: "34%", height: 3, backgroundColor: "#f5b915" },
  metal: { position: "absolute", top: 0, left: 0, right: 0, bottom: -120, backgroundImage: METAL },
});
