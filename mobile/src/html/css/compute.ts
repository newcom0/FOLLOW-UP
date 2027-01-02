// What an element looks like: every rule of the website's styles that is about it, put together as a browser does it, and
// turned into React Native's words.
//
// Elements that are written the same way in the same place (the hundred rows of a list) are one kind of element here: a
// kind is worked out once and kept (`kind()`), so drawing a row again costs one look into a table.
import { colorText, readColor } from "./color.ts";
import { expand } from "./expand.ts";
import { matches, matchesOne, split, type Compound, type Selector, type Subject } from "./select.ts";
import { dress, type Skin } from "./skin.ts";
import { blurBy, fill, measure, setFirst, type Bounded, type Place, type Scope } from "./value.ts";

export type Style = Record<string, unknown>;

/** The phone, as far as the styles ask about it. */
export interface Env {
  vw: number;
  vh: number;
  safe: Place["safe"];
  /** Reduce motion. */
  calm: boolean;
  /** The phone's own dots in one of the page's pixels. */
  dots: number;
}

/** src/html/sheet.json, made by scripts/make-styles.mjs. */
export interface Sheet {
  first: Record<string, string>;
  /** [what, name, least, most]: "w" the screen's width, "h" its height, "c" a container's width, "calm". */
  conds: [kind: string, name: string, least: number, most: number][][];
  blocks: string[][];
  /** From the weakest to the strongest. [selector, block, pseudo, conditions] */
  rules: [sel: Selector, block: number, pseudo: number, cond: number][];
  /** The first of the rules that are "!important". */
  strong: number;
  by: { c: Record<string, number[]>; t: Record<string, number[]>; a: Record<string, number[]>; u: number[] };
  /** Attributes the styles ask about: 1 when their value matters, 0 when only that they are there. */
  attrs: Record<string, number>;
  /** Classes and tags whose rules ask about their place among their brothers, or about the brothers before them. */
  place: { c: Record<string, 1>; t: Record<string, 1> };
  before: { c: Record<string, 1>; t: Record<string, 1> };
  /** Classes of parents whose rules count their children (1) or look at the ones before (2). */
  kids: Record<string, number>;
  /** Classes whose rules say `float`. */
  floats: Record<string, 1>;
  /** Classes whose rules say `order`. */
  ordered: Record<string, 1>;
  /** "checked", "focus-within", "has(:checked)"… → the classes and tags whose look asks for it. */
  states: Record<string, Record<string, 1>>;
  frames: Record<string, [at: number, lines: string[]][]>;
}

export type Layout = "block" | "row" | "col" | "grid" | "inline" | "none" | "contents";
/** One column of a grid. */
export interface Track {
  /** Shares of what is left ("1fr"). */
  fr?: number;
  px?: number;
  pct?: number;
  /** As wide as what is in it. */
  auto?: boolean;
  least?: number;
  most?: number;
}
export interface Grid {
  tracks: Track[];
  /** As many columns of at least this width as there is room for. */
  many?: { least: number; fit: boolean };
  row: number;
  col: number;
  /** How high its rows are, where it says so (nothing: as high as what is in them). */
  rows?: (number | undefined)[];
  /** Everything in one place, over each other. */
  areas?: Record<string, { col: number; cols: number; row: number }>;
}

export interface Kind extends Subject {
  key: string;
  parent: Kind | null;
  env: Env;
  kids: Map<string, Kind>;
  /** The rules for whatever stands in it (rulesOf). */
  within?: number[];
  /** What the lines said, one thing each. */
  raw: Record<string, string>;
  /** What is handed down: colour, letters. */
  down: Record<string, string>;
  scope: Scope;
  em: number;
  /** About how wide the room inside it is. */
  room: number;
  boxes: { name: string; width: number; up: Kind["boxes"] } | null;
  layout: Layout;
  /** In a line as words, in a line as a box of its own, or a line of its own. */
  flow: "inline" | "atom" | "block";
  /** Its box, and its letters (for a Text; what is inside takes them over). */
  box: Style;
  text: Style;
  /** Only what its letters do differently from those around them, for a word inside a line. */
  word: Style;
  /** The line of icons takes these. */
  color: string;
  /** What is drawn under what is in it (../skin.tsx). */
  skin?: Skin;
  grid?: Grid;
  /** Its place in a grid. */
  /** It is no place for what is placed by itself in it. */
  stands?: boolean;
  /** Where it stays in sight while what it stands in scrolls (../sticky.tsx). */
  stick?: { top?: number; bottom?: number; left?: number; right?: number };
  cell?: { from: number; span: number; row: number; /** The row it says itself; down to the last one. */ at?: number; toEnd?: boolean; area?: string; self?: string };
  scroll: "" | "x" | "y" | "xy";
  lines: number;
  order: number;
  pseudo: { before?: Kind & { content: string }; after?: Kind & { content: string }; placeholder?: Kind };
  content: string;
  anim?: string;
  transition?: string;
  hidden: boolean;
  /** Lines the phone cannot draw (for the list of what is left). */
}

let sheet: Sheet;
export function useSheet(s: Sheet) {
  sheet = s;
  setFirst(s.first);
}
export const theSheet = () => sheet;

const INLINE = new Set("a abbr b bdi bdo cite code data dfn em i kbd label mark q s samp small span strong sub sup time u var output".split(" "));
const INLINE_BLOCK = new Set("button input select textarea meter progress".split(" "));
const DOWN = new Set("color fontSize fontWeight fontFamily fontStyle lineHeight letterSpacing textAlign textTransform whiteSpace visibility fontVariantNumeric fontFeatureSettings userSelect pointerEvents textShadow textIndent wordBreak overflowWrap stroke strokeWidth strokeLinecap strokeLinejoin strokeDasharray strokeDashoffset fill accentColor".split(" "));
const START: Record<string, string> = { color: "#140f26", fontSize: "16px", fontWeight: "400", fontFamily: "Readex Pro", fontStyle: "normal", lineHeight: "1.5", letterSpacing: "normal", textAlign: "start", textTransform: "none", whiteSpace: "normal", visibility: "visible", pointerEvents: "auto" };
const PSEUDO = ["", "before", "after", "placeholder"];

const passes = (cond: number, k: Kind): boolean => {
  if (cond < 0) return true;
  for (const [kind, name, least, most] of sheet.conds[cond]) {
    let v: number;
    if (kind === "calm") {
      if (k.env.calm !== !!least) return false;
      continue;
    }
    if (kind === "w") v = k.env.vw;
    else if (kind === "h") v = k.env.vh;
    else {
      let b = k.parent?.boxes ?? null;
      while (b && name && b.name !== name) b = b.up;
      if (!b) return false;
      v = b.width;
    }
    if (v < least || v > most) return false;
  }
  return true;
};

