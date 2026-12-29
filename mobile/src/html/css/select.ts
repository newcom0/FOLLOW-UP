// CSS selectors: read once by scripts/make-styles.mjs (and by element.closest()), asked on the phone for each new kind of
// element. A selector is kept from its right end to its left, as a browser reads it.

export interface Compound {
  /** Tag, id, classes. */
  t?: string;
  i?: string;
  c?: string[];
  /** Attributes: name, how, value ("" how = it is there). */
  a?: [name: string, how: string, value: string][];
  /** :not(…), :is(…) / :where(…): lists of whole selectors. */
  not?: Selector[];
  is?: Selector[][];
  /** Where it stands among its brothers: ["first"], ["last"], ["nth", a, b], ["nth-last", a, b]; "type" ones count their own tag. */
  n?: [kind: string, a: number, b: number][];
  /** checked, disabled, focus, empty, has(…)… */
  s?: string[];
  dir?: string;
  lang?: string;
}
/** [compound, " " | ">" | "+" | "~", compound, …] from the right. */
export type Selector = (Compound | string)[];

/** What a selector is asked about. */
export interface Subject {
  tag: string;
  id: string;
  classes: readonly string[];
  attrs: Readonly<Record<string, string>> | null;
  states: readonly string[];
  parent: Subject | null;
  dir: string;
  lang: string;
  /** Its place among its brothers, from 1; 0: nobody counted. */
  at: number;
  of: number;
  /** The brothers before it, the nearest last. */
  before: readonly Subject[] | null;
  /** The page it stands on (<html>), which remembers what was asked about it. */
  top?: Subject;
  knows?: Map<Compound, boolean>;
}

