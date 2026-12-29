// What is drawn under what is in a box, where the phone's own box cannot: the middle of a frame that has its own drawing,
// a shape cut out of the box, a small drawing laid side by side (./css/skin.ts says which box has one).
import { useId, useLayoutEffect, useRef, useState } from "react";
import { StyleSheet, unstable_NativeView as NativeView, type LayoutChangeEvent, type ViewStyle } from "react-native";
import Svg, { Defs, LinearGradient, Path, Pattern, RadialGradient, Rect, Stop } from "react-native-svg";
import { split } from "./css/select";
import type { Side, Skin } from "./css/skin";

/** Under everything else of the box. */
const LOWEST = { zIndex: -9 };
const FILLS = [StyleSheet.absoluteFill, LOWEST];

export function Under({ skin }: { skin: Skin }) {
  return (
    <>
      {skin.fill && <NativeView pointerEvents="none" style={[skin.fill as ViewStyle, LOWEST]} />}
      {skin.cut && <Cut cut={skin.cut} />}
      {skin.tile && <Tiles tile={skin.tile} />}
      {skin.rays && <Rays rays={skin.rays} />}
    </>
  );
}

const nameFrom = (id: string) => id.replace(/[^\w-]/g, "_");
/** Its size, before it is on the screen: a box that is drawn by its size would else be empty at first. */
function useSize(known?: { w?: number; h?: number }) {
  const me = useRef<{ offsetWidth: number; offsetHeight: number } | null>(null);
  const [size, setSize] = useState(known?.w && known.h ? { w: known.w, h: known.h } : null);
  const put = (w: number, h: number) => setSize((was) => (was && Math.abs(was.w - w) < 0.6 && Math.abs(was.h - h) < 0.6 ? was : { w, h }));
  useLayoutEffect(() => {
    if (!size && me.current?.offsetWidth) put(me.current.offsetWidth, me.current.offsetHeight);
  }, [size]);
  return { me: me as never, size, onLayout: (e: LayoutChangeEvent) => put(e.nativeEvent.layout.width, e.nativeEvent.layout.height) };
}

function Cut({ cut }: { cut: NonNullable<Skin["cut"]> }) {
  const { me, size, onLayout } = useSize(cut), id = nameFrom(useId());
  const at = (s: Side, all: number) => Math.round(((s.pct * all) / 100 + s.px) * 100) / 100;
  const d = size && (cut.d ?? `M${cut.points!.map(([x, y]) => `${at(x, size.w)} ${at(y, size.h)}`).join("L")}Z`);
  return (
    <NativeView ref={me} onLayout={onLayout} pointerEvents="none" style={FILLS}>
      {size && d && (
        <Svg width={size.w} height={size.h}>
          <Defs>{cut.images.map((image, i) => <Across key={i} id={`${id}${i}`} image={image} h={size.h} />)}</Defs>
          {cut.color && <Path d={d} fill={cut.color} />}
          {cut.images.map((_, i) => <Path key={i} d={d} fill={`url(#${id}${cut.images.length - 1 - i})`} />)}
        </Svg>
      )}
    </NativeView>
  );
}
/** "linear-gradient(135deg, red 10%, blue)" as the drawing's own. */
function Across({ id, image, h }: { id: string; image: string; h: number }) {
  const parts = split(image.slice(image.indexOf("(") + 1, -1), ",").map((p) => p.trim());
  const turn = /deg$/.test(parts[0]) ? parseFloat(parts.shift()!) : 180, x = Math.sin((turn * Math.PI) / 180) / 2, y = -Math.cos((turn * Math.PI) / 180) / 2;
  const stops: { color: string; at: number | null }[] = [];
  for (const p of parts) {
    const [color, ...at] = split(p, " ").filter(Boolean);
    for (const a of at.length ? at : [null]) stops.push({ color, at: a === null ? null : a.endsWith("%") ? parseFloat(a) / 100 : parseFloat(a) / h });
  }
  if (stops.length) {
    stops[0].at ??= 0;
    stops.at(-1)!.at ??= 1;
  }
  stops.forEach((s, i) => {
    if (s.at !== null) return;
    const next = stops.findIndex((n, j) => j > i && n.at !== null), before = stops[i - 1].at!;
    s.at = before + (stops[next].at! - before) / (next - i + 1);
  });
  return (
    <LinearGradient id={id} x1={0.5 - x} y1={0.5 - y} x2={0.5 + x} y2={0.5 + y}>
      {stops.map((s, i) => <Stop key={i} offset={s.at!} stopColor={s.color.slice(0, 7)} stopOpacity={s.color.length === 9 ? parseInt(s.color.slice(7), 16) / 255 : 1} />)}
    </LinearGradient>
  );
}

function Rays({ rays: { color, from, wide, step, near, far } }: { rays: NonNullable<Skin["rays"]> }) {
  const id = nameFrom(useId()), solid = color.slice(0, 7), seen = color.length === 9 ? parseInt(color.slice(7), 16) / 255 : 1;
  const tip = (deg: number) => `${(50 * Math.sin((deg * Math.PI) / 180)).toFixed(2)} ${(-50 * Math.cos((deg * Math.PI) / 180)).toFixed(2)}`;
  const d = Array.from({ length: Math.round(360 / step) }, (_, i) => `M0 0L${tip(from + i * step)}L${tip(from + i * step + wide)}Z`).join("");
  return (
    <Svg style={FILLS} pointerEvents="none" viewBox="-50 -50 100 100">
      <Defs>
        <RadialGradient id={id} gradientUnits="userSpaceOnUse" cx={0} cy={0} r={50}>
          <Stop offset={near} stopColor={solid} stopOpacity={seen} />
          <Stop offset={far} stopColor={solid} stopOpacity={far > near ? 0 : seen} />
        </RadialGradient>
      </Defs>
      <Path d={d} fill={`url(#${id})`} />
    </Svg>
  );
}

/** The lines of a small <svg>, as one path. */
const paths = new Map<string, { d: string; stroke: number }>();
function linesOf(svg: string) {
  let out = paths.get(svg);
  if (!out) {
    const say = (tag: string, name: string) => new RegExp(`\\s${name}=['"]([^'"]*)`).exec(tag)?.[1];
    let d = "";
    for (const [tag, what] of svg.matchAll(/<(path|circle)\b[^>]*>/g)) {
      if (what === "path") d += say(tag, "d") ?? "";
      else {
        const [x, y, r] = ["cx", "cy", "r"].map((n) => Number(say(tag, n) ?? 0));
        d += `M${x - r} ${y}a${r} ${r} 0 1 0 ${2 * r} 0a${r} ${r} 0 1 0 ${-2 * r} 0`;
      }
    }
    paths.set(svg, (out = { d, stroke: Number(say(svg, "stroke-width") ?? 0) }));
  }
  return out;
}
function Tiles({ tile }: { tile: NonNullable<Skin["tile"]> }) {
  const { d, stroke } = linesOf(tile.svg), id = nameFrom(useId());
  return (
    <Svg style={FILLS} pointerEvents="none">
      <Defs>
        <Pattern id={id} patternUnits="userSpaceOnUse" width={tile.w} height={tile.h}>
          <Path d={d} fill={stroke ? "none" : tile.color} stroke={stroke ? tile.color : undefined} strokeWidth={stroke} />
        </Pattern>
      </Defs>
      <Rect width="100%" height="100%" fill={`url(#${id})`} />
    </Svg>
  );
}
