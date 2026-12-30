// The themes to choose from in the app: all but the planets, which are the website's alone (Yasser, 30 December 2026: "remove
// the planet theme just from the app").
import { LOOK_KEY } from "@/shared/lib/boot";
import { LOOKS, type LookInfo } from "@/shared/lib/look";

const NOT_HERE: readonly string[] = ["galaxy"];
export const looksHere: readonly LookInfo[] = LOOKS.filter((l) => !NOT_HERE.includes(l.key));

/** Who had chosen one that is not offered here (any more) gets the usual one. Before the theme is put on. */
export function onlyLooksHere() {
  const kept = localStorage.getItem(LOOK_KEY);
  if (kept && !looksHere.some((l) => l.key === kept)) localStorage.removeItem(LOOK_KEY);
}
