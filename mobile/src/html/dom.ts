// What the website's code asks of an element that React Native's elements don't have: closest(), matches(),
// querySelector(), dataset, scrollIntoView()… (They have the rest: getBoundingClientRect, parentElement, children,
// contains, offsetTop, focus.) `ready(el)` is called once with the first element on the screen (./page.tsx).
import { TextInput } from "react-native";
import type { Subject } from "./css/select";
import { matches, readSelector, split, type Selector } from "./css/select";
import { click, controlOf, lookOf, propsOf, tagOf, type El } from "./events";
import { fill } from "./css/value";
import { kindOf, wordsOf, type Kind, type Props } from "./kinds";
import { submit } from "./controls";

const lists = new Map<string, Selector[]>();
const listOf = (text: string) => {
  let l = lists.get(text);
  if (!l) lists.set(text, (l = split(text, ",").map((s) => readSelector(s.trim())?.sel).filter((s) => !!s) as Selector[]));
  return l;
};
const attrName = (n: string) => (n === "htmlFor" ? "for" : n === "className" ? "class" : n.toLowerCase());
function attrsOf(props: Props): Record<string, string> {
  const out: Record<string, string> = {};
  for (const n in props) {
    const v = props[n];
    if (v === undefined || v === null || typeof v === "object" || typeof v === "function") continue;
    if (v === false && !/^(aria|data)-/.test(n)) continue;
    out[attrName(n)] = v === true && !/^(aria|data)-/.test(n) ? "" : String(v);
  }
  return out;
}
/** The element as the selectors see it. */
function subject(el: El | null): Subject | null {
  if (!el) return null;
  const tag = tagOf(el);
  if (!tag) return subject(el.parentElement as El | null);
  const props = propsOf(el)!, states: string[] = [];
  if (props.disabled) states.push("disabled");
  if (props.checked) states.push("checked");
  let up: Subject | null | undefined;
  return {
    tag, id: (props.id as string) ?? "", classes: wordsOf(props.className), attrs: attrsOf(props), states, dir: document.documentElement.dir, lang: document.documentElement.lang, at: 0, of: 0, before: null,
    get parent() {
      return up === undefined ? (up = subject(el.parentElement as El | null)) : up;
    },
  };
}
const is = (el: El, text: string) => {
  const s = tagOf(el) ? subject(el) : null;
  return !!s && listOf(text).some((sel) => matches(sel, s));
};
function* inside(el: { children: Iterable<Element> }): Generator<El> {
  for (const c of el.children) {
    if (tagOf(c)) yield c as El;
    yield* inside(c as unknown as { children: Iterable<Element> });
  }
}
const find = (el: { children: Iterable<Element> }, text: string) => {
  for (const c of inside(el)) if (is(c, text)) return c;
  return null;
};

type Write = (name: string, value: string | null) => void;
interface Scroller {
  scrollTo(to: { x?: number; y?: number; animated?: boolean }): void;
}
/** The ScrollView whose element this is (it answers to scrollTo itself). */
const scrollerOf = (el: El): Scroller | null => {
  const r = el as unknown as { getScrollResponder?: () => Scroller | null; scrollTo?: unknown };
  return r.getScrollResponder?.() ?? null;
};
/** While a page hears that a list has moved, it reads the sizes of that moment: the phone may already have others. */
let moving: { el: unknown; scrollTop: number; scrollHeight: number; clientHeight: number } | null = null;
export function whileMoving(at: NonNullable<typeof moving>, run: () => void) {
  moving = at;
  try {
    run();
  } finally {
    moving = null;
  }
}
/** It is told that the code sends it so far down (./at-end.ts). */
const sentTo = (el: El, y: number, smooth: boolean) => (controlOf(el)?.sent as ((y: number, smooth: boolean) => void) | undefined)?.(y, smooth);
/** What of it goes across: itself, or the list in it when it goes both ways (./element.tsx). */
const acrossOf = (el: El): El => (controlOf(el)?.across as (() => El | null) | undefined)?.() ?? el;
const scrolls = (el: El) => {
  const o = el as unknown as { scrollHeight: number; clientHeight: number; scrollWidth: number; clientWidth: number };
  return !!scrollerOf(el) && (o.scrollHeight > o.clientHeight + 1 || o.scrollWidth > o.clientWidth + 1);
};
/**
 * A small window that hangs from its button (`z-index` in the page) lies over what comes after it. On the phone a part only
 * lies over its own brothers: so all that it stands in is lifted with it, up to what scrolls or, from the bar at the top,
 * up to the page itself (what lies over the page stays over it). Gives back how to undo it.
 */
