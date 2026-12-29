// Presses and other events, as the website's code expects them: an event with `target`, `preventDefault()` and
// `stopPropagation()`, that goes up from the element to the ones it stands in.
//
// Every drawn element carries what the website wrote on it (`__t` its tag, `__p` its props) beside what the phone needs
// (./element.tsx). React Native keeps those with the element, so nothing has to be written down anywhere else.
import { getPublicInstanceFromInternalInstanceHandle as drawnOf } from "react-native/Libraries/ReactNative/RendererProxy";
import type { Kind, Props } from "./kinds";

/** A drawn element, as React Native gives it (it has the browser's own names: parentElement, getBoundingClientRect…). */
export type El = HTMLElement;
interface Fiber {
  tag: number;
  return: Fiber | null;
  child: Fiber | null;
  sibling: Fiber | null;
  alternate: Fiber | null;
  stateNode: { canonical?: { currentProps: Native; publicInstance: El | null }; current?: Fiber } | null;
}
interface Native {
  __t?: string;
  __p?: Props;
  __v?: Control;
  __k?: Kind;
  /** A link that is stretched over the box it stands in (./wide.ts). */
  __w?: boolean;
}
/** What a field can do besides being drawn (./controls.tsx). */
export interface Control {
  /** A press on it or on its label. */
  activate: () => void;
  [more: string]: unknown;
}

const nativeOf = (el: unknown): Native | undefined => (el as { __internalInstanceHandle?: Fiber } | null)?.__internalInstanceHandle?.stateNode?.canonical?.currentProps;
export const tagOf = (el: unknown) => nativeOf(el)?.__t;
export const propsOf = (el: unknown) => nativeOf(el)?.__p;
export const lookOf = (el: unknown) => nativeOf(el)?.__k;
export const controlOf = (el: unknown) => nativeOf(el)?.__v;

export interface Step {
  tag: string;
  props: Props;
  control?: Control;
  /** The element itself, when somebody asks for it. */
  el: () => El | null;
}
const instanceOf = (f: Fiber) => f.stateNode?.canonical?.publicInstance ?? (drawnOf(f as never) as unknown as El | null);
/** React keeps two of everything, the one that is shown and the one it works on: the shown one of these two. */
function shownOf(f: Fiber): Fiber | null {
  const way: Fiber[] = [];
  let top = f;
  for (; top.return; top = top.return) way.push(top);
  let at = top.stateNode?.current ?? top;
  for (let i = way.length - 1; i >= 0; i--) {
    let c = at.child;
    while (c && c !== way[i] && c !== way[i].alternate) c = c.sibling;
    if (!c) return null;
    at = c;
  }
  return at;
}
/** What is drawn in an element, from the top down. `skip`: not into this one. */
export function* under(el: unknown, skip?: (native: Native) => boolean): Generator<Step & { native: Native }> {
  const f = (el as { __internalInstanceHandle?: Fiber } | null)?.__internalInstanceHandle, from = f && shownOf(f);
  if (!from) return;
  let at: Fiber | null = from.child;
  while (at) {
    const now: Fiber = at, native = now.tag === 5 ? now.stateNode?.canonical?.currentProps : undefined;
    if (native?.__t) yield { tag: native.__t, props: native.__p!, control: native.__v, native, el: () => instanceOf(now) };
    if (at.child && !(native?.__t && skip?.(native))) at = at.child;
    else {
      while (at && at !== from && !at.sibling) at = at.return;
      at = at && at !== from ? at.sibling : null;
    }
  }
}
/** The website's element that a finger is on: the phone names the line of text or the drawing in it. */
export function elementAt(el: unknown): El | null {
  for (let x = el as El | null; x; x = x.parentElement as El | null) if (tagOf(x)) return x;
  return el as El | null;
}

/** The element and the ones it stands in, as React has them (so a window's own press reaches the page that opened it). */
export function* upFrom(el: unknown): Generator<Step> {
  let f = (el as { __internalInstanceHandle?: Fiber } | null)?.__internalInstanceHandle ?? null;
  let own = el as El | null;
  for (; f; f = f.return) {
    const c = f.stateNode?.canonical;
    if (f.tag === 5 && c?.currentProps?.__t) {
      const me = own;
      const at = f;
      yield { tag: c.currentProps.__t, props: c.currentProps.__p!, control: c.currentProps.__v, el: () => me ?? instanceOf(at) };
    }
    own = null;
  }
}

export interface PhoneEvent {
  type: string;
  target: unknown;
  currentTarget: unknown;
  nativeEvent: unknown;
  defaultPrevented: boolean;
  preventDefault(): void;
  stopPropagation(): void;
  isDefaultPrevented(): boolean;
  isPropagationStopped(): boolean;
  persist(): void;
  [more: string]: unknown;
}

