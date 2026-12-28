// `animation` and `transition` of the website's styles, for Reanimated (which speaks CSS: the phone moves things by
// itself, without the app's code). Only what moves, fades or grows: a colour that changes slowly is not worth a part of
// its own on the phone.
import type { Style } from "./css/compute";
import { frameOf, theSheet } from "./css/compute";
import { split } from "./css/select";
import { measure, type Place } from "./css/value";
import type { Kind } from "./kinds";

const MOVES = /^(all|transform|translate|scale|rotate|opacity|width|height|inline-size|block-size|max-height|max-block-size|left|right|top|bottom|inset|inset-inline-start|inset-inline-end|flex-grow|margin)/;
const NAMES: Record<string, string[]> = { translate: ["transform"], scale: ["transform"], rotate: ["transform"], "inline-size": ["width"], "block-size": ["height"], "max-block-size": ["maxHeight"], "max-height": ["maxHeight"], inset: ["left", "right", "top", "bottom"], "inset-inline-start": ["left", "right"], "inset-inline-end": ["left", "right"], "flex-grow": ["flexGrow"], margin: ["marginLeft", "marginRight", "marginTop", "marginBottom"], all: ["transform", "opacity", "width", "height"] };

type Moving = Kind & { motion?: Style | null };

/** What Reanimated has to know, or null when the element stands still. */
export function motionOf(k: Kind): Style | null {
  const m = k as Moving;
  if (m.motion !== undefined) return m.motion;
  let out: Style | null = null;
  if (!k.env.calm) {
    if (k.anim) out = animation(k);
    if (!out && k.transition) out = transition(k);
  }
  return (m.motion = out);
}

/** "0.3s", "-60ms" or a sum of them, in milliseconds; null for a word that is no time. */
const time = (t: string): number | null => {
  if (/^-?[\d.]+m?s$/.test(t)) return t.endsWith("ms") ? parseFloat(t) : parseFloat(t) * 1000;
  if (!/^(calc|min|max|clamp)\(.*\dm?s\b/.test(t)) return null;
  // The sums are worked out where lengths are, with a millisecond as a pixel.
  return measure(t.replace(/(-?\d*\.?\d+)(m?s)\b/g, (_, n, u) => `${u === "s" ? Number(n) * 1000 : Number(n)}px`), NOWHERE)?.px ?? null;
};
const NOWHERE: Place = { em: 16, vw: 0, vh: 0, box: 0, safe: { top: 0, bottom: 0, left: 0, right: 0 } };
const EASE = /^(ease|ease-in|ease-out|ease-in-out|linear|step-start|step-end)$/;
function ease(t: string): string | undefined {
  if (EASE.test(t)) return t;
  if (/^(cubic-bezier|steps|linear)\(/.test(t)) return t;
  return undefined;
}

function transition(k: Kind): Style | null {
  const props = new Set<string>();
  let duration = 0, delay = 0, how = "ease";
  for (const part of split(k.transition!, ",")) {
    const w = split(part.trim(), " ").filter(Boolean), name = w.find((x) => time(x) === null && !ease(x) && x !== "allow-discrete") ?? "all";
    if (!MOVES.test(name)) continue;
    const times = w.map(time).filter((t) => t !== null);
    if (!times[0]) continue;
    for (const p of NAMES[name] ?? [name]) props.add(p);
    if (times[0] > duration) duration = times[0];
    delay = Math.max(delay, times[1] ?? 0);
    how = w.map(ease).find(Boolean) ?? how;
  }
  if (!props.size) return null;
  return { transitionProperty: [...props], transitionDuration: `${duration}ms`, transitionDelay: `${delay}ms`, transitionTimingFunction: easing(how) };
}

function animation(k: Kind): Style | null {
  const frames = theSheet().frames, all: Style[] = [];
  for (const part of split(k.anim!, ",")) {
    const w = split(part.trim(), " ").filter(Boolean), name = w.find((x) => x in frames);
    if (!name) continue;
    const times = w.map(time).filter((t) => t !== null), rest = w.filter((x) => x !== name && time(x) === null);
    const steps: Record<string, Style> = {};
    let any = false;
    for (const [at, lines] of frames[name]) {
      const s = frameOf(k, lines);
      if (Object.keys(s).length) any = true;
      steps[`${Math.round(at * 1000) / 10}%`] = s;
    }
    if (!any) continue;
    // A step that says nothing of a thing means "as it is": Reanimated wants it said.
    all.push({
      animationName: steps,
      animationDuration: `${times[0] ?? 0}ms`,
      animationDelay: `${(k.raw.animationDelay && !all.length ? time(split(k.raw.animationDelay, ",")[0].trim()) : times[1]) ?? 0}ms`,
      animationTimingFunction: easing(rest.map(ease).find(Boolean) ?? "ease"),
      animationIterationCount: rest.includes("infinite") ? "infinite" : Number(rest.find((x) => /^[\d.]+$/.test(x)) ?? 1),
      animationDirection: rest.find((x) => /^(alternate|reverse|alternate-reverse|normal)$/.test(x)) ?? "normal",
      animationFillMode: rest.find((x) => /^(both|forwards|backwards|none)$/.test(x)) ?? "none",
    });
  }
  return all[0] ?? null;
}

import { cubicBezier, linear, steps as stepped } from "react-native-reanimated";
function easing(t: string): unknown {
  const m = /^(cubic-bezier|steps|linear)\((.*)\)$/.exec(t);
  if (!m) return t === "step-start" || t === "step-end" ? t : t;
  const a = m[2].split(",").map((s) => s.trim());
  if (m[1] === "cubic-bezier") return cubicBezier(...(a.map(Number) as [number, number, number, number]));
  if (m[1] === "steps") return stepped(Number(a[0]), (a[1] as "end") ?? "end");
  return linear(...(a.map((s) => (s.includes(" ") ? s.split(/\s+/).map((x) => (x.endsWith("%") ? x : Number(x))) : Number(s))) as number[]));
}
