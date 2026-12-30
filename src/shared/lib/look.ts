// The site's themes ("Appearance"). Two kinds:
// - a colour: one ink on one paper (26 December 2026). Black on white is the site's own; the others change the two
//   colours and nothing else, so every page is drawn the same way in each. The tokens are in app/nodes.css.
// - a world (27 December 2026: "make it a whole different theme, not just one colour"): its own circles and lines, many
//   colours, its own windows, and a scene that moves behind the pages (shared/scenes). One style file each,
//   app/world-<key>.css.
// - a board (30 December 2026: "a pure dashboard without a map, so when I press it, it only has a dashboard"): a world that
//   also has a frame of its own, with one page that holds the whole day, and never the map (shared/shell/board-frame.tsx,
//   features/glance).
// Saved in this browser. On <html>: data-look (none for the first), data-world on a world, and the class "dark" for a
// colour on a dark paper.
import { useSyncExternalStore } from "react";
import { BOARDS, DARK_LOOKS, LOOK_KEY, STILL_KEY, WORLDS } from "./boot";

/** The worlds that can also be the map. */
export type MapWorld = "babylon" | "christmas" | "halloween" | "iraq" | "cyberpunk" | "galaxy" | "mafia" | "baghdad";
export type Board = "glow";
export type World = MapWorld | Board;
export type Look = "ink" | "night" | "navy" | "wine" | "forest" | "onyx" | "aurora" | World;

export interface LookInfo {
  key: Look;
  ar: string;
  en: string;
  /** Its two colours, as in its styles: for its small picture, and `paper` for the bar a phone puts round the page. */
  paper: string;
  ink: string;
  /** Only for special members (shared/lib/special.ts): others see it locked. */
  special?: true;
  /** For a day of the year (Yasser, 27 December 2026: "put it in a place called special event"). For everyone. */
  event?: true;
  /** Only a dashboard, without the map: in a group of its own in the list. For everyone. */
  board?: true;
  /** Said under it in the list, before somebody chooses it. */
  note?: { ar: string; en: string };
}

export const LOOKS: LookInfo[] = [
  { key: "ink", ar: "أسود على أبيض", en: "Black on white", paper: "#f5f5f5", ink: "#211d1e" },
  { key: "night", ar: "أبيض على أسود", en: "White on black", paper: "#171415", ink: "#f3f2f2" },
  { key: "navy", ar: "كحلي", en: "Navy", paper: "#f3f5f8", ink: "#14284b" },
  { key: "wine", ar: "نبيذي", en: "Wine", paper: "#f8f4f5", ink: "#571527" },
  { key: "forest", ar: "أخضر غابي", en: "Forest", paper: "#f3f6f4", ink: "#143c2b" },
  { key: "babylon", ar: "بابل", en: "Babylon", paper: "#071633", ink: "#d9a94f" },
  { key: "mafia", ar: "المافيا", en: "Mafia", paper: "#120b08", ink: "#c22a36" },
  { key: "baghdad", ar: "بغداد الآن", en: "Baghdad now", paper: "#0d2430", ink: "#1f97a0", note: { ar: "سماء بغداد كما هي الآن: وقتها وطقسها.", en: "The sky of Baghdad as it is now: its hour and its weather." } },
  { key: "glow", ar: "وهج أخضر", en: "Green glow", paper: "#081014", ink: "#5ecb68", board: true, note: { ar: "يومك كله في صفحة واحدة، بلا خريطة.", en: "Your whole day on one page, without the map." } },
  { key: "christmas", ar: "عيد الميلاد", en: "Christmas", paper: "#0f2e35", ink: "#c4253b", event: true },
  { key: "halloween", ar: "هالووين", en: "Halloween", paper: "#150d1f", ink: "#f0831e", event: true },
  { key: "iraq", ar: "اليوم الوطني العراقي", en: "Iraqi National Day", paper: "#0c1a1c", ink: "#ce1126", event: true },
  // "Put a note for this theme that this is not ideal UX, just for showcasing", and later "put the galaxy themes as
  // premium members only" (Yasser, 27 December 2026).
  { key: "galaxy", ar: "المجرّة", en: "Galaxy", paper: "#070817", ink: "#a98bf0", special: true, note: { ar: "للعرض فقط، وليس الأنسب للاستخدام اليومي.", en: "Just for showcasing. Not ideal for daily use." } },
  { key: "cyberpunk", ar: "سايبربنك", en: "Cyberpunk", paper: "#07060f", ink: "#fcee0a", special: true },
  { key: "onyx", ar: "أسود وذهب", en: "Onyx & gold", paper: "#12100c", ink: "#e3bd5e", special: true },
  { key: "aurora", ar: "شفق قطبي", en: "Aurora", paper: "#081220", ink: "#6fe3c6", special: true },
];

export const isSpecialLook = (key: Look) => LOOKS.some((l) => l.key === key && l.special);
export const isWorld = (key: Look): key is World => WORLDS.includes(key);
export const isBoard = (key: Look): key is Board => BOARDS.includes(key);
/** A world with its own way on the map and down the side menu; a board has neither. */
export const isMapWorld = (key: Look): key is MapWorld => isWorld(key) && !isBoard(key);

const listeners = new Set<() => void>();
const subscribe = (cb: () => void) => {
  listeners.add(cb);
  return () => void listeners.delete(cb);
};
/** What was chosen while the browser refuses to store anything. */
let unsaved: Look = "ink";
let unsavedStill = false;

function savedLook(): Look {
  try {
    const v = localStorage.getItem(LOOK_KEY);
    return LOOKS.find((l) => l.key === v)?.key ?? "ink";
  } catch {
    return unsaved;
  }
}

/** Puts the chosen look on the page: the signed-in site and the sign-in page both wear it. */
export function wearLook() {
  const root = document.documentElement;
  const look = savedLook();
  root.classList.toggle("dark", DARK_LOOKS.includes(look));
  root.toggleAttribute("data-world", isWorld(look));
  if (look !== "ink") root.dataset.look = look;
  else delete root.dataset.look;
  // The colour a phone puts round the page.
  document.querySelector('meta[name="theme-color"]')?.setAttribute("content", LOOKS.find((l) => l.key === look)!.paper);
}

export function setLook(look: Look) {
  unsaved = look;
  try {
    localStorage.setItem(LOOK_KEY, look);
  } catch {
    // Storage turned off: it holds until the page is closed.
  }
  wearLook();
  listeners.forEach((l) => l());
}

export const useLook = (): Look => useSyncExternalStore(subscribe, savedLook, () => "ink");
/** The same outside React. */
export const lookNow = (): Look => savedLook();
/** Is the site only a dashboard now? */
export const useBoard = (): boolean => isBoard(useLook());

/* ── Does what moves for its looks move? The person's choice, kept in this browser. ── */

function savedStill() {
  try {
    return localStorage.getItem(STILL_KEY) === "1";
  } catch {
    return unsavedStill;
  }
}

/** The person stopped the ink of the sign-in page and the scenes of the worlds. */
export const useStill = (): boolean => useSyncExternalStore(subscribe, savedStill, () => false);

export function setStill(still: boolean) {
  unsavedStill = still;
  try {
    if (still) localStorage.setItem(STILL_KEY, "1");
    else localStorage.removeItem(STILL_KEY);
  } catch {
    // Storage turned off: it holds until the page is closed.
  }
  listeners.forEach((l) => l());
}

/** The same outside React (the map's engine). */
export const isStill = () => savedStill();