export function lift(from: El | null | undefined, z: number): () => void {
  const all: El[] = [];
  for (let p = from; p?.parentElement && p !== first && !scrollerOf(p) && tagOf(p) !== "main" && all.length < 24; p = p.parentElement as El | null) all.push(p);
  const say = (el: El, style: object) => (el as unknown as { setNativeProps(p: object): void }).setNativeProps({ style });
  const put = (el: El, zIndex: unknown) => say(el, { zIndex });
  // What it has to look past to find its place (css/compute.ts) may have been drawn before it was there: told now.
  for (const el of all) {
    if (!lookOf(el)?.stands) break;
    say(el, { position: "static" });
  }
  all.forEach((el) => put(el, z));
  return () => all.forEach((el) => put(el, lookOf(el)?.box.zIndex ?? null));
}
/** `el.style`: what the code writes on an element is worked out with its look and put on it at once. */
const written = new WeakMap<object, Record<string, string>>();
function styleOf(el: El) {
  const own = written.get(el) ?? {};
  written.set(el, own);
  const put = () => {
    const k = lookOf(el), tag = tagOf(el), props = propsOf(el);
    if (!k?.parent || !tag || !props) return;
    const now = kindOf(k.parent, tag, { ...props, style: { ...(props.style as object), ...own } } as Props);
    (el as unknown as { setNativeProps(p: object): void }).setNativeProps({ style: now.box });
  };
  const set = (name: string, value: unknown) => {
    if (value === "" || value === null || value === undefined) delete own[name];
    else own[name] = String(value);
    put();
  };
  return new Proxy({} as Record<string, unknown>, {
    get(_, name) {
      if (name === "setProperty") return set;
      if (name === "removeProperty") return (n: string) => set(n, "");
      if (name === "getPropertyValue") return (n: string) => own[n] ?? "";
      return own[String(name)] ?? "";
    },
    set: (_, name, value) => (set(String(name), value), true),
  });
}
let first: El | null = null;
/** The page's own elements, for document.querySelector(). */
export const top = () => first;

