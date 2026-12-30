// The themes to choose from in the app. The ones that are only a dashboard have a frame of their own on the website
// (src/shared/shell/board-frame.tsx), which the app doesn't draw yet; nor the city of Baghdad, which is made of pictures;
// and the planets are the website's alone (Yasser, 30 December 2026: "remove the planet theme just from the app").
import { LOOK_KEY } from "@/shared/lib/boot";
import { isBoard, LOOKS, type LookInfo } from "@/shared/lib/look";

const NOT_HERE: readonly string[] = ["galaxy", "baghdad"];
export const looksHere: readonly LookInfo[] = LOOKS.filter((l) => !isBoard(l.key) && !NOT_HERE.includes(l.key));

/** Who had chosen one that is not offered here (any more) gets the usual one. Before the theme is put on. */
export function onlyLooksHere() {
  const kept = localStorage.getItem(LOOK_KEY);
  if (kept && !looksHere.some((l) => l.key === kept)) localStorage.removeItem(LOOK_KEY);
}
