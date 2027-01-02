// The browser things the website's code expects, made for the phone: its saved values, its address and history, its
// events, and the few settings it keeps on <html>. index.ts imports this file first of all, so they exist before any
// file of the website runs. What draws (elements, canvases) is not here: those files have a twin in the app.
import * as Clipboard from "expo-clipboard";
import { AccessibilityInfo, AppState, Dimensions, PixelRatio } from "react-native";
import { vibrate } from "./haptics";
import { kept, short } from "./storage";
import * as address from "./address";
import "./clock";
import "./letters";

const g = globalThis as Record<string, unknown>;
type Heard = (e: { type: string; [more: string]: unknown }) => void;

/** `addEventListener` and what goes with it. */
function hears() {
  const all = new Map<string, Set<Heard>>(), once = new WeakSet<Heard>();
  return {
    addEventListener(type: string, listener: Heard | { handleEvent: Heard } | null, options?: { signal?: AbortSignal; once?: boolean } | boolean) {
      if (typeof listener !== "function") return;
      if (!all.has(type)) all.set(type, new Set());
      all.get(type)!.add(listener);
      if (typeof options === "object" && options.once) once.add(listener);
      if (typeof options === "object") options.signal?.addEventListener("abort", () => all.get(type)?.delete(listener));
    },
    removeEventListener: (type: string, listener: Heard) => void all.get(type)?.delete(listener),
    dispatchEvent(e: { type: string }) {
      for (const l of [...(all.get(e.type) ?? [])]) {
        if (once.delete(l)) all.get(e.type)!.delete(l);
        // As in a browser: one that goes wrong doesn't keep the others from hearing.
        try {
          l(e);
        } catch (wrong) {
          console.error(wrong);
        }
      }
      return true;
    },
    /** How many listen (not a browser's: ./back.ts asks it). */
    heardBy: (type: string) => all.get(type)?.size ?? 0,
  };
}
const define = (on: object, name: string, get: () => unknown) => Object.defineProperty(on, name, { configurable: true, enumerable: true, get, set: () => {} });

g.localStorage = kept;
g.sessionStorage = short;

const win = (g.window ?? g) as Record<string, unknown>;
Object.assign(win, hears());
const tell = (type: string) => (win.dispatchEvent as (e: { type: string }) => void)({ type });

/* ── The address ── */
const ORIGIN = "https://app.local";
define(win, "location", () => {
  const now = address.here();
  return {
    origin: ORIGIN,
    host: "app.local",
    protocol: "https:",
    pathname: now.path,
    search: now.search,
    hash: now.hash,
    href: ORIGIN + address.hrefOf(now) + now.hash,
    assign: (to: string) => address.push(to),
    replace: (to: string) => address.replace(to),
    // The page after a mistake asks for it (app/safe.tsx).
    reload: () => tell("reload"),
    toString: () => ORIGIN + address.hrefOf(now) + now.hash,
  };
});
win.history = {
  pushState: (_: unknown, __: string, url?: string | URL | null) => void (url && address.push(url)),
  replaceState: (_: unknown, __: string, url?: string | URL | null) => void (url && address.replace(url)),
  back: () => void address.back(),
  forward: () => void address.forward(),
  go: (by: number) => void address.go(by),
  state: null,
  get length() {
    return address.canGoBack() ? 2 : 1;
  },
};

