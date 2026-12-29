// What a phone's box cannot be told in a style: stripes that go on and on, a frame with a drawing of its own, a shape cut
// out of the box, a small drawing laid side by side. Stripes become a tile that the phone lays itself; the rest is drawn
// by ../skin.tsx, under what is in the box.
import { split } from "./select.ts";

type Style = Record<string, unknown>;
export interface Skin {
  /** Inside a frame that has its own drawing: what covers the middle. */
  fill?: Style;
  /** The box is this shape. `d`: a path in pixels; `points`: corners, in pixels or in parts of the box. */
  cut?: { d?: string; points?: [x: Side, y: Side][]; color?: string; images: string[]; w?: number; h?: number };
  /** A drawing (the text of an <svg>), side by side, in one colour. */
  tile?: { svg: string; w: number; h: number; color: string };
  /** Rays from the middle, like a sun's: each `wide` degrees, one every `step`; from `near` to `far` they fade away. */
  rays?: { color: string; from: number; wide: number; step: number; near: number; far: number };
}
export interface Side {
  pct: number;
  px: number;
}
interface Tools {
  /** Colours worked out, lengths in pixels. */
  colors(text: string): string;
  length(text: string): Side | null;
  /** To the phone's own dots, so that tiles meet without a line between them. */
  snap(v: number): number;
}
const words = (s: string) => split(s.trim(), " ").filter(Boolean);
/** The phone wants "0px" where CSS lets one write "0". */
const withUnits = (image: string) => image.replace(/ 0(?=[ ,)])/g, " 0px");
const TO: Record<string, number> = { "to top": 0, "to right": 90, "to bottom": 180, "to left": 270, "to top right": 45, "to right top": 45, "to bottom right": 135, "to right bottom": 135, "to bottom left": 225, "to left bottom": 225, "to top left": 315, "to left top": 315 };

/** `repeating-linear-gradient(115deg, a 0 2px, b 2px 9px)`: one tile of it, and how big that is. */
function stripes(image: string, snap: Tools["snap"]): { image: string; size: string } | null {
  const parts = split(image.slice(image.indexOf("(") + 1, -1), ",").map((p) => p.trim());
  const turn = ((/deg$/.test(parts[0]) ? parseFloat(parts.shift()!) : parts[0].startsWith("to ") ? (TO[parts.shift()!] ?? 180) : 180) + 360) % 360;
  const stops: [color: string, at: number][] = [];
  for (const p of parts) {
    const [color, ...at] = words(p);
    for (const a of at.length ? at : [String(stops.at(-1)?.[1] ?? 0)]) stops.push([color, parseFloat(a)]);
  }
  const step = stops.at(-1)?.[1] ?? 0;
  if (!(step > 0)) return null;
  const say = (times: number) => Array.from({ length: times }, (_, i) => stops.map(([c, at]) => `${c} ${Math.round(((i + at / step) / times) * 1e4) / 100}%`)).flat().join(", ");
  if (turn % 180 === 0) return { image: `linear-gradient(${turn}deg, ${say(1)})`, size: `100% ${snap(step)}px` };
  if (turn % 90 === 0) return { image: `linear-gradient(${turn}deg, ${say(1)})`, size: `${snap(step)}px 100%` };
  // Slanting: a tile whose corners lie on the same stripe holds two of each, whatever the slant.
  const rad = (turn * Math.PI) / 180, w = snap(step / Math.abs(Math.sin(rad))), h = snap(step / Math.abs(Math.cos(rad))), slant = (Math.atan2(h, w) * 180) / Math.PI;
  const exact = turn < 90 ? slant : turn < 180 ? 180 - slant : turn < 270 ? 180 + slant : 360 - slant;
  return { image: `linear-gradient(${Math.round(exact * 1000) / 1000}deg, ${say(2)})`, size: `${w}px ${h}px` };
}
/** The phone has no gradient that goes round. On a thin ring of metal one that goes across looks the same. */
function round(image: string): string {
  const parts = split(image.slice(image.indexOf("(") + 1, -1), ",").map((p) => p.trim());
  if (/^(from|at)\b/.test(parts[0])) parts.shift();
  return `linear-gradient(135deg, ${parts.map((p) => p.replace(/(-?[\d.]+)deg/g, (_, d: string) => `${Math.round(Number(d) / 0.036) / 100}%`)).join(", ")})`;
}

const SIDES = ["Top", "Right", "Bottom", "Left"], CORNERS = [["TopLeft", "Top", "Left"], ["TopRight", "Top", "Right"], ["BottomRight", "Bottom", "Right"], ["BottomLeft", "Bottom", "Left"]];
const num = (v: unknown) => (typeof v === "number" ? v : 0);

