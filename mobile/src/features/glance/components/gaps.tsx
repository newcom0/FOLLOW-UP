// The dark between the tiles, on the phone. The website cuts the tiles out of one dark sheet; here that would be a picture
// as long as the whole page, so the dark is laid round them in plain boxes (../between.ts), and each tile gets its round
// corners from a frame that is only seen in the corners.
import { useLayoutEffect, useRef, useState } from "react";
import { PixelRatio, StyleSheet, unstable_NativeView as NativeView } from "react-native";
import { between, type Edges } from "../between";

const ROUND = 16, OVER = 8;
interface Dark {
  color: string;
  tiles: Edges[];
  gaps: Edges[];
}
const px = PixelRatio.roundToNearestPixel;
const boxOf = (e: Edges) => ({ position: "absolute" as const, left: e.left, top: e.top, width: e.right - e.left, height: e.bottom - e.top });

export function Gaps() {
  const sheet = useRef<HTMLDivElement>(null), known = useRef("");
  const [dark, setDark] = useState<Dark | null>(null);
  useLayoutEffect(() => {
    const board = sheet.current?.parentElement;
    if (!board) return;
    const all = [...board.querySelectorAll<HTMLElement>(".gl-tile")];
    const lay = () => {
      const me = board.getBoundingClientRect();
      if (!me.width || !me.height) return;
      const tiles = all.map((t) => {
        const r = t.getBoundingClientRect();
        return { left: px(r.left - me.left), top: px(r.top - me.top), right: px(r.right - me.left), bottom: px(r.bottom - me.top) };
      });
      const next = { color: getComputedStyle(board).getPropertyValue("--gap"), tiles, gaps: between(tiles, px(me.width), px(me.height)) };
      const key = JSON.stringify(next);
      if (key === known.current) return;
      known.current = key;
      setDark(next);
    };
    lay();
    const seen = new ResizeObserver(lay);
    seen.observe(board);
    all.forEach((t) => seen.observe(t));
    return () => seen.disconnect();
  });
  return (
    <div ref={sheet} aria-hidden="true" className="gl-gaps">
      {dark?.gaps.map((g, i) => <NativeView key={i} style={[boxOf(g), { backgroundColor: dark.color }]} />)}
      {dark?.tiles.map((t, i) => (
        <NativeView key={`t${i}`} style={[boxOf(t), styles.tile]}>
          <NativeView style={[styles.corners, { borderColor: dark.color }]} />
        </NativeView>
      ))}
    </div>
  );
}
const styles = StyleSheet.create({
  tile: { overflow: "hidden" },
  corners: { position: "absolute", inset: -OVER, borderWidth: OVER, borderRadius: ROUND + OVER },
});
