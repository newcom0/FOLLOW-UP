// From an element as the website writes it (`<li className="…" data-late>`) to its kind (css/compute.ts), kept in its
// parent's table: the same words in the same place are worked out once.
import { makeKind, theSheet, useSheet, type Env, type Kind } from "./css/compute";
import type { Sheet } from "./css/compute";
import { setBlurBy } from "./css/value";
import sheet from "./sheet.json";
import { BLUR } from "@/shared/theme/blur";

useSheet(sheet as unknown as Sheet);
setBlurBy(BLUR);

export type Props = Record<string, unknown> & { className?: string; children?: unknown; style?: Record<string, unknown> };
const NONE: readonly string[] = [];
const lists = new Map<string, readonly string[]>();
export function wordsOf(className: unknown): readonly string[] {
  if (!className || typeof className !== "string") return NONE;
  let w = lists.get(className);
  if (!w) lists.set(className, (w = className.split(/\s+/).filter(Boolean)));
  return w;
}

/** Attributes that the styles ask about, by the name React uses for them. */
const RENAMED: Record<string, string> = { htmlFor: "for", className: "class", autoFocus: "autofocus", readOnly: "readonly" };
const asked = theSheet().attrs;

export interface Extra {
  states?: readonly string[];
  at?: number;
  last?: boolean;
  before?: readonly Kind[];
  dir?: string;
}
const NO: Extra = {};

/** The kind of the element `tag` with these props inside `parent`. */
export function kindOf(parent: Kind, tag: string, props: Props, extra: Extra = NO): Kind {
  let key = props.className ? `${tag}.${props.className}` : tag;
  let attrs: Record<string, string> | null = null;
  for (const name in props) {
    // Only what the styles ask about; nearly every element stops at the first letter here.
    const own = RENAMED[name] ?? name;
    const how = asked[own];
    if (how === undefined || own === "class") continue;
    const v = props[name];
    if (v === undefined || v === null || (v === false && !own.startsWith("aria-") && !own.startsWith("data-"))) continue;
    if (typeof v === "function" || typeof v === "object") continue;
    const text = v === true && !own.startsWith("aria-") && !own.startsWith("data-") ? "" : String(v);
    (attrs ??= {})[own] = text;
    key += how ? `[${own}=${text}` : `[${own}`;
  }
  const { states, at, last, before } = extra;
  if (states?.length) key += `:${states.join(":")}`;
  if (at) key += last ? `#${at}!` : `#${at}`;
  if (before?.length) for (const b of before) key += `<${b.key}`;
  const dir = props.dir === "ltr" || props.dir === "rtl" ? props.dir : extra.dir;
  const lang = props.lang as string | undefined;
  if (dir) key += dir === "rtl" ? "~r" : "~l";
  if (lang) key += `~${lang}`;
  let inline: Record<string, string> | null = null;
  const style = props.style;
  if (style)
    for (const name in style) {
      const v = style[name];
      if (v === undefined || v === null || v === false || v === "") continue;
      const p = name[0] === "-" ? name : dashed(name);
      const text = typeof v === "number" && v && name[0] !== "-" && !BARE.has(name) ? `${v}px` : String(v);
      (inline ??= {})[p] = text;
      key += `;${p}:${text}`;
    }
  let kind = parent.kids.get(key);
  if (kind) return kind;
  if (parent.kids.size > 600) for (const old of [...parent.kids.keys()].slice(0, 300)) parent.kids.delete(old);
  const list = before as Kind[] | undefined;
  kind = makeKind(parent, parent.env, { key, tag, id: props.id as string | undefined, classes: wordsOf(props.className), attrs, states: states ?? NONE, at: at ?? 0, of: at ? (last ? at : at + 100) : 0, before: list, inline, dir, lang });
  parent.kids.set(key, kind);
  return kind;
}
const names = new Map<string, string>();
function dashed(name: string) {
  let d = names.get(name);
  if (!d) names.set(name, (d = name.replace(/^(Webkit|Moz|ms)/, "-$1").replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`).toLowerCase()));
  return d;
}
/** Styles whose numbers are only numbers. */
const BARE = new Set("opacity zIndex fontWeight lineHeight flex flexGrow flexShrink order scale zoom gridColumn gridRow gridColumnStart gridColumnEnd gridRowStart gridRowEnd aspectRatio fillOpacity strokeOpacity strokeWidth strokeDashoffset strokeDasharray animationIterationCount WebkitLineClamp columnCount".split(" "));

/** What stands on <html>: the design, the theme, the language. */
export interface Page {
  attrs: Record<string, string>;
  classes: readonly string[];
  /** What is written on <html> itself (`style.setProperty`). */
  vars?: Record<string, string>;
  dir: "rtl" | "ltr";
  lang: string;
}
const pages = new Map<string, Kind>();
/** The kind of <body>, for a page dressed like this on a phone like this. The last few stay (the theme before this one). */
export function bodyKind(page: Page, env: Env): Kind {
  const key = JSON.stringify([page, env]);
  let body = pages.get(key);
  if (body) return body;
  const html = makeKind(null, env, { key: "html", tag: "html", classes: page.classes, attrs: page.attrs, states: [], inline: page.vars, dir: page.dir, lang: page.lang, at: 1, of: 1 });
  // The app's page is as tall as the screen and its parts share that; what scrolls is a part of it.
  body = makeKind(html, env, { key: "body", tag: "body", classes: ["flex", "flex-col", "antialiased"], attrs: null, states: [], at: 1, of: 1 });
  if (pages.size > 5) pages.delete(pages.keys().next().value!);
  pages.set(key, body);
  return body;
}

const marked = new WeakMap<Kind, Map<string, Kind>>();
/** The same place on a page whose <html> has these marks too: what stands on one screen only ("data-chat"). */
export function markedKind(kind: Kind, attrs: Record<string, string>, key = JSON.stringify(attrs)): Kind {
  let of = marked.get(kind);
  if (!of) marked.set(kind, (of = new Map()));
  let k = of.get(key);
  if (k) return k;
  const { parent, env, tag, id, classes, states, at, before, dir, lang } = kind;
  k = makeKind(parent && markedKind(parent, attrs, key), env, { key: kind.key, tag, id, classes, attrs: parent ? kind.attrs : { ...kind.attrs, ...attrs }, states, at, of: kind.of, before: before as readonly Kind[] | null, dir, lang });
  of.set(key, k);
  return k;
}

/** Does the look of such an element ask where it stands among its brothers, or which ones come before it? */
export function asksPlace(tag: string, props: Props, parent: Kind): number {
  const { place, before, kids } = theSheet();
  let need = 0;
  if (place.t[tag]) need |= 1;
  if (before.t[tag]) need |= 2;
  for (const w of wordsOf(props.className)) {
    if (place.c[w]) need |= 1;
    if (before.c[w]) need |= 2;
  }
  for (const w of parent.classes) if (kids[w]) need |= kids[w];
  return need;
}
export type { Kind };