const PLAIN = { bubbles: true, cancelable: true, isTrusted: true, button: 0, buttons: 1, detail: 1, shiftKey: false, ctrlKey: false, metaKey: false, altKey: false, pointerType: "touch", pointerId: 1, isPrimary: true, key: "", code: "", repeat: false };

export function makeEvent(type: string, target: unknown, more?: Record<string, unknown>): PhoneEvent {
  let stopped = false;
  const e = {
    ...PLAIN,
    type,
    target,
    currentTarget: target,
    timeStamp: performance.now(),
    defaultPrevented: false,
    preventDefault: () => void (e.defaultPrevented = true),
    stopPropagation: () => void (stopped = true),
    stopImmediatePropagation: () => void (stopped = true),
    isDefaultPrevented: () => e.defaultPrevented,
    isPropagationStopped: () => stopped,
    persist: () => {},
    ...more,
  } as unknown as PhoneEvent;
  e.nativeEvent = more?.nativeEvent ?? e;
  return e;
}
/** Where a finger was, in the browser's words. */
export function touchAt(native: { nativeEvent?: { pageX?: number; pageY?: number; locationX?: number; locationY?: number; touches?: readonly unknown[] } } | undefined): Record<string, unknown> {
  const n = native?.nativeEvent, x = n?.pageX ?? 0, y = n?.pageY ?? 0;
  const touches = (n?.touches ?? []).map((t) => ({ ...(t as object), clientX: (t as { pageX: number }).pageX, clientY: (t as { pageY: number }).pageY }));
  return { clientX: x, clientY: y, pageX: x, pageY: y, screenX: x, screenY: y, offsetX: n?.locationX ?? 0, offsetY: n?.locationY ?? 0, touches, changedTouches: [{ clientX: x, clientY: y, pageX: x, pageY: y }] };
}

/* Where the last finger came down (./page.tsx says it): one that went somewhere else since has pressed nothing. */
let from = { x: 0, y: 0 };
type Finger = { nativeEvent?: { pageX?: number; pageY?: number } };
export const touchStarts = (e: Finger) => void (from = { x: e.nativeEvent?.pageX ?? 0, y: e.nativeEvent?.pageY ?? 0 });
export function movedSince(e: Finger): boolean {
  const n = e.nativeEvent;
  // (A screen reader presses without a finger.)
  return typeof n?.pageX === "number" && typeof n.pageY === "number" && Math.hypot(n.pageX - from.x, n.pageY - from.y) > 12;
}

/** Tells `handler` ("onClick") on the element and up, until somebody stops it. */
export function send(el: unknown, handler: string, e: PhoneEvent): PhoneEvent {
  for (const s of upFrom(el)) {
    const own = s.props[handler + "Capture"] ?? s.props[handler];
    if (typeof own !== "function") continue;
    // (A field is given as its own object: that one knows what was written, and can be left.)
    const me = s.el();
    e.currentTarget = me === el ? e.target : me;
    (own as (e: PhoneEvent) => void)(e);
    if (e.isPropagationStopped()) break;
  }
  return e;
}

type Default = (s: Step, e: PhoneEvent) => boolean;
/** What a press does by itself, by tag: a link opens, a button sends its form (./defaults.ts). The nearest one counts. */
export const defaults: Record<string, Default> = {};

const FIELDS = new Set(["button", "input", "select", "textarea"]);
export function click(el: unknown, at?: Record<string, unknown>) {
  // As in a browser: a button that is switched off keeps the press from everything it stands in.
  for (const s of upFrom(el)) if (s.props.disabled && FIELDS.has(s.tag)) return makeEvent("click", el, at);
  const e = send(el, "onClick", makeEvent("click", el, at));
  (document as unknown as { dispatchEvent(e: unknown): void }).dispatchEvent(e);
  if (e.defaultPrevented) return e;
  for (const s of upFrom(el)) if (defaults[s.tag]?.(s, e)) break;
  return e;
}
/** What the site can do with a held thing that has no menu of its own (shared/shell/site-menu.tsx); it answers whether it can. */
let ofSite: ((el: El) => boolean) | null = null;
export function onHeld(show: (el: El) => boolean) {
  ofSite = show;
  return () => {
    if (ofSite === show) ofSite = null;
  };
}
/**
 * A long press is the website's right click. Answers whether somebody wanted it. In a browser a held finger already means
 * something of its own (choosing words, the menu of a picture), and the website leaves it alone there; here it only means
 * that on words that can be chosen.
 */
export function longPress(el: unknown, at?: Record<string, unknown>): boolean {
  const pointerType = lookOf(el)?.text.userSelect ? "touch" : "mouse";
  for (const s of upFrom(el)) if (s.props.onContextMenu) return send(el, "onContextMenu", makeEvent("contextmenu", el, { ...at, button: 2, pointerType })), true;
  // (On words that can be chosen the phone's own way of choosing them comes first.)
  return pointerType === "mouse" && !!el && !!ofSite?.(el as El);
}
