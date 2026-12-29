// The sound of a pressed circle on the phone. The website makes it at the moment of the press (src/shared/music/press.ts);
// a phone's app can't, so the same sounds were made once, by the same code, and packed (scripts/make-press-sounds.mjs).
// The notes of the open theme are read beside the app's work by a small part of our own (modules/press-sound, Android's
// player for short sounds), so a press is heard at once and nothing waits for it; the other themes' are not even loaded.
import { requireOptionalNativeModule } from "expo";
import type { Look } from "@/shared/lib/look";
import { assetFile } from "@/shared/phone/files";
import { tap } from "@/shared/phone/haptics";
import { pressNow } from "./press-choice";
import { PRESS_FILES, PRESS_LEVEL } from "./press-files";
import { pressOf, pressSoundOf, type Press, type Voice } from "./press-notes";
import { hushed } from "./player";

interface Phone {
  load(path: string): Promise<number>;
  play(note: number, loud: number): boolean;
  empty(): void;
}
const phone = requireOptionalNativeModule<Phone>("PressSound");
/** The theme's first drawing comes before its sounds. */
const FIRST = 900;

/** Each file's number at the phone. */
const notes = new Map<number, number>();
let voice: Voice | null = null;
let look: Look | null = null;
let making: ReturnType<typeof setTimeout> | undefined;
/** Goes up when all are given back: what was still being read then is not ours any more. */
let round = 0;
/** The round that is being read now. */
let reading = -1;
/** Pressed before it was read (another theme is tried out): heard as soon as it is there, if that is soon. */
let wanted: { file: number; until: number } | null = null;
const SOON = 700;

function empty() {
  clearTimeout(making);
  round++;
  notes.clear();
  phone?.empty();
}
async function read(of: Voice) {
  if (reading === round) return;
  const mine = (reading = round), { open, back } = PRESS_FILES[of], files = [...open, ...back];
  try {
    for (;;) {
      const next = (f: number) => !notes.has(f), file = wanted && files.includes(wanted.file) && next(wanted.file) ? wanted.file : files.find(next);
      if (file === undefined) return;
      const { uri } = await assetFile(file);
      if (mine !== round) return;
      const note = await phone!.load(decodeURI(uri.replace("file://", "")));
      if (mine !== round) return;
      notes.set(file, note);
      if (wanted?.file !== file) continue;
      if (performance.now() < wanted.until) phone!.play(note, PRESS_LEVEL);
      wanted = null;
    }
  } finally {
    if (reading === mine) reading = -1;
  }
}
function prepare(wait: number) {
  clearTimeout(making);
  if (!phone) return;
  making = setTimeout(() => {
    if (voice && pressNow() && !document.hidden) read(voice).catch(() => {}); // No sound on this phone.
  }, wait);
}

/** One sound of a theme. */
export function sound(of: Look, { note, back }: Press) {
  if (!phone || hushed() || document.hidden) return;
  const mine = pressSoundOf(of).voice;
  if (mine !== voice) {
    empty();
    voice = mine;
  }
  const files = PRESS_FILES[mine][back ? "back" : "open"], file = files[note % files.length], ready = notes.get(file);
  if (ready !== undefined) return void phone.play(ready, PRESS_LEVEL);
  wanted = { file, until: performance.now() + SOON };
  prepare(0);
}

/** Something of the app's own was pressed: its sound in the open theme, unless the person turned it off. */
export function pressed(press: Press) {
  if (look && pressNow()) sound(look, press);
}
/** A circle of the map, by its path and its place among the others: the note that the website gives it. The map says so
    itself (onCircleTouch in shared/ui/nodes/node-map.tsx) and does the touch. */
export const circlePressed = (path: string, place: number, back: boolean) => pressed({ note: (path.split("/").length + Math.max(0, place)) % 5, back });

/** The theme that is open. Its sounds are made ready; the answer lets them go. */
export function listenPress(now: Look) {
  look = now;
  const mine = pressSoundOf(now).voice;
  if (mine !== voice) empty();
  voice = mine;
  prepare(FIRST);
  // Away from the screen they cost memory for nothing.
  const seen = () => (document.hidden ? empty() : prepare(FIRST));
  // The bar at the bottom and the menu are the website's own markup, and their click says what it was on.
  const press = (e: MouseEvent) => {
    const what = pressOf(e.target);
    if (!what) return;
    tap();
    pressed(what);
  };
  document.addEventListener("visibilitychange", seen);
  document.addEventListener("click", press, true);
  return () => {
    document.removeEventListener("visibilitychange", seen);
    document.removeEventListener("click", press, true);
    empty();
    voice = null;
  };
}
