// Is the music on, how loud, and which piece in each theme: the person's choice, kept in this browser and the same in all
// its tabs.
import { useSyncExternalStore } from "react";
import type { Look } from "@/shared/lib/look";
import { pieceOf, piecesOf } from "./pieces";

export const MUSIC_KEY = "p3.music";
/** Soft: it is under the work, not over it. */
export const SOFT = 0.35;

export interface MusicChoice {
  on: boolean;
  /** 0 to 1. */
  volume: number;
  /** The piece chosen in a theme, by its id; a theme that is not here plays its first. */
  pieces: Partial<Record<Look, string>>;
  /** The person has chosen something. Until then nothing plays by itself. */
  asked: boolean;
}

const NOT_ASKED: MusicChoice = { on: false, volume: SOFT, pieces: {}, asked: false };

/** Only pieces that exist, each in its own theme. */
const known = (stored: unknown): MusicChoice["pieces"] =>
  stored && typeof stored === "object" ? Object.fromEntries(Object.entries(stored).filter(([look, id]) => piecesOf(look as Look).some((p) => p.id === id))) : {};

/** What was stored, or "nothing was chosen" for anything else. */
export function readChoice(text: string | null): MusicChoice {
  try {
    const { on, volume, pieces } = JSON.parse(text ?? "") as { on?: unknown; volume?: unknown; pieces?: unknown };
    if (typeof on !== "boolean") return NOT_ASKED;
    return { on, volume: typeof volume === "number" && volume >= 0 && volume <= 1 ? volume : SOFT, pieces: known(pieces), asked: true };
  } catch {
    return NOT_ASKED;
  }
}

/** A theme was picked: its music starts for someone who never said anything about music. Who turned it off keeps it off. */
export const afterPick = (now: MusicChoice, look: Look): Partial<MusicChoice> | null => (!now.asked && pieceOf(look) ? { on: true } : null);

const listeners = new Set<() => void>();
const tell = () => listeners.forEach((l) => l());
/** What was chosen while the browser refuses to store anything. */
let unsaved: string | null = null;
let last: { text: string | null; choice: MusicChoice } = { text: null, choice: NOT_ASKED };

export function musicNow(): MusicChoice {
  let text = unsaved;
  try {
    text = localStorage.getItem(MUSIC_KEY);
  } catch {
    // Storage turned off: what was chosen holds until the page is closed.
  }
  if (text !== last.text) last = { text, choice: readChoice(text) };
  return last.choice;
}

export function setMusic(change: Partial<Omit<MusicChoice, "asked">>) {
  const { on, volume, pieces } = { ...musicNow(), ...change };
  unsaved = JSON.stringify({ on, volume, pieces });
  try {
    localStorage.setItem(MUSIC_KEY, unsaved);
  } catch {
    // As above.
  }
  tell();
}

/** This piece, from now on, in this theme. Whoever picks one wants to hear it. */
export function pickPiece(look: Look, id: string) {
  const { volume, pieces } = musicNow();
  setMusic({ on: true, volume: volume || SOFT, pieces: { ...pieces, [look]: id } });
}

export function pickedTheme(look: Look) {
  const change = afterPick(musicNow(), look);
  if (change) setMusic(change);
}

const subscribe = (l: () => void) => {
  const other = (e: StorageEvent) => (e.key === MUSIC_KEY || e.key === null) && l();
  listeners.add(l);
  window.addEventListener("storage", other);
  return () => {
    listeners.delete(l);
    window.removeEventListener("storage", other);
  };
};
export const useMusic = (): MusicChoice => useSyncExternalStore(subscribe, musicNow, () => NOT_ASKED);
