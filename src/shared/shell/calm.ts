// Is the person in the middle of something? A theme that changes by itself waits until they are not: another frame around
// the page draws the page anew, and what was half written in it would be gone.
import { inUse } from "@/shared/music";

/** After the last press, key or scroll, this long (ms). In an empty line that waits for words, longer. */
const HANDS = 3_000, WRITING = 20_000;
/** A window, a menu or a list over the page. */
const OVER = 'dialog[open], [role="dialog"], [role="menu"], [role="listbox"], .welcome';
const LINE = 'input:not([type="checkbox"], [type="radio"], [type="range"], [type="button"], [type="search"]), textarea, [contenteditable="true"]';

let last = -Infinity, held = false, watching = false;
/** The lines somebody wrote in on this page. */
const written = new Set<Element>();
const textIn = (el: Element) => ("value" in el ? String(el.value) : (el.textContent ?? "")).trim() !== "";

/** Watches the hands from now on. Once in the page. */
export function watchHands() {
  if (watching) return;
  watching = true;
  const on = (names: string[], then: (e: Event) => void) => names.forEach((n) => document.addEventListener(n, then, { capture: true, passive: true }));
  on(["pointerdown", "keydown", "wheel", "touchmove"], () => (last = performance.now()));
  on(["pointerdown"], () => (held = true));
  on(["pointerup", "pointercancel", "dragend"], () => {
    held = false;
    last = performance.now();
  });
  on(["input"], ({ target }) => target instanceof Element && target.matches(LINE) && written.add(target));
}

export function calm() {
  // The window of the themes is where one looks at them changing: nothing in it holds them up.
  const themes = (el: Element) => !!el.querySelector(".looks") || !!el.closest(".looks");
  for (const el of written) {
    if (!el.isConnected) written.delete(el);
    else if (textIn(el) && !themes(el)) return false;
  }
  if (inUse() || [...document.querySelectorAll(OVER)].some((el) => !themes(el))) return false;
  if (document.hidden) return true;
  const still = performance.now() - last, line = document.activeElement;
  return !held && still >= (line?.matches(LINE) && !themes(line) ? WRITING : HANDS);
}
