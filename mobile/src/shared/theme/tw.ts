// The website's style words for the phone: tw("flex items-center gap-2 rounded-xl bg-card px-3") gives the same sizes and
// colours as the same words on the website (they are Tailwind's), so a screen here can be read next to its twin there.
// Every sentence is worked out once for each theme and then kept.
//
// What is different on a phone:
// - A box puts its children under each other, as a plain <div> does. `flex` alone is a row, `flex flex-col` a column.
// - `grid` is not known: use <Grid cols={2}> (shared/ui/base).
// - `truncate`, `line-clamp-2` and `whitespace-nowrap` work on words only (<Txt>).
// - The sizes `sm:` and `md:` are for wide screens (a tablet): the words after them count from 640 and 768 points on.
//   `max-sm:` is the opposite. `dark:` is a theme on dark paper. Nothing follows a mouse, so there is no `hover:`; what is
//   pressed has `pressed` in <Press>.
// An unknown word is said once in the console while developing, and `npm run typecheck` does not see it: look there.
import { useWindowDimensions, type ImageStyle, type TextStyle, type ViewStyle } from "react-native";
import { fade, useTheme, type Colors, type Theme } from "./theme";

type Writable<T> = { -readonly [K in keyof T]: T[K] };
export type AnyStyle = Writable<ViewStyle & TextStyle & Pick<ImageStyle, "resizeMode">>;
/** `lines`: the most lines of a text. `gone`: not drawn at all. */
export interface Styled {
  style: AnyStyle;
  lines?: number;
  gone?: boolean;
}

const TEXT: Record<string, [number, number]> = { xs: [12, 16], sm: [14, 20], base: [16, 24], lg: [18, 28], xl: [20, 28], "2xl": [24, 32], "3xl": [30, 36], "4xl": [36, 40], "5xl": [48, 50], "6xl": [60, 62] };
const LEADING: Record<string, number> = { none: 1, tight: 1.25, snug: 1.375, normal: 1.5, relaxed: 1.625, loose: 2 };
const WEIGHT: Record<string, TextStyle["fontWeight"]> = { extralight: "200", light: "300", normal: "400", medium: "500", semibold: "600", bold: "700", extrabold: "700", black: "700" };
const MAX_W: Record<string, number> = { "3xs": 256, "2xs": 288, xs: 320, sm: 384, md: 448, lg: 512, xl: 576, "2xl": 672, "3xl": 768, "4xl": 896, "5xl": 1024, "6xl": 1152, "7xl": 1280 };
const TRACKING: Record<string, number> = { tighter: -0.8, tight: -0.4, normal: 0, wide: 0.4, wider: 0.8, widest: 1.6 };
export const FONT = "Readex Pro";
export const MONO = "monospace";

