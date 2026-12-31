// Colours: every way the website's styles write one → [red, green, blue, alpha] (0–255, 0–1), and back to a string that
// React Native takes. color-mix() is worked out here, as the browser does it.
export type Rgba = [number, number, number, number];

const NAMED: Record<string, string> = { white: "#fff", black: "#000", red: "#f00", transparent: "#0000", gold: "#ffd700", gray: "#808080", grey: "#808080", silver: "#c0c0c0", currentcolor: "" };
const known = new Map<string, Rgba | null>();

export function readColor(text: string): Rgba | null {
  const t = text.trim();
  let c = known.get(t);
  if (c === undefined) known.set(t, (c = read(t)));
  return c;
}
/** "calc(0.755 * 0.9)", "calc(146 - 4)": a sum inside a colour, as a number. */
const sums = (s: string) => s.replace(/calc\(\s*([-\d.]+)\s*([-+*/])\s*([-\d.]+)\s*\)/g, (_, a, op, b) => String(op === "*" ? a * b : op === "/" ? a / b : op === "+" ? Number(a) + Number(b) : a - b));
const num = (s: string, of = 255) => (s.endsWith("%") ? (parseFloat(s) / 100) * of : parseFloat(s));

function read(text: string): Rgba | null {
  const t = NAMED[text.toLowerCase()] ?? text;
  if (t[0] === "#") {
    const h = t.length <= 5 ? t.slice(1).replace(/./g, "$&$&") : t.slice(1);
    const n = [0, 2, 4, 6].map((i) => parseInt(h.slice(i, i + 2) || "ff", 16));
    return n.some(Number.isNaN) ? null : [n[0], n[1], n[2], n[3] / 255];
  }
  const m = /^([\w-]+)\((.*)\)$/s.exec(t);
  if (!m) return null;
  const how = m[1].toLowerCase();
  if (how === "color-mix") return mix(m[2]);
  const p = sums(m[2]).replace(/[,/]/g, " ").trim().split(/\s+/);
  const alpha = p[3] === undefined ? 1 : num(p[3], 1);
  if (how === "rgb" || how === "rgba") return [num(p[0]), num(p[1]), num(p[2]), alpha];
  if (how === "hsl" || how === "hsla") {
    const h = parseFloat(p[0]) / 360, s = num(p[1], 1), l = num(p[2], 1), q = l < 0.5 ? l * (1 + s) : l + s - l * s, b = 2 * l - q;
    const part = (x: number) => {
      const y = (x + 1) % 1;
      return 255 * (y < 1 / 6 ? b + (q - b) * 6 * y : y < 1 / 2 ? q : y < 2 / 3 ? b + (q - b) * (2 / 3 - y) * 6 : b);
    };
    return [part(h + 1 / 3), part(h), part(h - 1 / 3), alpha];
  }
  if (how === "oklab") return fromOklab(num(p[0], 1), num(p[1], 0.4), num(p[2], 0.4), alpha);
  if (how === "oklch") {
    const a = (parseFloat(p[2]) * Math.PI) / 180, c = num(p[1], 0.4);
    return fromOklab(num(p[0], 1), c * Math.cos(a), c * Math.sin(a), alpha);
  }
  return null;
}
const lin = (v: number) => ((v /= 255) <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
const gam = (v: number) => 255 * Math.min(1, Math.max(0, v <= 0.0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055));
function toOklab([r, g, b]: Rgba): [number, number, number] {
  const R = lin(r), G = lin(g), B = lin(b);
  const l = Math.cbrt(0.4122214708 * R + 0.5363325363 * G + 0.0514459929 * B), m = Math.cbrt(0.2119034982 * R + 0.6806995451 * G + 0.1073969566 * B), s = Math.cbrt(0.0883024619 * R + 0.2817188376 * G + 0.6299787005 * B);
  return [0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s, 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s, 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s];
}
function fromOklab(L: number, a: number, b: number, alpha: number): Rgba {
  const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3, m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3, s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3;
  return [gam(4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s), gam(-1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s), gam(-0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s), alpha];
}
/** "in srgb, red 40%, blue" */
function mix(inner: string): Rgba | null {
  const parts: string[] = [];
  let depth = 0, from = 0;
  for (let i = 0; i <= inner.length; i++) {
    const ch = inner[i];
    if (ch === "(") depth++;
    else if (ch === ")") depth--;
    else if (ch === undefined || (ch === "," && !depth)) {
      parts.push(inner.slice(from, i).trim());
      from = i + 1;
    }
  }
  const side = (s: string) => {
    const m = /(?:^|\s)([\d.]+)%\s*$/.exec(s) ?? /^([\d.]+)%\s/.exec(s);
    return { color: readColor(m ? s.replace(m[0], " ").trim() : s), part: m ? Number(m[1]) / 100 : null };
  };
  const a = side(parts[1]), b = side(parts[2]);
  if (!a.color || !b.color) return null;
  let x = a.part ?? (b.part === null ? 0.5 : 1 - b.part), y = b.part ?? 1 - x;
  const sum = x + y, less = Math.min(1, sum);
  if (!sum) return null;
  x /= sum;
  y /= sum;
  const A = a.color, B = b.color, alpha = A[3] * x + B[3] * y;
  if (!alpha) return [0, 0, 0, 0];
  const ok = parts[0].includes("oklab") || parts[0].includes("oklch");
  const p = ok ? toOklab(A) : A, q = ok ? toOklab(B) : B;
  const v = [0, 1, 2].map((i) => (p[i] * A[3] * x + q[i] * B[3] * y) / alpha);
  return ok ? fromOklab(v[0], v[1], v[2], alpha * less) : [v[0], v[1], v[2], alpha * less];
}

const hex = (v: number) => Math.round(Math.min(255, Math.max(0, v))).toString(16).padStart(2, "0");
export const colorText = ([r, g, b, a]: Rgba) => `#${hex(r)}${hex(g)}${hex(b)}${a >= 1 ? "" : hex(a * 255)}`;

/** Whether white letters read well on it (the phone's clock). What lets the page through lies on a dimmed one. */
export function isDark(color: string | undefined): boolean {
  const [r, g, b, a = 1] = readColor(color ?? "") ?? [255, 255, 255];
  return a < 0.6 || r * 0.3 + g * 0.6 + b * 0.1 < 128;
}
