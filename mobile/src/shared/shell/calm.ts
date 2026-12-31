// Is the person in the middle of something? The app's own answer to the website's question (src/shared/shell/calm.ts):
// a theme that changes by itself waits for the finger, the keyboard, a recording, an open window, and for what was written
// and not sent yet: a theme with another frame draws the page anew.
import { Keyboard } from "react-native";
import { inUse } from "@/shared/music";

/** After the last touch, this long (ms). */
const HANDS = 3_000;
let last = -Infinity, held = false, watching = false;
/** The lines somebody wrote in. */
const written = new Set<Element>();
const textIn = (el: Element) => String((el as HTMLInputElement).value ?? "").trim() !== "";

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
  window.addEventListener("input", () => {
    const line = document.activeElement;
    if (line && line !== document.body && line.getAttribute("type") !== "search") written.add(line);
  });
}

export function calm() {
  // Out of sight nothing is drawn: it changes when the person comes back, before they do anything.
  if (document.hidden || held || Keyboard.isVisible() || inUse()) return false;
  for (const line of written) {
    if (!line.isConnected) written.delete(line);
    else if (textIn(line) && !line.closest(".al")) return false;
  }
  // The window of the themes is where one looks at them changing.
  const open = document.querySelector("dialog[open]");
  return performance.now() - last >= HANDS && (!open || !!open.querySelector(".al"));
}