const NAMES: Record<string, keyof Colors> = {
  bg: "bg", card: "card", "card-2": "card2", pop: "pop", text: "text", muted: "muted", faint: "faint", chip: "chip", line: "line", "line-strong": "lineStrong",
  accent: "accent", "on-accent": "onAccent", "accent-hover": "accentHover", "accent-soft": "accentSoft", "accent-ink": "accentInk", "on-accent-soft": "onAccentSoft",
  danger: "danger", "danger-soft": "dangerSoft", success: "success", "success-soft": "successSoft", "nd-ink": "ndInk", "nd-soft": "ndSoft", star: "star",
};
/** "card", "accent/20", "white", "[#fff]", "(--st-done-ink)", "[var(--av-2)]"… or null when it is no colour. */
export function colorOf(word: string, c: Colors): string | null {
  const cut = word.lastIndexOf("/");
  if (cut > 0 && !word.startsWith("[")) {
    const base = colorOf(word.slice(0, cut), c);
    const part = word.slice(cut + 1).replace(/^\[|\]$/g, "");
    return base && fade(base, part.includes(".") ? Number(part) : Number(part.replace("%", "")) / 100);
  }
  if (NAMES[word]) return c[NAMES[word]] as string;
  if (word === "transparent") return "transparent";
  if (word === "white") return "#ffffff";
  if (word === "black") return "#000000";
  const name = /^\(--([\w-]+)\)$/.exec(word)?.[1] ?? /^\[var\(--([\w-]+)\)\]$/.exec(word)?.[1];
  if (name) {
    if (NAMES[name]) return c[NAMES[name]] as string;
    const st = /^st-(\w+?)(-ink)?$/.exec(name);
    if (st) return c.st[st[1] as keyof Colors["st"]]?.[st[2] ? "ink" : "bg"] ?? null;
    const av = /^av-(\d)(-ink)?$/.exec(name);
    if (av) return c.av[Number(av[1]) - 1]?.[av[2] ? "ink" : "bg"] ?? null;
    const tone = /^t(\d)(-on)?$/.exec(name);
    if (tone) return c.tones[Number(tone[1])]?.[tone[2] ? "ink" : "bg"] ?? null;
    return null;
  }
  const raw = /^\[(#[\da-f]{3,8}|rgba?\([^\]]+\))\]$/i.exec(word)?.[1];
  return raw ? raw.replace(/_/g, " ") : null;
}

/** A length: "3" → 12, "px" → 1, "[13px]" → 13, "1/2" → "50%", "full" → "100%". */
function size(word: string): number | `${number}%` | "auto" | null {
  if (word === "px") return 1;
  if (word === "full") return "100%";
  if (word === "auto") return "auto";
  const part = /^(\d+)\/(\d+)$/.exec(word);
  if (part) return `${+((100 * Number(part[1])) / Number(part[2])).toFixed(4)}%`;
  if (/^\d*\.?\d+$/.test(word)) return Number(word) * 4;
  const raw = /^\[(-?\d*\.?\d+)(px|rem|em|%)?\]$/.exec(word);
  if (raw) return raw[2] === "%" ? `${Number(raw[1])}%` : Number(raw[1]) * (raw[2] === "rem" || raw[2] === "em" ? 16 : 1);
  return null;
}
const minus = (v: ReturnType<typeof size>) => (typeof v === "number" ? -v : typeof v === "string" && v !== "auto" ? (`-${v}` as `${number}%`) : v);

type Keys = (keyof AnyStyle)[];
const SPACE: Record<string, Keys> = {
  p: ["padding"], px: ["paddingHorizontal"], py: ["paddingVertical"], pt: ["paddingTop"], pb: ["paddingBottom"], ps: ["paddingStart"], pe: ["paddingEnd"],
  m: ["margin"], mx: ["marginHorizontal"], my: ["marginVertical"], mt: ["marginTop"], mb: ["marginBottom"], ms: ["marginStart"], me: ["marginEnd"],
  gap: ["gap"], "gap-x": ["columnGap"], "gap-y": ["rowGap"],
  w: ["width"], h: ["height"], size: ["width", "height"], "min-w": ["minWidth"], "min-h": ["minHeight"], "max-h": ["maxHeight"], basis: ["flexBasis"],
  top: ["top"], bottom: ["bottom"], start: ["start"], end: ["end"], left: ["left"], right: ["right"], inset: ["top", "bottom", "start", "end"], "inset-x": ["start", "end"], "inset-y": ["top", "bottom"],
};
const SPACE_NAMES = Object.keys(SPACE).sort((a, b) => b.length - a.length);

const PLAIN: Record<string, AnyStyle> = {
  flex: { flexDirection: "row" }, "inline-flex": { flexDirection: "row", alignSelf: "flex-start" }, "flex-row": { flexDirection: "row" }, "flex-col": { flexDirection: "column" },
  "flex-row-reverse": { flexDirection: "row-reverse" }, "flex-col-reverse": { flexDirection: "column-reverse" }, "flex-wrap": { flexWrap: "wrap" }, "flex-nowrap": { flexWrap: "nowrap" },
  "flex-1": { flex: 1 }, "flex-auto": { flexGrow: 1, flexShrink: 1 }, "flex-none": { flexGrow: 0, flexShrink: 0 }, grow: { flexGrow: 1 }, "grow-0": { flexGrow: 0 }, shrink: { flexShrink: 1 }, "shrink-0": { flexShrink: 0 },
  "items-center": { alignItems: "center" }, "items-start": { alignItems: "flex-start" }, "items-end": { alignItems: "flex-end" }, "items-baseline": { alignItems: "baseline" }, "items-stretch": { alignItems: "stretch" },
  "self-center": { alignSelf: "center" }, "self-start": { alignSelf: "flex-start" }, "self-end": { alignSelf: "flex-end" }, "self-stretch": { alignSelf: "stretch" },
  "justify-center": { justifyContent: "center" }, "justify-between": { justifyContent: "space-between" }, "justify-start": { justifyContent: "flex-start" }, "justify-end": { justifyContent: "flex-end" }, "justify-around": { justifyContent: "space-around" }, "justify-evenly": { justifyContent: "space-evenly" },
  "content-center": { alignContent: "center" }, "content-start": { alignContent: "flex-start" }, "place-items-center": { alignItems: "center", justifyContent: "center" },
  relative: { position: "relative" }, absolute: { position: "absolute" }, "overflow-hidden": { overflow: "hidden" }, "overflow-visible": { overflow: "visible" },
  "rounded-full": { borderRadius: 999 }, "rounded-none": { borderRadius: 0 }, rounded: { borderRadius: 4 }, "rounded-sm": { borderRadius: 4 },
  "border-solid": { borderStyle: "solid" }, "border-dashed": { borderStyle: "dashed" }, "border-dotted": { borderStyle: "dotted" },
  "aspect-square": { aspectRatio: 1 }, "aspect-video": { aspectRatio: 16 / 9 },
  "text-center": { textAlign: "center" }, "text-start": {}, "text-end": { textAlign: "right" },
  underline: { textDecorationLine: "underline" }, "no-underline": { textDecorationLine: "none" }, "line-through": { textDecorationLine: "line-through" },
  uppercase: { textTransform: "uppercase" }, lowercase: { textTransform: "lowercase" }, capitalize: { textTransform: "capitalize" }, "normal-case": { textTransform: "none" }, italic: { fontStyle: "italic" }, "not-italic": { fontStyle: "normal" },
  "font-mono": { fontFamily: MONO }, "font-sans": { fontFamily: FONT }, "tabular-nums": { fontVariant: ["tabular-nums"] }, num: { fontVariant: ["tabular-nums"] },
  "object-cover": { resizeMode: "cover" }, "object-contain": { resizeMode: "contain" },
  "shadow-none": { boxShadow: "none" }, "shadow-sm": { boxShadow: "0 1px 3px rgba(0,0,0,0.10)" }, shadow: { boxShadow: "0 1px 4px rgba(0,0,0,0.12)" }, "shadow-md": { boxShadow: "0 4px 10px rgba(0,0,0,0.12)" }, "shadow-lg": { boxShadow: "0 10px 22px -6px rgba(0,0,0,0.18)" }, "shadow-xl": { boxShadow: "0 18px 32px -10px rgba(0,0,0,0.24)" }, "shadow-2xl": { boxShadow: "0 26px 50px -14px rgba(0,0,0,0.34)" },
  "pointer-events-none": { pointerEvents: "none" }, "pointer-events-auto": { pointerEvents: "auto" },
};
/** Words that mean nothing on a phone (a mouse, a page that is printed, how a browser breaks lines). */
const SILENT = /^(block|inline|inline-block|contents|group|peer|select-text|select-none|cursor-\S+|transition\S*|duration-\S+|ease-\S+|delay-\S+|outline-\S+|underline-offset-\S+|decoration-\S+|overflow-(x-|y-)?(auto|scroll|clip)|overscroll-\S+|scroll-\S+|break-\S+|whitespace-(pre-line|pre-wrap|normal|pre)|wrap-\S+|will-change-\S+|touch-\S+|align-\S+|isolate|antialiased|settle|reveal|menu-pop|shadow-card|sticky|appearance-none|resize-\S+|\[scrollbar-width:none\])$/;

const said = new Set<string>();
function unknown(word: string, all: string) {
  if (!__DEV__ || said.has(word)) return;
  said.add(word);
  console.warn(`tw: "${word}" is not a word I know (in "${all}")`);
}

function add(out: Styled, word: string, t: Theme, all: string) {
  const s = out.style;
  const plain = PLAIN[word];
  if (plain) return void Object.assign(s, plain);
  if (word === "hidden" || word === "sr-only") return void (out.gone = true);
  if (word === "not-sr-only") return void (out.gone = false);
  if (word === "truncate" || word === "whitespace-nowrap") return void (out.lines = 1);
  let m = /^line-clamp-(\d+|none)$/.exec(word);
  if (m) return void (out.lines = m[1] === "none" ? undefined : Number(m[1]));
  if ((m = /^text-(.+)$/.exec(word))) {
    const [name, high] = m[1].startsWith("[") || m[1].startsWith("(") ? [m[1]] : m[1].split("/");
    if (TEXT[name]) {
      s.fontSize = TEXT[name][0];
      s.lineHeight = high ? (LEADING[high] ? LEADING[high] * TEXT[name][0] : Number(high) * 4) : TEXT[name][1];
      return;
    }
    const px = /^\[(\d*\.?\d+)(px|rem)\]$/.exec(m[1]);
    if (px) {
      s.fontSize = Number(px[1]) * (px[2] === "rem" ? 16 : 1);
      s.lineHeight = Math.round(s.fontSize * 1.5);
      return;
    }
    const color = colorOf(m[1], t.c);
    if (color) return void (s.color = color);
  }
  if ((m = /^font-(\w+)$/.exec(word)) && WEIGHT[m[1]]) return void (s.fontWeight = WEIGHT[m[1]]);
  if ((m = /^leading-(.+)$/.exec(word))) {
    const many = LEADING[m[1]] ?? (/^\[(\d*\.?\d+)\]$/.test(m[1]) ? Number(m[1].slice(1, -1)) : null);
    if (many !== null) return void (s.lineHeight = Math.round((s.fontSize ?? 14) * many));
    const px = size(m[1]);
    if (typeof px === "number") return void (s.lineHeight = px);
  }
  if ((m = /^tracking-(\w+)$/.exec(word)) && m[1] in TRACKING) return void (s.letterSpacing = TRACKING[m[1]]);
  if ((m = /^bg-(.+)$/.exec(word))) {
    const color = colorOf(m[1], t.c);
    if (color) return void (s.backgroundColor = color);
  }
  if ((m = /^rounded(?:-(t|b|s|e|ts|te|bs|be|ss|se|es|ee))?-(md|lg|xl|2xl|3xl|full|none|sm|\[[^\]]+\])$/.exec(word))) {
    const r = m[2] === "full" ? 999 : m[2] === "none" ? 0 : m[2] === "sm" ? 4 : m[2][0] === "[" ? Number(size(m[2])) : t.c.radius[m[2] as keyof Colors["radius"]];
    const corners: Record<string, Keys> = {
      t: ["borderTopStartRadius", "borderTopEndRadius"], b: ["borderBottomStartRadius", "borderBottomEndRadius"], s: ["borderTopStartRadius", "borderBottomStartRadius"], e: ["borderTopEndRadius", "borderBottomEndRadius"],
      ts: ["borderTopStartRadius"], ss: ["borderTopStartRadius"], te: ["borderTopEndRadius"], se: ["borderTopEndRadius"], bs: ["borderBottomStartRadius"], es: ["borderBottomStartRadius"], be: ["borderBottomEndRadius"], ee: ["borderBottomEndRadius"],
    };
    for (const k of m[1] ? corners[m[1]] : (["borderRadius"] as Keys)) (s as Record<string, unknown>)[k] = r;
    return;
  }
  if ((m = /^border(?:-(t|b|s|e|x|y))?(?:-(\d+|\[\d*\.?\d+px\]))?$/.exec(word))) {
    const wide = m[2] === undefined ? 1 : Number(m[2].replace(/[[\]px]/g, ""));
    const sides: Record<string, Keys> = { t: ["borderTopWidth"], b: ["borderBottomWidth"], s: ["borderStartWidth"], e: ["borderEndWidth"], x: ["borderStartWidth", "borderEndWidth"], y: ["borderTopWidth", "borderBottomWidth"] };
    for (const k of m[1] ? sides[m[1]] : (["borderWidth"] as Keys)) (s as Record<string, unknown>)[k] = wide;
    s.borderColor ??= t.c.line;
    return;
  }
  if ((m = /^border(?:-(t|b|s|e))?-(.+)$/.exec(word))) {
    const color = colorOf(m[2], t.c);
    if (color) return void ((s as Record<string, unknown>)[m[1] ? { t: "borderTopColor", b: "borderBottomColor", s: "borderStartColor", e: "borderEndColor" }[m[1]]! : "borderColor"] = color);
  }
  if ((m = /^opacity-(\d+)$/.exec(word))) return void (s.opacity = Number(m[1]) / 100);
  if ((m = /^(-?)z-(\d+)$/.exec(word))) return void (s.zIndex = Number(m[2]) * (m[1] ? -1 : 1));
  if ((m = /^max-w-(.+)$/.exec(word))) {
    const w = m[1] === "none" ? undefined : (MAX_W[m[1]] ?? size(m[1]));
    if (w !== null) return void (s.maxWidth = w);
  }
  if ((m = /^(-?)rotate-(\d+)$/.exec(word))) return void (s.transform = [...((s.transform as object[]) ?? []), { rotate: `${m[1]}${m[2]}deg` }] as ViewStyle["transform"]);
  if ((m = /^(-?)translate-([xy])-(.+)$/.exec(word))) {
    const by = m[1] ? minus(size(m[3])) : size(m[3]);
    if (by !== null) return void (s.transform = [...((s.transform as object[]) ?? []), { [m[2] === "x" ? "translateX" : "translateY"]: by }] as ViewStyle["transform"]);
  }
  if ((m = /^scale-(\d+)$/.exec(word))) return void (s.transform = [...((s.transform as object[]) ?? []), { scale: Number(m[1]) / 100 }] as ViewStyle["transform"]);
  const negative = word.startsWith("-"), bare = negative ? word.slice(1) : word;
  const name = SPACE_NAMES.find((n) => bare.startsWith(`${n}-`));
  if (name) {
    const rest = bare.slice(name.length + 1);
    // As wide as what is in it.
    if (rest === "fit" && name === "w") return void (s.alignSelf = "flex-start");
    const v = negative ? minus(size(rest)) : size(rest);
    if (v !== null) {
      for (const k of SPACE[name]) (s as Record<string, unknown>)[k] = v;
      return;
    }
  }
  if (!SILENT.test(word)) unknown(word, all);
}

const MIN: Record<string, number> = { sm: 640, md: 768, lg: 1024, xl: 1280, "2xl": 1536 };
const kept = new WeakMap<Theme, Map<string, Styled>>();
/** One sentence of style words, for a theme and a screen this wide. */
export function styled(words: string, theme: Theme, width = 390): Styled {
  let mine = kept.get(theme);
  if (!mine) kept.set(theme, (mine = new Map()));
  const wide = words.includes(":") ? Object.values(MIN).filter((w) => width >= w).length : 0;
  const key = wide ? `${wide}|${words}` : words;
  const known = mine.get(key);
  if (known) return known;
  const out: Styled = { style: {} };
  for (const full of words.split(/\s+/)) {
    if (!full) continue;
    // "md:flex-row", "max-sm:hidden", "dark:bg-card"; a colon inside brackets belongs to the word.
    const parts = full.split(/:(?![^[(]*[\])])/);
    const word = parts.pop()!.replace(/^!|!$/g, "");
    if (parts.every((v) => (v === "dark" ? theme.dark : v.startsWith("max-") && MIN[v.slice(4)] ? width < MIN[v.slice(4)] : MIN[v] ? width >= MIN[v] : v === "pointer-coarse"))) add(out, word, theme, words);
  }
  mine.set(key, out);
  return out;
}

/** For a part that needs plain styles: `const tw = useTw();` … `style={tw("flex-1 px-4")}`. */
export function useTw(): (words: string) => AnyStyle {
  const theme = useTheme();
  const { width } = useWindowDimensions();
  return (words) => styled(words, theme, width).style;
}