/* ── The page: shown while the app is on the screen, and what is written on <html> ── */
function rootElement() {
  const attributes = new Map<string, string>();
  const classes = new Set<string>();
  /** The chosen colour of the glowing dashboard (shared/lib/glow-colour.ts), as the website's styles read it from <html>. The rest that a page writes there is for a browser. */
  const OWN = new Set(["--gh", "--gc", "--gk"]), vars = new Map<string, string>();
  // Who draws by it (src/html/page.tsx) hears once of everything that was written in one go.
  const watching = new Set<() => void>();
  let told = true, lang = "ar", dir = "rtl";
  const changed = () => {
    if (!told) return;
    told = false;
    queueMicrotask(() => {
      told = true;
      watching.forEach((l) => l());
    });
  };
  const set = (name: string, value: string) => {
    // The chat says on <html> that it is open. Here it is one screen of several, which is marked itself (dashboard-frame.tsx).
    // And a nudge shakes the page without it (./shake.tsx).
    if (name === "data-chat" || name === "data-nudged" || attributes.get(name) === value) return;
    attributes.set(name, value);
    changed();
  };
  const unset = (name: string) => {
    if (attributes.delete(name)) changed();
  };
  const key = (name: string) => `data-${name.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`)}`;
  return {
    get lang() {
      return lang;
    },
    set lang(to: string) {
      if (to !== lang) changed();
      lang = to;
    },
    get dir() {
      return dir;
    },
    set dir(to: string) {
      if (to !== dir) changed();
      dir = to;
    },
    now: () => ({ attrs: Object.fromEntries(attributes), classes: [...classes], vars: Object.fromEntries(vars) }),
    watch(l: () => void) {
      watching.add(l);
      return () => void watching.delete(l);
    },
    style: {
      setProperty(name: string, value: string) {
        if (!OWN.has(name) || vars.get(name) === value) return;
        vars.set(name, value);
        changed();
      },
      removeProperty(name: string) {
        if (vars.delete(name)) changed();
      },
    },
    // How much room the page has: what hangs from a button (a menu, the reminder of the themes) stays inside it.
    get clientWidth() {
      return Dimensions.get("window").width;
    },
    get clientHeight() {
      return Dimensions.get("window").height;
    },
    classList: {
      add: (...names: string[]) => names.forEach((n) => !classes.has(n) && (classes.add(n), changed())),
      remove: (...names: string[]) => names.forEach((n) => classes.delete(n) && changed()),
      contains: (n: string) => classes.has(n),
      toggle: (n: string, on = !classes.has(n)) => (on !== classes.has(n) && (on ? classes.add(n) : classes.delete(n), changed()), on),
    },
    dataset: new Proxy({} as Record<string, string | undefined>, {
      get: (_, name) => attributes.get(key(String(name))),
      set: (_, name, value) => (set(key(String(name)), String(value)), true),
      deleteProperty: (_, name) => (unset(key(String(name))), true),
      has: (_, name) => attributes.has(key(String(name))),
    }),
    getAttribute: (name: string) => attributes.get(name) ?? null,
    setAttribute: (name: string, value: string) => set(name, String(value)),
    hasAttribute: (name: string) => attributes.has(name),
    removeAttribute: (name: string) => unset(name),
    toggleAttribute: (name: string, on = !attributes.has(name)) => (on ? set(name, "") : unset(name), on),
  };
}
const shown = () => AppState.currentState === "active";
const doc = {
  ...hears(),
  documentElement: rootElement(),
  title: "",
  referrer: "",
  querySelector: () => null,
  querySelectorAll: () => [],
  hasFocus: () => shown(),
  execCommand: () => false,
};
define(doc, "visibilityState", () => (shown() ? "visible" : "hidden"));
define(doc, "hidden", () => !shown());
define(doc, "dir", () => doc.documentElement.dir);
g.document = doc;

/* ── The kinds of elements and events that the website asks for with `instanceof` ── */
const kind = (yes: (x: Record<string, unknown>) => boolean) =>
  class {
    static [Symbol.hasInstance](x: unknown) {
      return typeof x === "object" && x !== null && yes(x as Record<string, unknown>);
    }
  };
const tagged = (tag: string) => kind((x) => x.tagName === tag);
g.HTMLInputElement ??= tagged("INPUT");
g.HTMLTextAreaElement ??= tagged("TEXTAREA");
g.HTMLOptGroupElement ??= tagged("OPTGROUP");
g.HTMLMediaElement ??= kind((x) => x.tagName === "AUDIO" || x.tagName === "VIDEO");
g.KeyboardEvent ??= kind((x) => /^key/.test(String(x.type)));
g.PointerEvent ??= kind((x) => /^pointer/.test(String(x.type)));
// Words on the phone are chosen with the phone's own handles: the page never has a choice of its own.
win.getSelection = () => ({ isCollapsed: true, rangeCount: 0, anchorNode: null, focusNode: null, toString: () => "", removeAllRanges() {} });
let was = shown();
AppState.addEventListener("change", () => {
  if (shown() === was) return;
  was = shown();
  doc.dispatchEvent({ type: "visibilitychange" });
  tell(was ? "focus" : "blur");
  // Away: the others see the person leave. Back again: as a page that the browser had kept.
  (win.dispatchEvent as (e: object) => void)({ type: was ? "pageshow" : "pagehide", persisted: true });
});

/* ── The screen, and what the person set on their phone ── */
define(win, "innerWidth", () => Dimensions.get("window").width);
define(win, "innerHeight", () => Dimensions.get("window").height);
define(win, "screen", () => Dimensions.get("screen"));
define(win, "devicePixelRatio", () => PixelRatio.get());
/** Who asked something about the width, and what they heard last. */
const asked = new Set<{ l: Heard; answer: () => boolean; was: boolean }>();
// A tablet was turned, or its window made larger or smaller.
Dimensions.addEventListener("change", () => {
  for (const a of [...asked]) {
    const now = a.answer();
    if (now === a.was) continue;
    a.was = now;
    a.l({ type: "change", matches: now });
  }
  tell("resize");
});

let calm = false;
const calmListeners = new Set<Heard>();
const setCalm = (on: boolean) => {
  if (calm === on) return;
  calm = on;
  calmListeners.forEach((l) => l({ type: "change", matches: on }));
};
AccessibilityInfo.isReduceMotionEnabled().then(setCalm, () => {});
AccessibilityInfo.addEventListener("reduceMotionChanged", setCalm);
/** The questions the website asks: less motion, a finger instead of a mouse, and how wide it is. */
win.matchMedia = (query: string) => {
  const answer = () => {
    if (query.includes("prefers-reduced-motion")) return calm;
    if (/\((any-)?hover: hover\)|pointer: fine/.test(query)) return false;
    if (/hover: none|pointer: coarse/.test(query)) return true;
    const { width } = Dimensions.get("window");
    const least = /(?:min-width:|width >=) *([\d.]+)(px|rem)/.exec(query), most = /(?:max-width:|width <) *([\d.]+)(px|rem)/.exec(query);
    const px = (m: RegExpExecArray) => Number(m[1]) * (m[2] === "rem" ? 16 : 1);
    return !!(least || most) && (!least || width >= px(least)) && (!most || width < px(most) + (query.includes("max-width") ? 1 : 0));
  };
  return {
    get matches() {
      return answer();
    },
    media: query,
    addEventListener: (_: string, l: Heard) => void (/width/.test(query) ? asked.add({ l, answer, was: answer() }) : calmListeners.add(l)),
    removeEventListener: (_: string, l: Heard) => {
      calmListeners.delete(l);
      asked.forEach((a) => a.l === l && asked.delete(a));
    },
  };
};

/* ── The rest ── */
const nav = (g.navigator ?? {}) as Record<string, unknown>;
const extra: Record<string, unknown> = {
  onLine: true,
  userAgent: "FollowUpApp",
  language: "ar",
  maxTouchPoints: 5,
  vibrate,
  clipboard: { writeText: (text: string) => Clipboard.setStringAsync(text).then(() => {}), readText: () => Clipboard.getStringAsync() },
};
for (const [name, value] of Object.entries(extra)) {
  if (nav[name] !== undefined) continue;
  try {
    Object.defineProperty(nav, name, { configurable: true, value });
  } catch {}
}
g.navigator ??= nav;
g.requestIdleCallback ??= (fn: (d: { didTimeout: boolean; timeRemaining: () => number }) => void) => setTimeout(() => fn({ didTimeout: false, timeRemaining: () => 8 }), 60);
g.cancelIdleCallback ??= (id: ReturnType<typeof setTimeout>) => clearTimeout(id);