let learned = false;
/** With the very first element: who measures the page as soon as it stands already asks for these (./page.tsx). */
export function learn(el: unknown) {
  if (learned) return;
  learned = true;
  const proto = Object.getPrototypeOf(el) as object;
  const add = (all: Record<string, PropertyDescriptor>) => {
    for (const name in all) if (!(name in proto)) Object.defineProperty(proto, name, { configurable: true, ...all[name] });
  };
  const has = (name: string) => Object.getOwnPropertyDescriptor(findOwner(proto, name) ?? {}, name);
  const topOf = has("scrollTop"), leftOf = has("scrollLeft");
  for (const name of ["scrollHeight", "clientHeight"] as const) {
    const own = has(name);
    if (own?.get) Object.defineProperty(proto, name, { configurable: true, get(this: El) { return moving?.el === this ? moving[name] : (own.get!.call(this) as number); } });
  }
  Object.defineProperty(proto, "scrollTop", { configurable: true, get(this: El) { return moving?.el === this ? moving.scrollTop : (topOf?.get?.call(this) as number); }, set(this: El, y: number) { sentTo(this, y, false); scrollerOf(this)?.scrollTo({ y, animated: false }); } });
  // In Arabic a browser counts it from the right end, down from 0; the phone from the left, up.
  const restOf = (el: El) => (lookOf(el)?.dir === "rtl" ? Math.max(0, el.scrollWidth - el.clientWidth) : 0);
  Object.defineProperty(proto, "scrollLeft", { configurable: true, get(this: El) { const el = acrossOf(this); return (leftOf?.get?.call(el) ?? 0) - restOf(el); }, set(this: El, x: number) { const el = acrossOf(this); scrollerOf(el)?.scrollTo({ x: x + restOf(el), animated: false }); } });
  const moveTo = (el: El, o: ScrollToOptions) => {
    if (o.left !== undefined && o.behavior !== "smooth") (controlOf(el)?.went as ((n: number) => void) | undefined)?.(-o.left);
    if (o.top !== undefined) sentTo(el, o.top, o.behavior === "smooth");
    const side = acrossOf(el), animated = o.behavior === "smooth", x = (o.left ?? el.scrollLeft) + restOf(side);
    if (side === el) return void scrollerOf(el)?.scrollTo({ x, y: o.top ?? el.scrollTop, animated });
    if (o.left !== undefined) scrollerOf(side)?.scrollTo({ x, animated });
    if (o.top !== undefined) scrollerOf(el)?.scrollTo({ y: o.top, animated });
  };
  const method = (value: (this: El, ...a: never[]) => unknown) => ({ value, writable: true });
  add({
    closest: method(function (this: El, text: string) {
      for (let e: El | null = this; e; e = e.parentElement as El | null) if (tagOf(e) && is(e, text)) return e;
      return null;
    }),
    matches: method(function (this: El, text: string) {
      return is(this, text);
    }),
    querySelector: method(function (this: El, text: string) {
      return find(this as unknown as { children: Iterable<Element> }, text);
    }),
    querySelectorAll: method(function (this: El, text: string) {
      return [...inside(this as unknown as { children: Iterable<Element> })].filter((c) => is(c, text));
    }),
    getAttribute: method(function (this: El, name: string) {
      return attrsOf(propsOf(this) ?? {})[name] ?? null;
    }),
    hasAttribute: method(function (this: El, name: string) {
      return name in attrsOf(propsOf(this) ?? {});
    }),
    // Only what was made to be written on hears it (a `control` with `write`).
    setAttribute: method(function (this: El, name: string, value: string) {
      (controlOf(this)?.write as Write | undefined)?.(name, value);
    }),
    removeAttribute: method(function (this: El, name: string) {
      (controlOf(this)?.write as Write | undefined)?.(name, null);
    }),
    toggleAttribute: method(function (this: El, name: string, on = !this.hasAttribute(name)) {
      (controlOf(this)?.write as Write | undefined)?.(name, on ? "" : null);
      return on;
    }),
    addEventListener: method(() => {}),
    removeEventListener: method(() => {}),
    dispatchEvent: method(() => true),
    getAnimations: method(() => []),
    animate: method(() => ({ cancel() {}, finish() {}, play() {}, pause() {}, finished: Promise.resolve(), onfinish: null, addEventListener() {} })),
    setPointerCapture: method(() => {}),
    releasePointerCapture: method(() => {}),
    hasPointerCapture: method(() => false),
    click: method(function (this: El) {
      const c = controlOf(this);
      if (c) c.activate();
      else click(this);
    }),
    requestSubmit: method(function (this: El) {
      submit(this);
    }),
    scrollTo: method(function (this: El, to: ScrollToOptions | number, y?: number) {
      moveTo(this, typeof to === "number" ? { left: to, top: y } : to);
    }),
    scrollBy: method(function (this: El, to: ScrollToOptions | number, y?: number) {
      const o: ScrollToOptions = typeof to === "number" ? { left: to, top: y } : to;
      moveTo(this, { ...o, left: this.scrollLeft + (o.left ?? 0), top: this.scrollTop + (o.top ?? 0) });
    }),
    scrollIntoView: method(function (this: El, how?: ScrollIntoViewOptions | boolean) {
      const o = typeof how === "object" ? how : { block: how === false ? ("end" as const) : ("start" as const) };
      for (let up = this.parentElement as El | null; up; up = up.parentElement as El | null) {
        if (!scrolls(up)) continue;
        const me = this.getBoundingClientRect(), box = up.getBoundingClientRect(), to: { x?: number; y?: number } = {};
        const place = (at: number, size: number, from: number, room: number, want?: string) => {
          if (want === "center") return at - from - (room - size) / 2;
          if (want === "end") return at + size - from - room;
          if (want === "nearest" || want === undefined) return at < from ? at - from - 8 : at + size > from + room ? at + size - from - room + 8 : 0;
          return at - from;
        };
        const across = up.scrollWidth > up.clientWidth + 1;
        const dy = place(me.top, me.height, box.top, box.height, o.block ?? "start"), dx = place(me.left, me.width, box.left, box.width, o.inline ?? "nearest");
        to.y = Math.max(0, up.scrollTop + dy);
        if (across) to.x = Math.max(0, up.scrollLeft + restOf(up) + dx);
        scrollerOf(up)?.scrollTo({ ...to, animated: o.behavior === "smooth" });
        return;
      }
    }),
    dataset: {
      get(this: El) {
        const all = attrsOf(propsOf(this) ?? {}), out: Record<string, string> = {};
        for (const n in all) if (n.startsWith("data-")) out[n.slice(5).replace(/-([a-z])/g, (_, c: string) => c.toUpperCase())] = all[n];
        return out;
      },
    },
    classList: {
      get(this: El) {
        const own = wordsOf(propsOf(this)?.className);
        return { contains: (n: string) => own.includes(n), add() {}, remove() {}, toggle: () => false, [Symbol.iterator]: () => own[Symbol.iterator]() };
      },
    },
    className: { get(this: El) { return (propsOf(this)?.className as string) ?? ""; } },
    style: { get(this: El) { return styleOf(this); }, set() {} },
    isContentEditable: { get: () => false },
    innerText: { get(this: El) { return this.textContent; } },
    title: { get(this: El) { return (propsOf(this)?.title as string) ?? ""; } },
    href: { get(this: El) { return (propsOf(this)?.href as string) ?? ""; } },
    origin: { get(this: El) { return linkOf(this)?.origin ?? ""; } },
    pathname: { get(this: El) { return linkOf(this)?.pathname ?? ""; } },
    search: { get(this: El) { return linkOf(this)?.search ?? ""; } },
    hash: { get(this: El) { return linkOf(this)?.hash ?? ""; } },
    hidden: { get(this: El) { return !!propsOf(this)?.hidden; } },
    value: { get(this: El) { return propsOf(this)?.value; } },
  });
  // The names people type in selectors, not the phone's ("RN:View").
  Object.defineProperty(proto, "tagName", { configurable: true, get(this: El) { return (tagOf(this) ?? "div").toUpperCase(); } });
  Object.defineProperty(proto, "localName", { configurable: true, get(this: El) { return tagOf(this) ?? "div"; } });
}

