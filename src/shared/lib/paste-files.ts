import { useEffect, useRef, type RefObject } from "react";
import { pastedFiles, pastedName, pasteIsFiles } from "./clipboard";

// Ctrl+V for every place that takes a file (17 December 2026, Yasser: "every where that has a place for uploading a
// file or pic, make it that we can paste them, not just choose from our pc"). A box that takes files registers itself
// with `usePasteFiles`; one listener on the page hands each paste of files to one box:
//   1. a window (<dialog>) is open: only the boxes inside it;
//   2. the box (or the form it is in) holding the cursor, or the one clicked last; the innermost one when they nest;
//   3. otherwise the box that appeared last.
// Text stays text: a paste with real text next to its files (Word and Excel put a picture of the text there too) is
// left to the browser. The chat's message box handles its own pastes first and marks them done (`defaultPrevented`).

/** What a box does with pasted files. `false`: "not for me" (a settings box handed a picture), so the paste goes on. */
export type TakeFiles = (files: File[]) => boolean | void;

type Box = { ref: RefObject<HTMLElement | null>; take: TakeFiles; touched: number; order: number };

const boxes = new Set<Box>();
let clock = 0;

/** The part of the page a box answers for: the form it is in (a task form's text boxes), or the box itself. */
const areaOf = (b: Box) => b.ref.current?.closest("form") ?? b.ref.current;

const touch = (e: Event) => {
  const t = e.target as Node | null;
  if (!t) return;
  const now = ++clock;
  for (const b of boxes) if (areaOf(b)?.contains(t)) b.touched = now;
};

/** The deepest of the boxes: one whose area holds none of the others' areas. */
function innermost(list: Box[]) {
  return list.find((b) => list.every((o) => o === b || !areaOf(b)!.contains(areaOf(o)!))) ?? list[0];
}

/** Which box a paste goes to (the rules at the top). Exported for the tests. */
export function pickBox<T extends Box>(list: T[], target: Node | null, openDialogs: Element[]): T | undefined {
  const top = openDialogs.at(-1);
  const here = list.filter((b) => {
    const el = b.ref.current;
    if (!el?.isConnected) return false;
    return top ? top.contains(el) : !el.closest("dialog");
  });
  if (!here.length) return undefined;
  const holding = target ? here.filter((b) => areaOf(b)!.contains(target)) : [];
  if (holding.length) return innermost(holding) as T;
  const latest = Math.max(...here.map((b) => b.touched));
  if (latest > 0) return innermost(here.filter((b) => b.touched === latest)) as T;
  return here.reduce((a, b) => (b.order > a.order ? b : a));
}

function onPaste(e: ClipboardEvent) {
  if (e.defaultPrevented || !e.clipboardData) return;
  const raw = [...e.clipboardData.files];
  if (!pasteIsFiles(e.clipboardData.getData("text/plain"), raw)) return;
  const box = pickBox([...boxes], e.target as Node | null, [...document.querySelectorAll("dialog[open]")]);
  if (!box) return;
  if (box.take(pastedFiles(e.clipboardData)) === false) return;
  e.preventDefault();
}

function listen(on: boolean) {
  const way = on ? document.addEventListener.bind(document) : document.removeEventListener.bind(document);
  way("paste", onPaste);
  way("pointerdown", touch, true);
  way("focusin", touch, true);
}

/**
 * Lets the files or pictures someone copied be pasted into this box with Ctrl+V (or the phone's paste), anywhere on
 * the page or the window it is in. `ref` is the box on the page; `take` gets the pasted files (renamed
 * "pasted-<time>.png" when they are screenshots). Off while `enabled` is false (no right to add, busy uploading).
 */
export function usePasteFiles(ref: RefObject<HTMLElement | null>, take: TakeFiles, enabled = true) {
  const latest = useRef(take);
  useEffect(() => {
    latest.current = take;
  });
  useEffect(() => {
    if (!enabled) return;
    const box: Box = { ref, take: (files) => latest.current(files), touched: 0, order: ++clock };
    if (!boxes.size) listen(true);
    boxes.add(box);
    return () => {
      boxes.delete(box);
      if (!boxes.size) listen(false);
    };
  }, [ref, enabled]);
}

/** The first picture among pasted files, or else the first file (so the box can say it isn't a picture). */
export const firstPicture = (files: File[]) => files.find((f) => f.type.startsWith("image/")) ?? files[0];

/**
 * The pictures on the clipboard, read by a "Paste" button: on a phone there is no Ctrl+V outside a text box. Browsers
 * give pictures only (as PNG), never other files, and ask the person once to allow it. Empty when there is none.
 */
export async function readClipboardPictures(now = new Date()): Promise<File[]> {
  const out: File[] = [];
  for (const item of await navigator.clipboard.read()) {
    const type = item.types.find((t) => t.startsWith("image/"));
    if (!type) continue;
    const blob = await item.getType(type);
    out.push(new File([blob], pastedName({ name: "", type }, now), { type }));
  }
  return out;
}

/** Whether this browser has a clipboard that a button can read pictures from. */
export const canReadClipboard = () => typeof navigator !== "undefined" && typeof navigator.clipboard?.read === "function";
