// Presses and other events, as the website's code expects them: an event with `target`, `preventDefault()` and
// `stopPropagation()`, that goes up from the element to the ones it stands in.
//
// Every drawn element carries what the website wrote on it (`__t` its tag, `__p` its props) beside what the phone needs
// (./element.tsx). React Native keeps those with the element, so nothing has to be written down anywhere else.
import type { Kind, Props } from "./kinds";

/** A drawn element, as React Native gives it (it has the browser's own names: parentElement, getBoundingClientRect…). */
export type El = HTMLElement;
interface Fiber {
  tag: number;
  return: Fiber | null;
  stateNode: { canonical?: { currentProps: Native; publicInstance: El | null } } | null;
}
interface Native {
  __t?: string;
  __p?: Props;
  __v?: Control;
  __k?: Kind;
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
/** The element and the ones it stands in, as React has them (so a window's own press reaches the page that opened it). */
export function* upFrom(el: unknown): Generator<Step> {
  let f = (el as { __internalInstanceHandle?: Fiber } | null)?.__internalInstanceHandle ?? null;
  let own = el as El | null;
  for (; f; f = f.return) {
    const c = f.stateNode?.canonical;
    if (f.tag === 5 && c?.currentProps?.__t) {
      const me = own;
      yield { tag: c.currentProps.__t, props: c.currentProps.__p!, control: c.currentProps.__v, el: () => me ?? c.publicInstance };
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

/** Tells `handler` ("onClick") on the element and up, until somebody stops it. */
export function send(el: unknown, handler: string, e: PhoneEvent): PhoneEvent {
  for (const s of upFrom(el)) {
    const own = s.props[handler + "Capture"] ?? s.props[handler];
    if (typeof own !== "function") continue;
    e.currentTarget = s.el();
    (own as (e: PhoneEvent) => void)(e);
    if (e.isPropagationStopped()) break;
  }
  return e;
}

type Default = (s: Step, e: PhoneEvent) => boolean;
/** What a press does by itself, by tag: a link opens, a button sends its form (./defaults.ts). The nearest one counts. */
export const defaults: Record<string, Default> = {};

export function click(el: unknown, at?: Record<string, unknown>) {
  const e = send(el, "onClick", makeEvent("click", el, at));
  (document as unknown as { dispatchEvent(e: unknown): void }).dispatchEvent(e);
  if (e.defaultPrevented) return e;
  for (const s of upFrom(el)) if (defaults[s.tag]?.(s, e)) break;
  return e;
}
/** A long press is the website's right click. Answers whether somebody wanted it. */
export function longPress(el: unknown, at?: Record<string, unknown>): boolean {
  for (const s of upFrom(el)) if (s.props.onContextMenu) return send(el, "onContextMenu", makeEvent("contextmenu", el, { ...at, button: 2 })), true;
  return false;
}