/** Puts the backgrounds on the box, and gives back what the box cannot have. */
export function dress(raw: Record<string, string>, box: Style, scrolls: boolean, t: Tools): Skin | undefined {
  const skin: Skin = {};
  if (raw.backgroundImage && raw.backgroundImage !== "none") {
    const list = (v: string | undefined) => (v ? split(v, ",").map((s) => s.trim()) : []);
    const sizes = list(raw.backgroundSize), places = list(raw.backgroundPosition), repeats = list(raw.backgroundRepeat), on = list(raw.backgroundOn);
    const at = (l: string[], i: number, or: string) => (l.length ? l[i % l.length] || or : or);
    const out: { image: string; size: string; place: string; repeat: string }[] = [], middle: string[] = [];
    const framed = on.includes("border") && SIDES.some((s) => num(box[`border${s}Width`] ?? box.borderWidth) > 0);
    split(raw.backgroundImage, ",").forEach((one, i) => {
      let image = one.trim(), size = at(sizes, i, "auto");
      const ray = /^repeating-conic-gradient\((?:from ([\d.]+)deg, *)?(#\w+) 0(?:deg)? ([\d.]+)deg, *#\w{6}00 [\d.]+deg ([\d.]+)deg\)$/.exec(image.startsWith("repeating-conic") ? t.colors(image) : "");
      if (ray) {
        const [near = "100", far = "100"] = [...(raw.mask ?? "").matchAll(/ ([\d.]+)%/g)].map((m) => m[1]);
        skin.rays = { color: ray[2], from: Number(ray[1] ?? 0), wide: Number(ray[3]), step: Number(ray[4]), near: Number(near) / 100, far: Number(far) / 100 };
      }
      if (/^url\(|^repeating-(conic|radial)/.test(image)) return;
      if (image.startsWith("repeating-")) {
        const s = stripes(t.colors(image), t.snap);
        if (!s) return;
        ({ image, size } = s);
      } else image = withUnits(image.startsWith("conic-") ? round(t.colors(image)) : t.colors(image));
      if (framed && at(on, i, "") !== "border" && !scrolls) return void middle.push(image);
      const whole = framed && at(on, i, "") !== "border";
      out.push({ image, size: whole ? "100% 100%" : size, place: at(places, i, "0% 0%"), repeat: whole ? "no-repeat" : at(repeats, i, "repeat") });
    });
    if (out.length) {
      box.backgroundImage = out.map((l) => l.image).join(", ");
      if (out.some((l) => l.size !== "auto")) box.backgroundSize = out.map((l) => l.size).join(", ");
      if (out.some((l) => l.place !== "0% 0%")) box.backgroundPosition = out.map((l) => l.place).join(", ");
      if (out.some((l) => l.repeat !== "repeat")) box.backgroundRepeat = out.map((l) => l.repeat).join(", ");
    }
    if (middle.length) {
      const fill: Style = { position: "absolute", top: 0, right: 0, bottom: 0, left: 0 };
      for (const [corner, a, b] of CORNERS) {
        const r = box[`border${corner}Radius`] ?? box.borderRadius, thick = Math.max(num(box[`border${a}Width`] ?? box.borderWidth), num(box[`border${b}Width`] ?? box.borderWidth));
        if (r !== undefined) fill[`border${corner}Radius`] = typeof r === "number" ? Math.max(0, r - thick) : r;
      }
      // "linear-gradient(white, white)" is how CSS says one colour here.
      const same = middle.length === 1 ? /^linear-gradient\((#\w+), (#\w+)\)$/.exec(middle[0]) : null;
      if (same && same[1] === same[2]) fill.backgroundColor = same[1];
      else fill.backgroundImage = middle.join(", ");
      skin.fill = fill;
    }
  }
  const clip = raw.clipPath ?? "", path = /^path\(\s*["'](.+?)["']\s*\)$/.exec(clip), poly = /^polygon\((.+)\)$/s.exec(clip);
  if (path || poly) {
    const points = poly && split(poly[1], ",").map((p) => words(p).map((w) => t.length(w) ?? { pct: 0, px: 0 }) as [Side, Side]);
    skin.cut = {
      ...(path ? { d: path[1] } : { points: points! }),
      color: box.backgroundColor as string | undefined,
      images: box.backgroundImage ? split(box.backgroundImage as string, ",").map((s) => s.trim()) : [],
      ...(typeof box.width === "number" && typeof box.height === "number" ? { w: box.width, h: box.height } : {}),
    };
    for (const n of ["backgroundColor", "backgroundImage", "backgroundSize", "backgroundPosition", "backgroundRepeat"]) delete box[n];
  }
  const mask = /^url\((["']?)data:image\/svg\+xml,(.+?)\1\)([^)]*)$/s.exec(raw.mask ?? "");
  if (mask && box.backgroundColor) {
    const [w, h = w] = words(mask[3].split("/")[1] ?? "").map(parseFloat);
    if (w > 0) {
      skin.tile = { svg: decodeURIComponent(mask[2]), w, h, color: box.backgroundColor as string };
      delete box.backgroundColor;
    }
  }
  return skin.fill || skin.cut || skin.tile || skin.rays ? skin : undefined;
}
