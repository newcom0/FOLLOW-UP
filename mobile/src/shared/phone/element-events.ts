// Two things that a browser's elements do and the phone's don't, for the website's code that asks for them:
// - an event that code sends to an element (`el.dispatchEvent(new CustomEvent(…))`) reaches who listens on it;
// - an element holds the finger that began on it (`setPointerCapture`). The phone does that by itself: the moves of a
//   finger always go to where it began. Only the question `hasPointerCapture` needs its answer.
type Listener = ((e: Event) => void) | { handleEvent(e: Event): void } | null;
const heard = new WeakMap<object, Map<string, Set<Listener>>>();
let held = new WeakSet<object>();

const methods: Record<string, unknown> = {
  addEventListener(this: object, type: string, listener: Listener) {
    let mine = heard.get(this);
    if (!mine) heard.set(this, (mine = new Map()));
    if (!mine.has(type)) mine.set(type, new Set());
    mine.get(type)!.add(listener);
  },
  removeEventListener(this: object, type: string, listener: Listener) {
    heard.get(this)?.get(type)?.delete(listener);
  },
  dispatchEvent(this: object, e: Event) {
    for (const l of [...(heard.get(this)?.get(e.type) ?? [])]) typeof l === "function" ? l.call(this, e) : l?.handleEvent(e);
    return !e.defaultPrevented;
  },
  setPointerCapture(this: object) {
    held.add(this);
  },
  releasePointerCapture(this: object) {
    held.delete(this);
  },
  hasPointerCapture(this: object) {
    return held.has(this);
  },
};
for (const [name, value] of Object.entries(methods)) Object.defineProperty(HTMLElement.prototype, name, { configurable: true, writable: true, value });
const over = () => void (held = new WeakSet());
window.addEventListener("pointerup", over);
window.addEventListener("pointercancel", over);

export {};
