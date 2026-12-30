// Is the person in the middle of something? The app's own answer to the website's question (src/shared/shell/calm.ts):
// a theme that changes by itself waits for the finger, the keyboard, a recording and an open window. What is written in
// a page stays there: in the app a theme changes nothing but the colours round it.
import { Keyboard } from "react-native";
import { inUse } from "@/shared/music";

/** After the last touch, this long (ms). */
const HANDS = 3_000;
let last = -Infinity, held = false, watching = false;

/** Watches the finger from now on (shared/phone/touches.ts tells of it). Once in the app. */
export function watchHands() {
  if (watching) return;
  watching = true;
  const on = (name: string, down: boolean) =>
    window.addEventListener(name, () => {
      held = down;
      last = performance.now();
    });
  on("pointerdown", true);
  on("pointerup", false);
  on("pointercancel", false);
}

export function calm() {
  // Out of sight nothing is drawn: it changes when the person comes back, before they do anything.
  if (document.hidden || held || Keyboard.isVisible() || inUse()) return false;
  // The window of the themes is where one looks at them changing.
  const open = document.querySelector("dialog[open]");
  return performance.now() - last >= HANDS && (!open || !!open.querySelector(".looks"));
}
