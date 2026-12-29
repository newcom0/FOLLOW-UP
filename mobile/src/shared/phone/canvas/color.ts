// The colours a drawing is given ("#a81f33", "rgb(4 20 30 / 0.05)", "color-mix(in srgb, …)"), as numbers for Skia. Each is
// read once and then kept, so that a colour that comes back on every picture costs nothing.

/** A colour without its alpha, ready for a paint, and the alpha beside it (0 to 1): the paint is told the two apart. */
export interface Ink {
  rgb: Float32Array;
  a: number;
}

const NAMES: Record<string, string> = {
  black: "#000000", white: "#ffffff", red: "#ff0000", green: "#008000", blue: "#0000ff", yellow: "#ffff00", orange: "#ffa500", purple: "#800080",
  pink: "#ffc0cb", gray: "#808080", grey: "#808080", silver: "#c0c0c0", gold: "#ffd700", cyan: "#00ffff", aqua: "#00ffff", magenta: "#ff00ff", navy: "#000080",
  teal: "#008080", brown: "#a52a2a", maroon: "#800000", olive: "#808000", lime: "#00ff00", currentcolor: "#000000",
};

type Rgba = [number, number, number, number];
const part = (word: string, whole: number) => (word.endsWith("%") ? (parseFloat(word) / 100) * whole : parseFloat(word));

/** Cuts "a, b(c, d), e" at the commas that are not inside brackets. */
function pieces(text: string): string[] {
  const all: string[] = [];
  let deep = 0, from = 0;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (c === "(") deep++;
    else if (c === ")") deep--;
    else if (c === "," && !deep) {
      all.push(text.slice(from, i).trim());
      from = i + 1;
    }
  }
  all.push(text.slice(from).trim());
  return all;
}

function read(text: string): Rgba | null {
  const t = text.trim().toLowerCase();
  if (t[0] === "#") {
    const d = t.length < 6 ? t.slice(1).replace(/./g, "$&$&") : t.slice(1);
    const n = parseInt(d.slice(0, 6), 16);
    if (d.length < 6 || Number.isNaN(n)) return null;
    return [n >> 16, (n >> 8) & 255, n & 255, d.length === 8 ? parseInt(d.slice(6), 16) / 255 : 1];
  }
  if (t === "transparent") return [0, 0, 0, 0];
  if (NAMES[t]) return read(NAMES[t]);
  const open = t.indexOf("(");
  if (open < 0 || !t.endsWith(")")) return null;
  const kind = t.slice(0, open), inside = t.slice(open + 1, -1);
  if (kind === "color-mix") {
    const [, one, two] = pieces(inside);
    if (!one || !two) return null;
    const share = (s: string) => {
      const m = /^(.*?)\s+(-?[\d.]+)%$|^(-?[\d.]+)%\s+(.*)$/.exec(s);
      return m ? { color: read(m[1] ?? m[4]), at: Number(m[2] ?? m[3]) } : { color: read(s), at: NaN };
    };
    const a = share(one), b = share(two);
    if (!a.color || !b.color) return null;
    let p = Number.isNaN(a.at) ? (Number.isNaN(b.at) ? 50 : 100 - b.at) : a.at, q = Number.isNaN(b.at) ? 100 - p : b.at;
    const sum = p + q, faint = Math.min(1, sum / 100);
    if (!sum) return null;
    p /= sum;
    q /= sum;
    // Mixed with their alpha in them, as the browser does: a colour mixed with nothing keeps its hue.
    const alpha = a.color[3] * p + b.color[3] * q;
    const one_ = (i: 0 | 1 | 2) => (alpha ? (a.color![i] * a.color![3] * p + b.color![i] * b.color![3] * q) / alpha : 0);
    return [one_(0), one_(1), one_(2), alpha * faint];
  }
  const words = inside.replace(/[,/]/g, " ").split(/\s+/).filter(Boolean);
  if (kind === "color") return [part(words[1], 1) * 255, part(words[2], 1) * 255, part(words[3], 1) * 255, words[4] === undefined ? 1 : part(words[4], 1)];
  if (words.length < 3) return null;
  const alpha = words[3] === undefined ? 1 : part(words[3], 1);
  if (kind === "rgb" || kind === "rgba") return [part(words[0], 255), part(words[1], 255), part(words[2], 255), alpha];
  if (kind === "hsl" || kind === "hsla") {
    const h = (((parseFloat(words[0]) % 360) + 360) % 360) / 30, s = parseFloat(words[1]) / 100, l = parseFloat(words[2]) / 100;
    const at = (n: number) => {
      const k = (n + h) % 12;
      return 255 * (l - s * Math.min(l, 1 - l) * Math.max(-1, Math.min(k - 3, 9 - k, 1)));
    };
    return [at(0), at(8), at(4), alpha];
  }
  return null;
}

/** A quarter more than the whole number: Skia cuts off what is behind the point. */
const level = (v: number) => Math.min(1, (Math.min(255, Math.max(0, Math.round(v))) + 0.25) / 255);
const known = new Map<string, Ink | null>();

/** The colour of these words, or null when they are none. The same words give the same object. */
export function inkOf(text: string): Ink | null {
  let ink = known.get(text);
  if (ink === undefined) {
    const c = read(text);
    ink = c && !c.some(Number.isNaN) ? { rgb: Float32Array.of(level(c[0]), level(c[1]), level(c[2]), 1), a: Math.min(1, Math.max(0, c[3])) } : null;
    // Colours that are worked out anew on every picture ("rgb(0 0 0 / 0.137)") must not fill the memory.
    if (known.size > 1500) known.clear();
    known.set(text, ink);
  }
  return ink;
}
/** The two together, for a gradient's stop. */
export const whole = (ink: Ink) => Float32Array.of(ink.rgb[0], ink.rgb[1], ink.rgb[2], level(ink.a * 255));
export const BLACK = inkOf("#000000")!;