const LEGACY = new Set(["before", "after", "first-line", "first-letter"]);
/** `pseudo`: the part of an element it is about ("before", "after", "placeholder"). null: not for a phone (a mouse over it…). */
export function readSelector(text: string): { sel: Selector; pseudo: string; weight: number } | null {
  let at = 0, weight = 0, pseudo = "", never = false;
  const name = () => {
    let out = "";
    while (at < text.length) {
      const ch = text[at];
      if (ch === "\\") {
        const hex = /^[0-9a-f]{1,6}\s?/i.exec(text.slice(at + 1));
        if (hex) {
          out += String.fromCodePoint(parseInt(hex[0], 16));
          at += 1 + hex[0].length;
        } else {
          out += text[at + 1];
          at += 2;
        }
      } else if (/[\w-]/.test(ch) || ch > "\u007f") {
        out += ch;
        at++;
      } else break;
    }
    return out;
  };
  /** What stands in brackets, from its "(" on. */
  const inside = () => {
    let depth = 0;
    const from = at + 1;
    for (; at < text.length; at++) {
      if (text[at] === "\\") at++;
      else if (text[at] === "(") depth++;
      else if (text[at] === ")" && --depth === 0) break;
    }
    return text.slice(from, at++).trim();
  };
  const list = (inner: string) => split(inner, ",").map((s) => readSelector(s.trim()));
  const compound = (): Compound => {
    const c: Compound = {};
    for (;;) {
      const ch = text[at];
      if (ch === "*") at++;
      else if (ch === ".") {
        at++;
        (c.c ??= []).push(name());
        weight += 1000;
      } else if (ch === "#") {
        at++;
        c.i = name();
        weight += 1_000_000;
      } else if (ch === "[") {
        const end = text.indexOf("]", at);
        const m = /^\s*([\w-]+)\s*(?:([~|^$*]?=)\s*(?:"([^"]*)"|'([^']*)'|([^\s"']+))\s*i?)?\s*$/.exec(text.slice(at + 1, end));
        if (!m) return (never = true), c;
        (c.a ??= []).push([m[1], m[2] ?? "", m[3] ?? m[4] ?? m[5] ?? ""]);
        weight += 1000;
        at = end + 1;
      } else if (ch === ":") {
        at++;
        const double = text[at] === ":";
        if (double) at++;
        const what = name(), arg = text[at] === "(" ? inside() : null;
        if (double || LEGACY.has(what)) {
          if (what === "before" || what === "after" || what === "placeholder") (pseudo = what), (weight += 1);
          else never = true;
        } else if (what === "not") {
          const all = list(arg!).filter((x) => x !== null);
          if (all.length) (c.not ??= []).push(...all.map((x) => x.sel));
          weight += Math.max(0, ...all.map((x) => x.weight));
        } else if (what === "is" || what === "where" || what === "matches") {
          const all = list(arg!).filter((x) => x !== null);
          if (!all.length) never = true;
          else (c.is ??= []).push(all.map((x) => x.sel));
          if (what !== "where") weight += Math.max(0, ...all.map((x) => x.weight));
          pseudo ||= all[0]?.pseudo ?? "";
        } else if (what === "root") (c.t = "html"), (weight += 1000);
        else if (what === "host") never = true;
        else if (what === "dir") (c.dir = arg!), (weight += 1000);
        else if (what === "lang") (c.lang = arg!.replace(/["']/g, "")), (weight += 1000);
        else if (/^(first|last|only|nth|nth-last)-(child|of-type)$/.test(what)) {
          const kind = what.replace("-child", "").replace("-of-type", "/type"), [a, b] = arg ? steps(arg) : [0, 0];
          (c.n ??= []).push([kind, a, b]);
          weight += 1000;
        } else if (what === "has") (c.s ??= []).push(`has(${arg!.replace(/\s+/g, " ")})`), (weight += Math.max(0, ...list(arg!.replace(/^\s*[>+~]\s*/, "")).map((x) => x?.weight ?? 0)));
        else if (/^(checked|disabled|focus|focus-within|empty|open|placeholder-shown|active|indeterminate|required|invalid|enabled|read-only)$/.test(what)) (c.s ??= []).push(what), (weight += 1000);
        // A mouse over it, the ring for the keyboard, a browser's own parts.
        else never = true;
      } else if (ch !== undefined && (/[\w-\\]/.test(ch) || ch > "\u007f")) {
        c.t = name().toLowerCase();
        weight += 1;
      } else return c;
    }
  };
  const parts: (Compound | string)[] = [];
  while (/\s/.test(text[at] ?? "")) at++;
  if (/[>+~]/.test(text[at] ?? "")) return null;
  while (at < text.length) {
    const from = at;
    parts.push(compound());
    if (never) return null;
    const m = /^\s*([>+~])\s*|^\s+/.exec(text.slice(at));
    if (!m) {
      if (at === from || at < text.length) return at < text.length ? null : { sel: parts.reverse(), pseudo, weight };
      break;
    }
    at += m[0].length;
    if (at < text.length) parts.push(m[1] ?? " ");
  }
  return { sel: parts.reverse(), pseudo, weight };
}

/** "2n+1", "odd", "3" → [a, b]. */
function steps(text: string): [number, number] {
  const t = text.replace(/\s+/g, "").toLowerCase();
  if (t === "odd") return [2, 1];
  if (t === "even") return [2, 0];
  const m = /^([+-]?\d*)n([+-]\d+)?$/.exec(t);
  if (!m) return [0, Number(t)];
  return [m[1] === "" || m[1] === "+" ? 1 : m[1] === "-" ? -1 : Number(m[1]), Number(m[2] ?? 0)];
}

/** Splits at `by`, not inside brackets or quotes. */
export function split(text: string, by: string): string[] {
  const out: string[] = [];
  let depth = 0, from = 0, quote = "";
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (quote) {
      if (ch === quote) quote = "";
    } else if (ch === "\\") i++;
    else if (ch === '"' || ch === "'") quote = ch;
    else if (ch === "(" || ch === "[") depth++;
    else if (ch === ")" || ch === "]") depth--;
    else if (!depth && (ch === by || (by === " " && /\s/.test(ch)))) {
      if (by !== " " || i > from) out.push(text.slice(from, i));
      from = i + 1;
    }
  }
  if (by !== " " || from < text.length) out.push(text.slice(from));
  return out;
}

const nth = (at: number, a: number, b: number) => (a === 0 ? at === b : (at - b) / a >= 0 && (at - b) % a === 0);

export function matchesOne(c: Compound, el: Subject): boolean {
  if (c.t !== undefined && c.t !== el.tag) return false;
  if (c.c) for (const name of c.c) if (!el.classes.includes(name)) return false;
  if (c.i !== undefined && c.i !== el.id) return false;
  if (c.a)
    for (const [name, how, value] of c.a) {
      const own = name === "class" ? el.classes.join(" ") : name === "dir" ? (el.attrs?.dir ?? (el.tag === "html" ? el.dir : undefined)) : name === "lang" ? (el.attrs?.lang ?? (el.tag === "html" ? el.lang : undefined)) : el.attrs?.[name];
      if (own === undefined) return false;
      if (how === "=" ? own !== value : how === "~=" ? !own.split(" ").includes(value) : how === "^=" ? !own.startsWith(value) : how === "$=" ? !own.endsWith(value) : how === "*=" ? !own.includes(value) : how === "|=" ? own !== value && !own.startsWith(value + "-") : false) return false;
    }
  if (c.dir !== undefined && c.dir !== el.dir) return false;
  if (c.lang !== undefined && c.lang !== el.lang) return false;
  if (c.s)
    for (const s of c.s) {
      if (s === "enabled") {
        if (el.states.includes("disabled")) return false;
      } else if (!el.states.includes(s)) return false;
    }
  if (c.n)
    for (const [kind, a, b] of c.n) {
      if (!el.at) return false;
      const left = el.of - el.at + 1;
      if (kind === "first" || kind === "first/type" ? el.at !== 1 : kind === "last" || kind === "last/type" ? left !== 1 : kind === "only" ? el.of !== 1 : kind.startsWith("nth-last") ? !nth(left, a, b) : !nth(el.at, a, b)) return false;
    }
  if (c.is) for (const any of c.is) if (!any.some((s) => matches(s, el))) return false;
  if (c.not) for (const s of c.not) if (matches(s, el)) return false;
  return true;
}

export function matches(sel: Selector, el: Subject, from = 0): boolean {
  return matchesOne(sel[from] as Compound, el) && (from + 1 >= sel.length || around(sel, el, from));
}
/** The rest of the selector: about its parents, or its brothers. */
export function around(sel: Selector, el: Subject, from = 0): boolean {
  const how = sel[from + 1], next = from + 2;
  if (how === ">") return !!el.parent && matches(sel, el.parent, next);
  if (how === " ") {
    const last = next + 1 === sel.length ? (sel[next] as Compound) : null;
    // "html[data-look=…] …": the page itself, asked once for all that stand on it.
    if (last?.t === "html" && el.top) {
      if (el === el.top) return false;
      const knows = (el.top.knows ??= new Map());
      let yes = knows.get(last);
      if (yes === undefined) knows.set(last, (yes = matchesOne(last, el.top)));
      return yes;
    }
    for (let up = el.parent; up; up = up.parent) if (matches(sel, up, next)) return true;
    return false;
  }
  if (!el.before?.length) return false;
  if (how === "+") return matches(sel, el.before[el.before.length - 1], next);
  return el.before.some((b) => matches(sel, b, next));
}