/** A colour as the styles write it ("var(--accent)"), on this element. */
export function colorOf(k: Kind, text: string): string | undefined {
  const full = fill(text, k.scope);
  return full === null ? undefined : paint(full, k);
}

/** The rules for whatever stands in this one (".divide-y > *"): the few whose words about the parents are true here. */
const within = (k: Kind): number[] => (k.within ??= sheet.by.u.filter((i) => {
  const sel = sheet.rules[i][0];
  if (sel[1] === ">") return matches(sel, k, 2);
  if (sel[1] !== " ") return true;
  for (let up: Kind | null = k; up; up = up.parent) if (matches(sel, up, 2)) return true;
  return false;
}));
const weaker = (a: number, b: number) => a - b;
/** The rules about it, about what stands before and after its words, and about its hint; each from the weakest to the strongest. */
function rulesOf(k: Kind): number[][] {
  const { by, rules } = sheet;
  const found: number[][] = [[], [], [], []];
  const look = (list: number[] | undefined) => {
    if (!list) return;
    for (const i of list) {
      const r = rules[i], own = found[r[2]];
      if (!own.includes(i) && passes(r[3], k) && matches(r[0], k)) own.push(i);
    }
  };
  for (const c of k.classes) look(by.c[c]);
  if (k.attrs) for (const a in k.attrs) look(by.a[a]);
  look(by.t[k.tag]);
  if (!k.parent) look(by.u);
  else
    for (const i of within(k.parent)) {
      const [sel, , pseudo, cond] = rules[i], near = sel[1];
      // About its parents it was asked above.
      if (passes(cond, k) && (near === ">" || near === " " ? matchesOne(sel[0] as Compound, k) : matches(sel, k))) found[pseudo].push(i);
    }
  for (const own of found) if (own.length > 1) own.sort(weaker);
  return found;
}

const place = (k: Kind, box?: number): Place => ({ em: k.em, vw: k.env.vw, vh: k.env.vh, box: box ?? k.parent?.room ?? k.env.vw, safe: k.env.safe });
const SIMPLE = /^-?[\d.]+px$/;
const size = (text: string | undefined, k: Kind): Bounded | null => {
  if (!text || text === "auto" || text === "none" || text === "normal") return null;
  if (SIMPLE.test(text)) return { px: parseFloat(text), pct: 0 };
  return measure(text, place(k));
};
/** A length in points (a share of the box where it has one). */
const px = (text: string | undefined, k: Kind): number => {
  const v = size(text, k);
  return v ? v.px + (v.pct * (k.parent?.room ?? k.env.vw)) / 100 : 0;
};
/** The point it turns round: only points, shares and words are known on the phone ("2rem" stops the app). */
const turnAt = (text: string, k: Kind) =>
  split(text.trim(), " ")
    .slice(0, 2)
    .map((t) => {
      if (/^(left|right|top|bottom|center)$/.test(t)) return t;
      const v = size(t, k);
      return !v ? "50%" : v.pct ? `${v.pct}%` : `${v.px}px`;
    })
    .join(" ");
const paint = (text: string | undefined, k: Kind): string | undefined => {
  if (!text || text === "none") return undefined;
  if (/^currentcolor$/i.test(text)) return k.color;
  const c = readColor(text.includes("currentcolor") || text.includes("currentColor") ? text.replace(/currentcolor/gi, k.color) : text);
  return c ? colorText(c) : undefined;
};