export function ready(el: unknown) {
  if (first) return;
  learn(el);
  first = el as El;
  const doc = document as unknown as Record<string, unknown>;
  doc.querySelector = (text: string) => find(first as unknown as { children: Iterable<Element> }, text);
  doc.querySelectorAll = (text: string) => [...inside(first as unknown as { children: Iterable<Element> })].filter((c) => is(c, text));
  doc.getElementById = (id: string) => {
    for (const c of inside(first as unknown as { children: Iterable<Element> })) if (propsOf(c)?.id === id) return c;
    return null;
  };
  doc.body = first;
  // The field that is being written in; else the page itself, as in a browser.
  Object.defineProperty(doc, "activeElement", { configurable: true, get: () => TextInput.State.currentlyFocusedInput() ?? first });
}
/** The parts of a link's address, whole as in a browser. */
function linkOf(el: El): URL | null {
  const href = propsOf(el)?.href;
  try {
    return typeof href === "string" ? new URL(href, location.href) : null;
  } catch {
    return null;
  }
}
function findOwner(from: object, name: string): object | null {
  for (let o: object | null = from; o; o = Object.getPrototypeOf(o) as object | null) if (Object.prototype.hasOwnProperty.call(o, name)) return o;
  return null;
}

/** A colour or a size that the look has a name for ("--accent"). */
const valueOf = (k: Kind | undefined, name: string) => (k ? (fill(`var(${name})`, k.scope) ?? "") : "");

