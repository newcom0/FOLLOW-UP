// The phone's Back (its button, or a pull from the edge). It takes away one thing at a time, the last one that came up:
//   1. a small menu, a list of suggestions, an answer that is being written: what Escape closes on the website;
//   2. what is open over the page (address.ts, onBack), the window on the map first of all;
//   3. on the map, the node: back to the one it hangs from;
//   4. the page: to the one before it. From the first one it leaves the app.
import { BackHandler } from "react-native";
import { makeEvent, send } from "@/html/events";
import { back, closeOver, here, hrefOf } from "./address";

/** The first page of the map, with all its parts round the person ("/" is one of the parts: the projects). */
const MAP_HOME = "/?at=home";

const escape = (at: object | null) => makeEvent("keydown", at, { key: "Escape", code: "Escape", altKey: false, ctrlKey: false, metaKey: false, shiftKey: false });
type Hears = { dispatchEvent(e: unknown): boolean; heardBy(type: string): number };
const page = () => document as unknown as Hears;
const soon = (ms: number) => new Promise((ok) => setTimeout(ok, ms));

/** Escape, for what is small and stands over the page. Such a thing listens only while it is open: when it stops, it closed. */
export async function closeSmall(): Promise<boolean> {
  const at = document.activeElement as object | null;
  if (at && at !== document.body && send(at, "onKeyDown", escape(at)).defaultPrevented) return true;
  const open = page().heardBy("keydown");
  if (!open) return false;
  const e = escape(at ?? document.body);
  page().dispatchEvent(e);
  if (e.defaultPrevented) return true;
  for (let i = 0; i < 5; i++) {
    await soon(12);
    if (page().heardBy("keydown") < open) return true;
  }
  return false;
}
/** For a window of the phone's own (a Modal), which hears Back itself: what is small and over it goes first. */
export const backIn = (close: () => void) => () => void closeSmall().then((closed) => closed || close());

let busy = false;
async function goBack() {
  if (await closeSmall()) return;
  if (closeOver()) return;
  const was = hrefOf(here()), e = escape(document.body);
  window.dispatchEvent(e as unknown as Event);
  if (e.defaultPrevented) return;
  if (document.documentElement.dataset.design === "nodes") {
    // The map goes up by itself, once it was asked whether something written there may go.
    await soon(60);
    if (hrefOf(here()) !== was || document.querySelector("dialog[open]")) return;
    if (was !== MAP_HOME && back()) return;
  } else if (back()) return;
  BackHandler.exitApp();
}
BackHandler.addEventListener("hardwareBackPress", () => {
  if (!busy) {
    busy = true;
    void goBack().finally(() => (busy = false));
  }
  return true;
});
