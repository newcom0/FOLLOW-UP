// The values of CSS: var(), calc() with its sums, and lengths.

/** The custom properties ("--line") an element sees: its own, then those of what it stands in. */
export interface Scope {
  own: Record<string, string> | null;
  up: Scope | null;
}
/** Where a sum is worked out. */
export interface Place {
  /** The size of its letters. */
  em: number;
  /** The screen, and the box it stands in as far as it is known (for sums with % in them). */
  vw: number;
  vh: number;
  box: number;
  safe: { top: number; bottom: number; left: number; right: number };
}

/** Tailwind's own properties: not inherited, each with a first value (its @property rules). */
let first: Record<string, string> = {};
export const setFirst = (all: Record<string, string>) => void (first = all);

/** A text's shadow is counted in another way by the phone (shared/theme/blur.ts). */
export let blurBy = 1;
export const setBlurBy = (by: number) => void (blurBy = by);

export function lookUp(name: string, scope: Scope | null): string | null {
  if (name in first) {
    const own = scope?.own?.[name];
    return own !== undefined && own !== "initial" ? own : first[name] === "" ? null : first[name];
  }
  for (let s = scope; s; s = s.up) {
    const v = s.own?.[name];
    if (v !== undefined) return v === "initial" ? null : v;
  }
  return null;
}

/** Puts the values in the place of every var(); null when one is nowhere (the line then does not count). */
export function fill(text: string, scope: Scope | null, depth = 0): string | null {
  let at = text.indexOf("var(");
  if (at < 0) return text;
  if (depth > 20) return null;
  let out = "", from = 0;
  while (at >= 0) {
    let i = at + 4, open = 1, comma = -1;
    for (; i < text.length && open; i++) {
      const ch = text.charCodeAt(i);
      if (ch === 40) open++;
      else if (ch === 41) open--;
      else if (ch === 44 && open === 1 && comma < 0) comma = i;
    }
    const name = text.slice(at + 4, comma < 0 ? i - 1 : comma).trim();
    let value = lookUp(name, scope);
    if (value !== null) value = fill(value, scope, depth + 1);
    if (value === null && comma >= 0) value = fill(text.slice(comma + 1, i - 1).trim(), scope, depth + 1);
    if (value === null) return null;
    out += text.slice(from, at) + value;
    from = i;
    at = text.indexOf("var(", i);
  }
  return out + text.slice(from);
}

/** A length: so many points and so many hundredths of its box. */
export interface Length {
  px: number;
  pct: number;
}
/** min(100%, 25rem): the hundredths, and the most (or the least) in points. */
export interface Bounded extends Length {
  most?: number;
  least?: number;
}

const UNIT = /^([+-]?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?)([a-z%]*)/i;

/** Works out a length or a sum of them; null when it is none (auto, a word). A bare number counts as points (and as itself). */
export function measure(text: string, p: Place): Bounded | null {
  let at = 0;
  const skip = () => {
    while (text.charCodeAt(at) === 32 || text.charCodeAt(at) === 10 || text.charCodeAt(at) === 9) at++;
  };
  const one = (): Bounded | null => {
    skip();
    const rest = text.slice(at);
    const m = UNIT.exec(rest);
    if (m) {
      at += m[0].length;
      const n = Number(m[1]);
      switch (m[2].toLowerCase()) {
        case "":
        case "px":
          return { px: n, pct: 0 };
        case "rem":
          return { px: n * 16, pct: 0 };
        case "em":
          return { px: n * p.em, pct: 0 };
        case "%":
          return { px: 0, pct: n };
        case "vw":
        case "dvw":
        case "svw":
        case "lvw":
        case "vi":
          return { px: (n * p.vw) / 100, pct: 0 };
        case "vh":
        case "dvh":
        case "svh":
        case "lvh":
        case "vb":
          return { px: (n * p.vh) / 100, pct: 0 };
        case "vmin":
          return { px: (n * Math.min(p.vw, p.vh)) / 100, pct: 0 };
        case "vmax":
          return { px: (n * Math.max(p.vw, p.vh)) / 100, pct: 0 };
        case "ch":
          return { px: n * p.em * 0.58, pct: 0 };
        case "ex":
          return { px: n * p.em * 0.5, pct: 0 };
        case "lh":
          return { px: n * p.em * 1.5, pct: 0 };
        case "pt":
          return { px: (n * 4) / 3, pct: 0 };
        case "cqw":
        case "cqi":
          return { px: (n * p.box) / 100, pct: 0 };
        case "deg":
        case "fr":
        case "ms":
        case "s":
          return { px: n, pct: 0 };
        default:
          return null;
      }
    }
    const f = /^(-?)([a-z-]*)\(/i.exec(rest);
    if (!f) return null;
    at += f[0].length;
    const args: Bounded[] = [];
    const name = f[2].toLowerCase();
    if (name === "env") {
      const end = text.indexOf(")", at), inner = text.slice(at, end);
      at = end + 1;
      const side = /safe-area-inset-(top|bottom|left|right)/.exec(inner)?.[1] as "top" | undefined;
      return { px: side ? p.safe[side] : 0, pct: 0 };
    }
    for (;;) {
      const v = sum();
      if (!v) return null;
      args.push(v);
      skip();
      const ch = text[at++];
      if (ch === ")") break;
      if (ch !== ",") return null;
    }
    const v = join(name, args, p);
    return v && f[1] ? { px: -v.px, pct: -v.pct } : v;
  };
  const product = (): Bounded | null => {
    let a = one();
    for (;;) {
      skip();
      const ch = text[at];
      if (!a || (ch !== "*" && ch !== "/")) return a;
      at++;
      const b = one();
      if (!b) return null;
      a = ch === "/" ? { px: a.px / b.px, pct: a.pct / b.px } : a.pct ? { px: a.px * b.px, pct: a.pct * b.px } : { px: a.px * b.px, pct: a.px * b.pct };
    }
  };
  const sum = (): Bounded | null => {
    let a = product();
    for (;;) {
      skip();
      const ch = text[at];
      if (!a || (ch !== "+" && ch !== "-") || !/\s|\(/.test(text[at + 1] ?? "")) return a;
      at++;
      const b = product();
      if (!b) return null;
      const by: number = ch === "+" ? 1 : -1;
      a = { px: a.px + by * b.px, pct: a.pct + by * b.pct };
    }
  };
  const v = sum();
  skip();
  return v && at >= text.length && Number.isFinite(v.px) && Number.isFinite(v.pct) ? v : null;
}
function join(name: string, args: Bounded[], p: Place): Bounded | null {
  if (name === "calc" || name === "") return args[0];
  if (name === "clamp") return join("max", [args[0], join("min", [args[1], args[2]], p)!], p);
  if (name !== "min" && name !== "max") return name === "abs" ? { px: Math.abs(args[0].px), pct: args[0].pct } : null;
  const best = name === "min" ? Math.min : Math.max;
  const fixed = args.filter((a) => !a.pct && a.most === undefined && a.least === undefined), loose = args.filter((a) => a.pct || a.most !== undefined || a.least !== undefined);
  const px = fixed.length ? best(...fixed.map((a) => a.px)) : undefined;
  if (!loose.length) return { px: px!, pct: 0 };
  // The box decides. One part with % and the rest in points: "100%, but at most 400".
  if (loose.length === 1 && px !== undefined) return name === "min" ? { ...loose[0], most: px } : { ...loose[0], least: px };
  return { px: best(...args.map((a) => Math.min(a.px + (a.pct * p.box) / 100, a.most ?? Infinity))), pct: 0 };
}
