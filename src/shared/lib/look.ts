// The signed-in site's colours: one ink on one paper (26 December 2026). Black on white is the site's own; the others
// change the two colours and nothing else, so every page is drawn the same way in each. Saved in this browser. On <html>:
// data-look (none for the first), and the class "dark" for a dark paper. The tokens are in app/nodes.css.
import { useSyncExternalStore } from "react";
import { DARK_LOOKS, LOOK_KEY } from "./boot";

export type Look = "ink" | "night" | "navy" | "wine" | "forest" | "onyx" | "aurora";

interface LookInfo {
  key: Look;
  ar: string;
  en: string;
  /** Its two colours, as in nodes.css: for the small picture in the "Appearance" window. */
  paper: string;
  ink: string;
  /** Only for special members (shared/lib/special.ts): others see it locked. */
  special?: true;
}

export const LOOKS: LookInfo[] = [
  { key: "ink", ar: "أسود على أبيض", en: "Black on white", paper: "#f5f5f5", ink: "#211d1e" },
  { key: "night", ar: "أبيض على أسود", en: "White on black", paper: "#171415", ink: "#f3f2f2" },
  { key: "navy", ar: "كحلي", en: "Navy", paper: "#f3f5f8", ink: "#14284b" },
  { key: "wine", ar: "نبيذي", en: "Wine", paper: "#f8f4f5", ink: "#571527" },
  { key: "forest", ar: "أخضر غابي", en: "Forest", paper: "#f3f6f4", ink: "#143c2b" },
  { key: "onyx", ar: "أسود وذهب", en: "Onyx & gold", paper: "#12100c", ink: "#e3bd5e", special: true },
  { key: "aurora", ar: "شفق قطبي", en: "Aurora", paper: "#081220", ink: "#6fe3c6", special: true },
];

export const isSpecialLook = (key: Look) => LOOKS.some((l) => l.key === key && l.special);

const listeners = new Set<() => void>();
/** What was chosen while the browser refuses to store anything. */
let unsaved: Look = "ink";

function savedLook(): Look {
  try {
    const v = localStorage.getItem(LOOK_KEY);
    return LOOKS.find((l) => l.key === v)?.key ?? "ink";
  } catch {
    return unsaved;
  }
}

/** Puts the person's look on the page. `signedIn` false: the sign-in page, which is always the night of its own. */
export function wearLook(signedIn: boolean) {
  const root = document.documentElement;
  const look = savedLook();
  root.classList.toggle("dark", !signedIn || DARK_LOOKS.includes(look));
  if (signedIn && look !== "ink") root.dataset.look = look;
  else delete root.dataset.look;
  // The colour a phone puts round the page.
  const paper = signedIn ? LOOKS.find((l) => l.key === look)!.paper : "#05081a";
  document.querySelector('meta[name="theme-color"]')?.setAttribute("content", paper);
}

export function setLook(look: Look) {
  unsaved = look;
  try {
    localStorage.setItem(LOOK_KEY, look);
  } catch {
    // Storage turned off: it holds until the page is closed.
  }
  wearLook(true);
  listeners.forEach((l) => l());
}

export function useLook(): Look {
  return useSyncExternalStore(
    (cb) => {
      listeners.add(cb);
      return () => listeners.delete(cb);
    },
    savedLook,
    () => "ink",
  );
}
