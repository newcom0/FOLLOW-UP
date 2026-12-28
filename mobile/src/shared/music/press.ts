// The sound of a pressed circle on the phone. The website makes it at the moment of the press (src/shared/music/press.ts);
// a phone's app can't, so the same sounds were made once, by the same code, and packed (scripts/make-press-sounds.mjs).
// The notes of the open theme wait in ready players, so a press is heard at once; the other themes' are not even loaded.
import { createAudioPlayer, type AudioPlayer } from "expo-audio";
import type { Look } from "@/shared/lib/look";
import { tap } from "@/shared/phone/haptics";
import "@/shared/phone/sound-mode";
import { pressNow } from "./press-choice";
import { PRESS_FILES, PRESS_LEVEL } from "./press-files";
import { pressOf, pressSoundOf, type Press, type Voice } from "./press-notes";
import { hushed } from "./player";

/** The theme's first drawing comes before its sounds, and then they come one by one: none of it may be felt. */
const FIRST = 900, NEXT = 90;

const ready = new Map<number, AudioPlayer>();
let voice: Voice | null = null;
let look: Look | null = null;
let making: ReturnType<typeof setTimeout> | undefined;

function playerOf(file: number): AudioPlayer {
  let player = ready.get(file);
  if (!player) {
    const made = (player = createAudioPlayer(file, { updateInterval: 60_000 }));
    made.volume = PRESS_LEVEL;
    // Back at its beginning as soon as it is over: from there it starts quickest.
    made.addListener("playbackStatusUpdate", ({ didJustFinish }) => {
      if (!didJustFinish || ready.get(file) !== made) return;
      made.pause();
      void made.seekTo(0).catch(() => {});
    });
    ready.set(file, made);
  }
  return player;
}
function empty() {
  clearTimeout(making);
  for (const player of ready.values()) player.release();
  ready.clear();
}
/** One after another, the notes that are not there yet. */
function prepare(wait: number) {
  clearTimeout(making);
  making = setTimeout(() => {
    if (!voice || !pressNow() || document.hidden) return;
    const { open, back } = PRESS_FILES[voice], file = [...open, ...back].find((f) => !ready.has(f));
    if (file === undefined) return;
    playerOf(file);
    prepare(NEXT);
  }, wait);
}

/** One sound of a theme. */
export function sound(of: Look, { note, back }: Press) {
  if (hushed() || document.hidden) return;
  try {
    const mine = pressSoundOf(of).voice;
    if (mine !== voice) {
      empty();
      voice = mine;
    }
    const files = PRESS_FILES[mine][back ? "back" : "open"], player = playerOf(files[note % files.length]);
    // Pressed again while it still rings, or after it has: from its beginning.
    if (player.playing || player.currentTime > 0) void player.seekTo(0).catch(() => {});
    player.play();
    if (ready.size < 2) prepare(NEXT);
  } catch {
    // No sound on this phone.
  }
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
  // Away from the screen the players cost memory for nothing.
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