/* ── Who watches sizes ── */
type Seen = { el: El; w: number; h: number; tell: (e: unknown[]) => void };
let watched: Seen[] = [], clock: ReturnType<typeof setInterval> | null = null;
const measure = () => {
  for (const s of watched) {
    const { width, height } = s.el.getBoundingClientRect();
    if (Math.abs(width - s.w) < 0.5 && Math.abs(height - s.h) < 0.5) continue;
    s.w = width;
    s.h = height;
    s.tell([{ target: s.el, contentRect: { width, height }, borderBoxSize: [{ inlineSize: width, blockSize: height }], contentBoxSize: [{ inlineSize: width, blockSize: height }] }]);
  }
};
class Sizes {
  constructor(private tell: (e: unknown[], me: unknown) => void) {}
  observe(el: El) {
    if (!el || watched.some((s) => s.el === el && s.tell === this.own)) return;
    watched.push({ el, w: -1, h: -1, tell: this.own });
    requestAnimationFrame(measure);
    clock ??= setInterval(measure, 240);
  }
  private own = (e: unknown[]) => this.tell(e, this);
  unobserve(el: El) {
    watched = watched.filter((s) => s.el !== el || s.tell !== this.own);
    this.rest();
  }
  disconnect() {
    watched = watched.filter((s) => s.tell !== this.own);
    this.rest();
  }
  private rest() {
    if (watched.length || !clock) return;
    clearInterval(clock);
    clock = null;
  }
}
/** Everything is "on the screen" for who asks. */
class Shown {
  constructor(private tell: (e: unknown[], me: unknown) => void) {}
  observe(el: El) {
    requestAnimationFrame(() => this.tell([{ target: el, isIntersecting: true, intersectionRatio: 1 }], this));
  }
  unobserve() {}
  disconnect() {}
  takeRecords() {
    return [];
  }
}
class Nothing {
  observe() {}
  disconnect() {}
  takeRecords() {
    return [];
  }
}
const all = globalThis as Record<string, unknown>;
all.ResizeObserver = Sizes;
all.IntersectionObserver = Shown;
all.MutationObserver = Nothing;
all.CSS ??= { escape: (s: string) => s.replace(/[^\w-]/g, "\\$&"), supports: () => false };
/** How far the open page is scrolled (its `<main>` stands in the list that scrolls it; the last one is the page on top). */
Object.defineProperty((all.window ?? all) as object, "scrollY", {
  configurable: true,
  get: () => {
    for (let el = [...(all.document as Document).querySelectorAll("main")].at(-1) as El | null | undefined; el; el = el.parentElement as El | null) if (scrolls(el)) return el.scrollTop;
    return 0;
  },
});
/** Sizes come in pixels, as a browser gives them. */
const inPixels = (k: Kind | undefined) => Object.fromEntries(Object.entries(k?.box ?? {}).flatMap(([n, v]) => (typeof v === "number" && /^(margin|padding)|Width$|Gap$|^fontSize$/.test(n) ? [[n, `${v}px`]] : [])));
all.getComputedStyle ??= (el: El) => ({ getPropertyValue: (name: string) => (name.startsWith("--") ? valueOf(lookOf(el), name) : String((lookOf(el)?.raw as Record<string, unknown> | undefined)?.[name.replace(/-([a-z])/g, (_, c: string) => c.toUpperCase())] ?? "")), ...(lookOf(el)?.raw ?? {}), ...inPixels(lookOf(el)) });