export function makeKind(parent: Kind | null, env: Env, s: { key: string; tag: string; id?: string; classes: readonly string[]; attrs: Record<string, string> | null; states: readonly string[]; at?: number; of?: number; before?: readonly Kind[] | null; inline?: Record<string, string> | null; dir?: string; lang?: string }): Kind {
  const dir = s.dir ?? parent?.dir ?? "rtl";
  const k = {
    key: s.key, tag: s.tag, id: s.id ?? "", classes: s.classes, attrs: s.attrs, states: s.states, parent, env, dir, lang: s.lang ?? parent?.lang ?? "ar",
    at: s.at ?? 0, of: s.of ?? 0, before: s.before ?? null, kids: new Map(), pseudo: {}, content: "", hidden: false, lines: 0, order: 0, scroll: "",
  } as unknown as Kind;
  k.top = parent?.top ?? k;
  const rules = rulesOf(k);
  cascade(k, rules[0], s.inline ?? null);
  finish(k);
  for (const p of [1, 2, 3]) {
    const own = rules[p];
    if (!own.length) continue;
    const q = { key: `${k.key}::${PSEUDO[p]}`, tag: "", id: "", classes: [], attrs: null, states: [], parent: k, env, dir: k.dir, lang: k.lang, at: 0, of: 0, before: null, kids: new Map(), pseudo: {}, content: "", hidden: false, lines: 0, order: 0, scroll: "" } as unknown as Kind;
    cascade(q, own, null);
    if (p < 3) {
      const c = q.raw.content;
      if (!c || c === "none" || c === "normal") continue;
      q.content = c.replace(/^["']|["']$/g, "").replace(/attr\(([\w-]+)\)/g, (_, a: string) => k.attrs?.[a] ?? "");
    }
    finish(q);
    if (q.layout !== "none") (k.pseudo as Record<string, Kind>)[PSEUDO[p]] = q;
  }
  return k;
}

/** The lines of its rules, the strongest last: first its own properties ("--x"), then the rest with those filled in. */
function cascade(k: Kind, rules: number[], inline: Record<string, string> | null) {
  const up = k.parent, rtl = k.dir === "rtl";
  let own: Record<string, string> | null = null;
  const lines: [string, string][] = [];
  const take = (p: string, v: string) => {
    if (p.charCodeAt(0) === 45 && p.charCodeAt(1) === 45) (own ??= {})[p] = v;
    else lines.push([p, v]);
  };
  let said = !inline;
  for (const r of rules) {
    if (!said && r >= sheet.strong) {
      for (const p in inline) take(p, inline[p]);
      said = true;
    }
    const b = sheet.blocks[sheet.rules[r][1]];
    for (let i = 0; i < b.length; i += 2) take(b[i], b[i + 1]);
  }
  if (!said) for (const p in inline) take(p, inline[p]);
  const scope: Scope = { own, up: up?.scope ?? null };
  if (own) {
    const done: Record<string, string> = {};
    const mine: Record<string, string> = own;
    for (const p in mine) {
      // "--x: … var(--x) …" asks for the one from outside.
      const v = mine[p];
      done[p] = (v.includes(`var(${p})`) || v.includes(`var(${p},`) ? fill(v, scope.up) : fill(v, scope)) ?? "initial";
    }
    scope.own = done;
  }
  k.scope = own ? scope : (up?.scope ?? scope);
  const raw: Record<string, string> = {};
  for (const [p, v] of lines) {
    const full = fill(v, k.scope);
    if (full === null) continue;
    for (const [name, value] of expand(p, full.trim(), rtl)) {
      const word = value === "inherit" ? "inherit" : value === "initial" ? "initial" : value === "unset" || value === "revert" || value === "revert-layer" ? (DOWN.has(name) ? "inherit" : "initial") : "";
      if (word === "inherit") {
        if (DOWN.has(name)) delete raw[name];
        else if (up?.raw[name] !== undefined) raw[name] = up.raw[name];
        else delete raw[name];
      } else if (word === "initial") {
        if (DOWN.has(name)) raw[name] = START[name] ?? "";
        else delete raw[name];
      } else raw[name] = value;
    }
  }
  k.raw = raw;
}

const KEYWORD: Record<string, string> = { start: "flex-start", end: "flex-end", left: "flex-start", right: "flex-end", normal: "stretch", "self-start": "flex-start", "self-end": "flex-end", "first baseline": "baseline", "last baseline": "baseline", "safe center": "center" };
const align = (v: string | undefined) => (v === undefined || v === "auto" ? undefined : (KEYWORD[v] ?? v));
const unitless = (v: string) => /^[\d.]+$/.test(v) || (/^calc\(/.test(v) && !/[a-z%]/i.test(v.replace(/calc/g, "")));

// The names of the four sides and corners, put together once and not for every element.
const SIDES = ["Top", "Right", "Bottom", "Left"], AT = ["top", "right", "bottom", "left"];
const SIDEWAYS = [["left", "right"], ["right", "left"]] as const, UPRIGHT = [["top", "bottom"], ["bottom", "top"]] as const;
const EDGES = SIDES.map((s) => [`margin${s}`, `padding${s}`, `border${s}Width`, `border${s}Style`, `border${s}Color`] as const);
const ROUNDS = ["TopLeft", "TopRight", "BottomLeft", "BottomRight"].map((s) => `border${s}Radius`);
const EQUAL: [string, string[]][] = [["borderRadius", ROUNDS], ["borderWidth", EDGES.map((e) => e[2])], ["borderColor", EDGES.map((e) => e[4])], ["padding", EDGES.map((e) => e[1])]];

function finish(k: Kind) {
  const { raw, parent: up, env } = k;
  // ── What is handed down ──
  let down = up?.down ?? START;
  for (const n in raw)
    if (DOWN.has(n)) {
      if (down === (up?.down ?? START)) down = { ...down };
      down[n] = raw[n];
    }
  k.em = up?.em ?? 16;
  // A browser's button and a table's head stand in the middle unless the look says otherwise.
  if (raw.textAlign === undefined && (k.tag === "button" || k.tag === "th")) down = { ...down, textAlign: "center" };
  if (raw.fontSize !== undefined) {
    const v = measure(({ small: "13px", medium: "16px", large: "18px", smaller: "0.83em", larger: "1.2em" } as Record<string, string>)[raw.fontSize] ?? raw.fontSize, place(k));
    if (v) k.em = Math.round((v.px + (v.pct * k.em) / 100) * 100) / 100;
    down.fontSize = `${k.em}px`;
  }
  if (raw.lineHeight !== undefined && raw.lineHeight !== "normal" && !unitless(raw.lineHeight)) {
    const v = measure(raw.lineHeight, place(k));
    if (v) down.lineHeight = `${v.px + (v.pct * k.em) / 100}px`;
  }
  if (raw.fontWeight === "bolder" || raw.fontWeight === "bold") down.fontWeight = "700";
  else if (raw.fontWeight === "normal") down.fontWeight = "400";
  k.color = up?.color ?? "#140f26";
  if (raw.color !== undefined) {
    k.color = paint(raw.color, { ...k, color: up?.color ?? "#140f26" }) ?? k.color;
    down.color = k.color;
  }
  if (raw.letterSpacing !== undefined && raw.letterSpacing !== "normal") down.letterSpacing = `${measure(raw.letterSpacing, place(k))?.px ?? 0}px`;
  k.down = down;

  // ── How it stands and how it lays out what is in it ──
  let show = raw.display ?? (k.tag === "" || INLINE.has(k.tag) ? "inline" : INLINE_BLOCK.has(k.tag) ? "inline-block" : k.tag === "svg" || k.tag === "img" ? "inline-block" : "block");
  // A table's parts (./../table.tsx gives the columns their widths).
  if (k.tag === "tr" && raw.display === undefined) show = "flex";
  if (k.attrs && "hidden" in k.attrs && raw.display === undefined) show = "none";
  const fixed = raw.position === "absolute" || raw.position === "fixed";
  const inFlex = up ? up.layout === "row" || up.layout === "col" || up.layout === "grid" : false;
  // A child of a flex box or a grid, or one that floats free, is a box whatever it was.
  if ((inFlex || fixed) && show === "inline") show = "block";
  const inline = show.startsWith("inline");
  k.flow = show === "inline" ? "inline" : inline && !inFlex && !fixed ? "atom" : "block";
  if ((show === "grid" || show === "inline-grid") && raw.gridAutoFlow?.startsWith("column") && !raw.gridTemplateColumns) show = show === "grid" ? "flex" : "inline-flex";
  const wrap = raw.flexDirection ?? "row";
  k.layout = show === "none" || show === "contents" ? (show as Layout) : show === "flex" || show === "inline-flex" ? (wrap.startsWith("column") ? "col" : "row") : show === "grid" || show === "inline-grid" ? "grid" : show === "inline" ? "inline" : "block";
  k.hidden = down.visibility === "hidden" || down.visibility === "collapse";
  k.lines = raw.lines && raw.lines !== "none" && raw.lines !== "unset" ? Number(raw.lines) || 0 : 0;
  if (!k.lines && down.whiteSpace === "nowrap") k.lines = 1;
  k.order = Number(raw.order ?? 0) || 0;
  if (raw.animation && raw.animation !== "none") k.anim = raw.animation;
  if (raw.animationName) k.anim = [raw.animationName, raw.animationDuration, raw.animationTimingFunction, raw.animationDelay, raw.animationIterationCount, raw.animationDirection, raw.animationFillMode].filter(Boolean).join(" ");
  if (raw.transition && raw.transition !== "none") k.transition = raw.transition;
  else if (raw.transitionProperty && raw.transitionProperty !== "none") k.transition = split(raw.transitionProperty, ",").map((p) => `${p.trim()} ${raw.transitionDuration ?? "0s"} ${raw.transitionTimingFunction ?? "ease"} ${raw.transitionDelay ?? "0s"}`).join(", ");

  const box: Style = {};
  const inPoints = (said: unknown, v: Bounded) => (typeof said === "number" ? said : (v.pct * (k.parent?.room ?? env.vw)) / 100);
  const put = (name: string, v: Bounded | null) => {
    if (!v) return;
    if (v.pct && v.px) {
      // "50% - 10px" for a side: the side at 50%, moved by a margin; for a size: worked out from the room as we know it.
      if (/^(top|left|right|bottom)$/.test(name)) {
        box[name] = `${v.pct}%`;
        const m = `margin${name[0].toUpperCase()}${name.slice(1)}`;
        box[m] = ((box[m] as number) || 0) + v.px;
      } else box[name] = Math.max(0, v.px + (v.pct * (k.parent?.room ?? env.vw)) / 100);
    } else box[name] = v.pct ? `${v.pct}%` : round(v.px);
    const big = name === "width" ? "maxWidth" : name === "height" ? "maxHeight" : "", low = name === "width" ? "minWidth" : name === "height" ? "minHeight" : "";
    if (v.most !== undefined) {
      if (big) box[big] = v.most;
      else box[name] = Math.min(v.most, inPoints(box[name], v));
    }
    if (v.least !== undefined) {
      if (low) box[low] = v.least;
      else box[name] = Math.max(v.least, inPoints(box[name], v));
    }
  };

  for (const [margin, padding, wide, how, ink] of EDGES) {
    const m = raw[margin], p = raw[padding], w = raw[wide], st = raw[how];
    if (m !== undefined) {
      if (m === "auto") box[margin] = "auto";
      else put(margin, size(m, k));
    }
    if (p !== undefined) put(padding, size(p, k));
    if (st && st !== "none" && st !== "hidden") {
      const n = w === undefined ? 0 : px(w, k);
      if (n) {
        box[wide] = n;
        box[ink] = paint(raw[ink] ?? "currentcolor", k) ?? k.color;
        if (st !== "solid") box.borderStyle = st === "dotted" ? "dotted" : "dashed";
      }
    }
  }
  if (raw.position && raw.position !== "static" && raw.position !== "sticky") for (const s of AT) if (raw[s] !== undefined) put(s, size(raw[s], k));
  if (raw.position === "sticky") {
    const stick: NonNullable<Kind["stick"]> = {};
    for (const s of AT) if (raw[s] !== undefined && raw[s] !== "auto") stick[s as "top"] = size(raw[s], k)?.px ?? 0;
    if (Object.keys(stick).length) k.stick = stick;
  }
  for (const n of ROUNDS) {
    const v = size(raw[n], k);
    if (v && (v.px || v.pct)) box[n] = v.pct && !v.px ? `${v.pct}%` : Math.min(v.px, 9999);
  }
  // One number for four equal sides: less to send.
  for (const [all, names] of EQUAL) {
    const v = box[names[0]];
    if (v !== undefined && names.every((n) => box[n] === v)) {
      for (const n of names) delete box[n];
      box[all] = v;
    }
  }
  for (const n of ["width", "height", "minWidth", "minHeight", "maxWidth", "maxHeight"] as const) {
    const v = raw[n];
    if (v === undefined || v === "auto" || v === "none") continue;
    if (v === "fit-content" || v === "max-content" || v === "min-content") {
      if (n === "width" && !fixed && !box.alignSelf && up?.layout !== "row") box.alignSelf = "flex-start";
      continue;
    }
    const had = box[n], now = size(v, k), sides = n === "width" ? SIDEWAYS : n === "height" ? UPRIGHT : null;
    // "100% - 34px" of something placed by itself, with one side given: the other side says the same, whatever the room is.
    if (fixed && sides && now?.pct && now.px && now.most === undefined && now.least === undefined) {
      const from = sides.find(([s, o]) => raw[s] !== undefined && raw[s] !== "auto" && (raw[o] === undefined || raw[o] === "auto")), side = from && size(raw[from[0]], k);
      if (side && side.most === undefined && side.least === undefined) {
        put(from[1], { px: -side.px - now.px, pct: 100 - side.pct - now.pct });
        continue;
      }
    }
    put(n, now);
    // "max-width" beside a width that has its own most: the smaller one.
    if (had !== undefined && (n === "maxWidth" || n === "maxHeight") && typeof had === "number" && typeof box[n] === "number") box[n] = Math.min(had, box[n] as number);
  }
  // "height: 100%" in a place of a grid that says no height of its own: a browser makes it as high as its row, and at least as
  // high as what is in it. The phone would take all the height that is left on the page: cards many screens high.
  if (box.height === "100%" && !fixed && up?.cell && up.box.height === undefined && up.layout !== "row" && up.layout !== "grid") {
    delete box.height;
    box.flexGrow = 1;
  }
  if (raw.aspectRatio && raw.aspectRatio !== "auto") {
    const [a, b = "1"] = raw.aspectRatio.replace("auto", "").split("/");
    const ratio = Number(a) / Number(b), wide = box.width, high = box.height;
    // With one side known, the other is said too: in a row that may wrap, only a said height is kept.
    if (typeof wide === "number" && high === undefined) box.height = Math.min(wide, typeof box.maxWidth === "number" ? box.maxWidth : wide) / ratio;
    else if (typeof high === "number" && wide === undefined) box.width = high * ratio;
    else box.aspectRatio = ratio;
    // (The phone finds the height before it holds the width back.)
    if (box.aspectRatio && typeof box.maxWidth === "number" && box.height === undefined) box.maxHeight ??= box.maxWidth / ratio;
  }

  // Its size is only of what is in it: the space inside comes on top (everything else counts it in, as here always).
  if (raw.boxSizing === "content-box") box.boxSizing = "content-box";

  // Where it stands in its parent.
  // What is placed by itself looks for the nearest box that is a place. On the phone every box is one, unless it says it
  // is not: said only by those that something in them has to look past. (Said by all, the phone would go through the whole
  // page again at each small change, and React Native's own check stops the app of a developer.)
  const turns = !!(raw.transform || raw.translate || raw.scale || raw.rotate);
  if (fixed) {
    box.position = "absolute";
    if (AT.some((s) => box[s] !== undefined || box.start !== undefined || box.end !== undefined))
      // (In a style of its own: the phone may have the one it had already, when this part came later.)
      for (let p = k.parent; p?.stands; p = p.parent) if (p.box.position !== "static") p.box = { ...p.box, position: "static" };
  } else {
    k.stands = !turns && (!raw.position || raw.position === "static");
    // Said in so many words: a small window in it is placed by a box further out.
    if (raw.position === "static") box.position = "static";
  }
  if (raw.zIndex && raw.zIndex !== "auto" && (fixed || turns || !k.stands)) box.zIndex = Number(raw.zIndex);
  const row = up?.layout === "row", col = up?.layout === "col";
  // A grid that only runs on ("grid-auto-flow: column") with columns that share the room: each takes the same.
  const share = row && !fixed && up?.raw.gridAutoFlow?.startsWith("column") ? /([\d.]+)fr/.exec(up.raw.gridAutoColumns ?? "") : null;
  if (share) Object.assign(box, { flexGrow: Number(share[1]), flexShrink: 1, flexBasis: 0, minWidth: box.minWidth ?? 0 });
  else if (row || col) {
    const grow = Number(raw.flexGrow ?? 0), basis = size(raw.flexBasis, k);
    if (grow) box.flexGrow = grow;
    // (`flex: 1` in a column that is only as high as what is in it: a browser starts from the height of its content. The phone
    // would start from nothing as soon as it knows a limit, and the part would be gone.)
    const loose = col && raw.flexBasis === "0" && up!.box.height === undefined && !up!.box.flexGrow && !up!.box.minHeight;
    // (The phone works out where a thing starts from once, and keeps it when its look changes: the box of a message that needs a
    // second line stayed as narrow as its edges, one letter on each line. A width it works out again each time.)
    if (row && basis?.pct) box.width = `${basis.pct}%`;
    else if (basis) box.flexBasis = basis.pct ? `${basis.pct}%` : loose ? "auto" : basis.px;
    // A browser never makes a thing in a row smaller than what is in it; React Native would. So a thing with a size of
    // its own keeps it, and in a column only what may scroll or was told it can (min-height: 0) gives way.
    const given = raw.flexShrink !== undefined ? Number(raw.flexShrink) : 1;
    const clips = /hidden|auto|scroll|clip/.test(raw.overflowY ?? "") || /hidden|auto|scroll|clip/.test(raw.overflowX ?? "");
    if (given) box.flexShrink = row ? (typeof box.width === "number" || (typeof box.minWidth === "number" && box.minWidth > 0 && !raw.width && !grow) ? 0 : given) : clips || raw.minHeight === "0" || raw.minHeight === "0px" || basis ? given : 0;
    if (row && box.flexShrink && box.minWidth === undefined && (grow || clips)) box.minWidth = 0;
  }
  const self = align(raw.alignSelf);
  if (self) box.alignSelf = self;
  if (up?.layout === "grid") {
    const j = align(raw.justifySelf) ?? align(up.raw.justifyItems);
    k.cell = { from: 0, span: 1, row: 1, self: j };
    const a = raw.gridColumnStart, b = raw.gridColumnEnd;
    const span = /span\s+(\d+)/.exec(`${a} ${b}`);
    if (span) k.cell.span = Number(span[1]);
    if (a && /^-?\d+$/.test(a)) {
      k.cell.from = Number(a);
      if (b === "-1") k.cell.span = -1;
      else if (b && /^\d+$/.test(b)) k.cell.span = Number(b) - Number(a);
    }
    const r = /span\s+(\d+)/.exec(`${raw.gridRowStart} ${raw.gridRowEnd}`);
    if (r) k.cell.row = Number(r[1]);
    if (/^\d+$/.test(raw.gridRowStart ?? "")) {
      k.cell.at = Number(raw.gridRowStart);
      if (/^\d+$/.test(raw.gridRowEnd ?? "")) k.cell.row = Math.max(1, Number(raw.gridRowEnd) - k.cell.at);
      else if (raw.gridRowEnd === "-1") k.cell.toEnd = true;
    }
    if (raw.gridArea) k.cell.area = raw.gridArea;
    else if (raw.gridRowStart === "1" && raw.gridColumnStart === "1") k.cell.area = "*";
  } else if (up?.layout === "block" && !fixed) {
    if (inline && k.layout !== "inline") {
      const a = up.down.textAlign;
      if (!box.alignSelf) box.alignSelf = a === "center" ? "center" : a === "end" || a === (k.dir === "rtl" ? "left" : "right") ? "flex-end" : "flex-start";
    } else if (box.marginLeft === "auto" && box.marginRight === "auto" && box.width === undefined && !box.alignSelf) box.width = "100%";
  }
  if (up && (up.layout === "block" || col) && box.alignSelf === "flex-start" && box.marginLeft === "auto" && box.marginRight === "auto") delete box.alignSelf;

  if (k.tag === "td" || k.tag === "th") {
    box.flexShrink = 0;
    if (k.layout === "block") {
      box.justifyContent = raw.verticalAlign === "top" ? "flex-start" : raw.verticalAlign === "bottom" ? "flex-end" : "center";
      // (A cell with only words is a Text itself.)
      box.textAlignVertical = raw.verticalAlign === "top" ? "top" : raw.verticalAlign === "bottom" ? "bottom" : "center";
    }
  }

  // How it lays out what is in it.
  if (k.layout === "row" || k.layout === "col") {
    if (wrap !== "column") box.flexDirection = wrap;
    if (raw.flexWrap && raw.flexWrap !== "nowrap") {
      box.flexWrap = raw.flexWrap;
    }
    const items = align(raw.alignItems), content = align(raw.justifyContent);
    if (items && items !== "stretch") box.alignItems = items;
    if (content && content !== "stretch") box.justifyContent = content;
    if (raw.alignContent && raw.alignContent !== "normal") box.alignContent = align(raw.alignContent);
  } else if (k.layout === "grid") {
    k.grid = gridOf(k);
    const items = align(raw.alignItems), across = align(raw.justifyItems);
    if (!k.grid.many && k.grid.tracks.length <= 1) {
      if (across && across !== "stretch") box.alignItems = across;
      const content = align(raw.alignContent) ?? items;
      if (content && content !== "stretch") box.justifyContent = content;
    } else if (items && items !== "stretch") box.alignItems = items;
  } else if (k.layout === "block" && k.tag === "button") box.justifyContent = "center";
  const rg = size(raw.rowGap, k), cg = size(raw.columnGap, k);
  if (rg?.px) box.rowGap = rg.px;
  if (cg?.px) box.columnGap = cg.px;
  // A line of things that may go over to the next line, as wide as they are together: the phone adds them up twice, in
  // another order, and the last one would go over for a hair. This is a part of the room, which is less the second time.
  if (up?.layout === "row" && up.raw.flexWrap === "wrap" && box.position !== "absolute" && MARGINS.every((m) => box[m] === undefined)) box.marginEnd = "0.05%";
  if (box.rowGap !== undefined && box.rowGap === box.columnGap) {
    box.gap = box.rowGap;
    delete box.rowGap;
    delete box.columnGap;
  }

  const ox = raw.overflowX ?? "visible", oy = raw.overflowY ?? "visible";
  const sx = /auto|scroll/.test(ox), sy = /auto|scroll/.test(oy);
  k.scroll = sx && sy ? "xy" : sx ? "x" : sy ? "y" : "";
  if (/hidden|clip/.test(ox) || /hidden|clip/.test(oy)) box.overflow = "hidden";

  // ── How it is painted ──
  const bg = paint(raw.backgroundColor, k);
  if (bg && bg !== "#00000000" && !/^#[0-9a-f]{6}00$/.test(bg)) box.backgroundColor = bg;
  k.skin = dress(raw, box, k.scroll !== "", { colors: (text) => colorsIn(text, k), length: (text) => measure(text, place(k)), snap: (v) => Math.max(1, Math.round(v * env.dots)) / env.dots });
  // What is drawn under its content (skin.tsx) fills this box and not one further up, and stays between its background and
  // its content: the phone puts a box with a place of its own over the plain ones beside it.
  if (k.skin) {
    k.stands = false;
    box.isolation = "isolate";
  }
  if (raw.isolation === "isolate") box.isolation = "isolate";
  if (raw.boxShadow && raw.boxShadow !== "none") shadows(raw.boxShadow, k, box);
  if (raw.outlineStyle && raw.outlineStyle !== "none") {
    const w = px(raw.outlineWidth ?? "3px", k);
    if (w) {
      box.outlineWidth = w;
      box.outlineStyle = raw.outlineStyle === "dashed" || raw.outlineStyle === "dotted" ? raw.outlineStyle : "solid";
      box.outlineColor = paint(raw.outlineColor ?? "currentcolor", k);
      const o = px(raw.outlineOffset, k);
      if (o) box.outlineOffset = o;
    }
  }
  // A cut shape cuts its shadow and its ring away too.
  if (k.skin?.cut) for (const n of ["boxShadow", "outlineWidth", "outlineStyle", "outlineColor", "outlineOffset"]) delete box[n];
  const alpha = raw.opacity === undefined ? 1 : raw.opacity.endsWith("%") ? parseFloat(raw.opacity) / 100 : Number(raw.opacity);
  if (alpha !== 1 && Number.isFinite(alpha)) box.opacity = alpha;
  if (k.hidden) box.opacity = 0;
  else if (up?.hidden && raw.visibility === "visible") delete box.opacity;
  if (down.pointerEvents === "none") box.pointerEvents = "none";
  // (A drawing always says one of the two: react-native-svg stops the whole app when "none" is taken back to nothing.)
  else if (raw.pointerEvents === "auto" || k.tag === "svg") box.pointerEvents = "auto";
  if (raw.filter && raw.filter !== "none") {
    const f = raw.filter.trim();
    if (f) box.filter = colorsIn(f, k);
  }
  if (raw.mixBlendMode && raw.mixBlendMode !== "normal") box.mixBlendMode = raw.mixBlendMode;
  const move = moves(k);
  if (move.length) {
    box.transform = move;
    if (raw.transformOrigin) box.transformOrigin = turnAt(raw.transformOrigin, k);
  }
  // (`auto`: the words said the other way than the box it is in. The boxes inside, such as a button, start there too.)
  if (k.attrs?.dir === "ltr" || k.attrs?.dir === "rtl" || (k.attrs?.dir === "auto" && up && k.dir !== up.dir)) box.direction = k.dir;
  k.box = box;

  // ── The room inside, for sums ──
  const outer = typeof box.width === "number" ? box.width : typeof box.width === "string" ? ((up?.room ?? env.vw) * parseFloat(box.width)) / 100 : (up?.room ?? env.vw) - num(box.marginLeft) - num(box.marginRight);
  const pad = num(box.padding) * 2 + num(box.paddingLeft) + num(box.paddingRight) + num(box.borderWidth) * 2 + num(box.borderLeftWidth) + num(box.borderRightWidth);
  k.room = Math.max(0, Math.min(outer, typeof box.maxWidth === "number" ? box.maxWidth : Infinity) - pad);
  k.boxes = raw.containerName || raw.containerType ? { name: raw.containerName ?? "", width: k.room, up: up?.boxes ?? null } : (up?.boxes ?? null);

  // ── Its letters ──
  const before = up?.text;
  const word: Style = {};
  // Nothing about letters is said here: they are its parent's.
  if (up && down === up.down && k.em === up.em && k.dir === up.dir && !k.attrs?.dir && !raw.textDecorationLine && !up.raw.textDecorationLine) k.text = up.text;
  else {
    k.text = letters(k);
    for (const n in k.text) if (!before || before[n] !== k.text[n]) word[n] = k.text[n];
  }
  delete word.textAlign;
  if (box.backgroundColor) word.backgroundColor = box.backgroundColor;
  k.word = word;
}
const MARGINS = ["margin", "marginLeft", "marginRight", "marginHorizontal", "marginStart", "marginEnd"];
/** What a step of a movement ("50% { opacity: 0 }") says, on this element. */
const MOVED = ["opacity", "transform", "width", "height", "maxHeight", "left", "right", "top", "bottom", "backgroundColor", "borderRadius"];
export function frameOf(k: Kind, lines: string[]): Style {
  const raw = { ...k.raw }, said = new Set<string>();
  const own: Record<string, string> = {};
  for (let i = 0; i < lines.length; i += 2) if (lines[i].startsWith("--")) own[lines[i]] = fill(lines[i + 1], k.scope) ?? "initial";
  const scope: Scope = Object.keys(own).length ? { own, up: k.scope } : k.scope;
  for (let i = 0; i < lines.length; i += 2) {
    if (lines[i].startsWith("--") || lines[i].startsWith("animation")) continue;
    const v = fill(lines[i + 1], scope);
    if (v === null) continue;
    for (const [n, x] of expand(lines[i], v, k.dir === "rtl")) {
      raw[n] = x;
      said.add(/^(translate|scale|rotate)$/.test(n) ? "transform" : n);
    }
  }
  const step = { ...k, raw, scope } as Kind;
  finish(step);
  const out: Style = {};
  for (const n of MOVED) if (said.has(n) || (n === "borderRadius" && said.has("borderTopLeftRadius"))) out[n] = step.box[n] ?? (n === "opacity" ? 1 : n === "transform" ? [] : k.box[n]);
  for (const n in out) if (out[n] === undefined) delete out[n];
  return out;
}

const num = (v: unknown) => (typeof v === "number" ? v : 0);
const round = (v: number) => Math.round(v * 100) / 100;

/** The phone's letters come in whole hundreds. */
const weight = (w: string) => (/^\d+$/.test(w) ? String(Math.min(900, Math.max(100, Math.round(Number(w) / 100) * 100))) : w);

function letters(k: Kind): Style {
  const d = k.down, out: Style = {
    // (Android has a tall, narrow letter of its own, for the big numbers of a dashboard.)
    fontFamily: /mono/i.test(d.fontFamily) && !/readex/i.test(d.fontFamily) ? "monospace" : /^"?Bahnschrift/.test(d.fontFamily) ? "sans-serif-condensed" : "Readex Pro",
    fontSize: k.em,
    fontWeight: weight(d.fontWeight),
    color: k.color,
    includeFontPadding: false,
  };
  const lh = d.lineHeight;
  if (lh && lh !== "normal") out.lineHeight = round(lh.endsWith("px") ? parseFloat(lh) : (measure(lh, place(k))?.px ?? 1.5) * k.em);
  const ls = parseFloat(d.letterSpacing);
  if (ls) out.letterSpacing = round(ls);
  // Words that are there only for who listens (`font-size: 0`): the phone wants some size.
  if (!(k.em > 0)) {
    out.fontSize = out.lineHeight = 0.1;
    delete out.letterSpacing;
  }
  if (d.fontStyle === "italic") out.fontStyle = "italic";
  if (d.textTransform && d.textTransform !== "none") out.textTransform = d.textTransform;
  if (/tabular/.test(d.fontVariantNumeric ?? "")) out.fontVariant = ["tabular-nums"];
  const rtl = k.dir === "rtl", a = d.textAlign, asked = a === "end" || a === (rtl ? "left" : "right");
  // In a grid it may ask for one end of its column (`justify-self`), and that is the column's: an Arabic title stands beside
  // its dot also in an English page.
  const self = k.cell?.self, turned = !!k.parent && k.parent.dir !== k.dir;
  const ends = k.box.width === undefined && (self === "flex-start" || self === "flex-end") ? (self === "flex-end") !== turned : asked;
  // On Android a Text in a right-to-left box reads "right" as "the end": the start is left unsaid. (Its box always goes the
  // way that its words do: `box.direction`.)
  if (a === "center" || a === "justify") out.textAlign = a;
  else if (ends) out.textAlign = "right";
  const line = k.raw.textDecorationLine;
  if (line && line !== "none") {
    out.textDecorationLine = line;
    const c = paint(k.raw.textDecorationColor, k);
    if (c) out.textDecorationColor = c;
    if (k.raw.textDecorationStyle) out.textDecorationStyle = k.raw.textDecorationStyle;
  }
  if (d.textShadow && d.textShadow !== "none") {
    const s = shadow(split(d.textShadow, ",")[0], k);
    if (s) {
      out.textShadowColor = s.color;
      out.textShadowOffset = { width: s.offsetX, height: s.offsetY };
      out.textShadowRadius = Number(s.blurRadius) * blurBy;
    }
  }
  if (d.userSelect === "text" || d.userSelect === "all") out.userSelect = "text";
  return out;
}

function shadow(text: string, k: Kind) {
  let inset = false, color = k.color;
  const n: number[] = [];
  for (const w of split(text.trim(), " ")) {
    if (w === "inset") inset = true;
    else if (w) {
      const v = /^[-+.\d]|^calc|^min|^max/.test(w) ? measure(w, place(k)) : null;
      if (v) n.push(v.px);
      else color = paint(w, k) ?? color;
    }
  }
  return n.length < 2 ? null : { offsetX: n[0], offsetY: n[1], blurRadius: n[2] ?? 0, spreadDistance: n[3] ?? 0, color, inset };
}
function shadows(text: string, k: Kind, box: Style) {
  const all = split(text, ",").map((s) => shadow(s, k)).filter((s) => s !== null && !/^#[0-9a-f]{6}00$/.test(s.color) && !!(s.offsetX || s.offsetY || s.blurRadius || s.spreadDistance)) as NonNullable<ReturnType<typeof shadow>>[];
  const left = all.filter((s) => {
    const line = !s.offsetX && !s.offsetY && !s.blurRadius && s.spreadDistance > 0;
    if (!line) return true;
    // A line drawn as a shadow: as a border (inside) or an outline (outside) it costs the phone much less.
    if (s.inset && box.borderWidth === undefined && box.borderTopWidth === undefined && box.borderBottomWidth === undefined && box.borderLeftWidth === undefined && box.borderRightWidth === undefined && box.outlineWidth === undefined && !(k.raw.outlineStyle && k.raw.outlineStyle !== "none")) {
      box.outlineWidth = s.spreadDistance;
      box.outlineOffset = -s.spreadDistance;
      box.outlineColor = s.color;
      box.outlineStyle = "solid";
      return false;
    }
    if (!s.inset && box.outlineWidth === undefined && !(k.raw.outlineStyle && k.raw.outlineStyle !== "none")) {
      box.outlineWidth = s.spreadDistance;
      box.outlineColor = s.color;
      box.outlineStyle = "solid";
      return false;
    }
    return true;
  });
  if (left.length) box.boxShadow = left;
}

/** Every colour in a longer value (a gradient, a filter) as a plain one. */
function colorsIn(text: string, k: Kind): string {
  let out = "", at = 0;
  const re = /(color-mix|rgba?|hsla?|oklch|oklab)\(|\bcurrentcolor\b|\btransparent\b/gi;
  for (let m = re.exec(text); m; m = re.exec(text)) {
    let end = m.index + m[0].length;
    if (m[0].endsWith("(")) for (let open = 1; open && end < text.length; end++) open += text[end] === "(" ? 1 : text[end] === ")" ? -1 : 0;
    out += text.slice(at, m.index) + (paint(text.slice(m.index, end), k) ?? "#00000000");
    at = re.lastIndex = end;
  }
  out += text.slice(at);
  return out.replace(/calc\([^()]*(?:\([^()]*\)[^()]*)*\)|(?<![\w.#-])-?[\d.]+rem\b/g, (c) => {
    const v = measure(c, place(k));
    return !v ? c : v.pct && !v.px ? `${v.pct}%` : `${round(v.px + (v.pct * k.room) / 100)}px`;
  });
}

/** transform, translate, rotate and scale as React Native's list. */
function moves(k: Kind): Record<string, unknown>[] {
  const { raw } = k, out: Record<string, unknown>[] = [];
  const len = (t: string) => {
    const v = measure(t, place(k));
    if (!v) return 0;
    if (v.pct && v.px) return `${v.pct}%`;
    return v.pct ? `${v.pct}%` : round(v.px);
  };
  const add = (key: string, t: string) => {
    const v = measure(t, place(k));
    // "-50% + 4px": two steps.
    if (v?.pct && v.px) out.push({ [key]: `${v.pct}%` }, { [key]: round(v.px) });
    else {
      const l = len(t);
      if (l) out.push({ [key]: l });
    }
  };
  if (raw.translate && raw.translate !== "none") {
    const [x, y] = split(raw.translate, " ").filter(Boolean);
    add("translateX", x);
    if (y) add("translateY", y);
  }
  if (raw.rotate && raw.rotate !== "none") out.push({ rotate: angle(raw.rotate) });
  if (raw.scale && raw.scale !== "none") {
    const [x = 1, y = x] = split(raw.scale, " ").filter(Boolean).map((s) => {
      if (!s.startsWith("calc")) return s.endsWith("%") ? parseFloat(s) / 100 : Number(s);
      const m = measure(s, place(k));
      return m ? (m.pct ? m.pct / 100 : (m.px ?? 1)) : 1;
    });
    if (x === y) x !== 1 && out.push({ scale: x });
    else out.push({ scaleX: x }, { scaleY: y });
  }
  if (raw.transform && raw.transform !== "none") {
    const re = /([a-z0-9]+)\(((?:[^()]|\([^()]*(?:\([^()]*(?:\([^()]*\)[^()]*)*\)[^()]*)*\))*)\)/gi;
    for (let m = re.exec(raw.transform); m; m = re.exec(raw.transform)) {
      const a = split(m[2], ",").map((s) => s.trim());
      const n = (s: string) => measure(s, place(k))?.px ?? 1;
      switch (m[1]) {
        case "translate":
        case "translate3d":
          add("translateX", a[0]);
          if (a[1]) add("translateY", a[1]);
          break;
        case "translateX":
        case "translateY":
          add(m[1], a[0]);
          break;
        case "scale":
          if (a[1] && a[1] !== a[0]) out.push({ scaleX: n(a[0]) }, { scaleY: n(a[1]) });
          else out.push({ scale: n(a[0]) });
          break;
        case "scaleX":
        case "scaleY":
          out.push({ [m[1]]: n(a[0]) });
          break;
        case "rotate":
        case "rotateZ":
          out.push({ rotate: angle(a[0]) });
          break;
        case "rotateX":
        case "rotateY":
        case "skewX":
        case "skewY":
          out.push({ [m[1]]: angle(a[0]) });
          break;
        case "perspective":
          out.unshift({ perspective: n(a[0]) });
      }
    }
  }
  return out;
}
const angle = (t: string) => {
  const v = parseFloat(/calc/.test(t) ? String(measure(t, { em: 16, vw: 0, vh: 0, box: 0, safe: { top: 0, bottom: 0, left: 0, right: 0 } })?.px ?? 0) : t);
  return /turn/.test(t) ? `${v * 360}deg` : /rad$/.test(t) ? `${v}rad` : `${v}deg`;
};

function gridOf(k: Kind): Grid {
  const { raw } = k;
  const g: Grid = { tracks: [], row: size(raw.rowGap, k)?.px ?? 0, col: size(raw.columnGap, k)?.px ?? 0 };
  const track = (t: string): Track => {
    const m = /^minmax\((.*)\)$/s.exec(t);
    if (m) {
      const [a, b] = split(m[1], ",").map((s) => s.trim());
      const least = size(a, k)?.px || undefined;
      const t2 = track(b);
      return t2.px !== undefined ? { fr: undefined, auto: true, most: t2.px, least } : { ...t2, least };
    }
    if (t.endsWith("fr")) return { fr: Number(t.slice(0, -2)) };
    const v = size(t, k);
    if (v) return v.pct ? { pct: v.pct } : { px: v.px };
    return { auto: true };
  };
  const text = raw.gridTemplateColumns, high = raw.gridTemplateRows;
  if (high && /\d(px|rem|em)/.test(high))
    g.rows = split(high, " ").filter(Boolean).flatMap((part) => {
      const m = /^repeat\((\d+),(.*)\)$/s.exec(part), one = split((m ? m[2] : part).trim(), " ").filter(Boolean).map((t) => (/^[\d.]+(px|rem|em)$/.test(t) ? size(t, k)?.px : undefined));
      return m ? Array.from({ length: Number(m[1]) }, () => one).flat() : one;
    });
  if (raw.gridTemplateAreas) {
    const rows = [...raw.gridTemplateAreas.matchAll(/"([^"]+)"/g)].map((m) => m[1].trim().split(/\s+/));
    g.areas = {};
    rows.forEach((r, i) => r.forEach((name, j) => {
      const a = g.areas![name];
      if (a) a.cols = Math.max(a.cols, j - a.col + 1);
      else g.areas![name] = { col: j, cols: 1, row: i };
    }));
  }
  if (!text || text === "none") {
    if (raw.gridAutoFlow?.includes("column")) g.tracks = [{ auto: true }, { auto: true }];
    return g;
  }
  for (const part of split(text, " ").filter(Boolean)) {
    const m = /^repeat\((.*)\)$/s.exec(part);
    if (!m) {
      if (part[0] !== "[") g.tracks.push(track(part));
      continue;
    }
    const cut = split(m[1], ","), many = cut[0].trim(), rest = split(cut.slice(1).join(",").trim(), " ").filter(Boolean).map(track);
    if (/auto-fi(t|ll)/.test(many)) g.many = { least: rest[0].least ?? rest[0].px ?? 120, fit: many === "auto-fit" };
    else for (let i = 0; i < Number(many); i++) g.tracks.push(...rest);
  }
  return g;
}
