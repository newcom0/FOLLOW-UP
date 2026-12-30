import type { Look } from "@/shared/lib/look";
import type { Pen } from "../pen";
import { babylonKnot, babylonLink } from "./babylon";
import { baghdadKnot, baghdadLink } from "./baghdad";
import type { Knot } from "./base";
import { christmasKnot, christmasLink } from "./christmas";
import { cyberpunkKnot, cyberpunkLink } from "./cyberpunk";
import { galaxyKnot, galaxyLink } from "./galaxy";
import { halloweenKnot, halloweenLink } from "./halloween";
import { iraqKnot, iraqLink } from "./iraq";

export type { Knot } from "./base";

/** This theme has lines of its own, not the sticky arms. */
export function dressed(look: Look): boolean {
  "worklet";
  return look === "babylon" || look === "christmas" || look === "halloween" || look === "iraq" || look === "cyberpunk" || look === "galaxy" || look === "baghdad";
}

/** The line between two circles, `t` seconds into the world's own time. */
export function dressLink(look: Look, pen: Pen, a: Knot, b: Knot, kind: Knot["arm"], t: number, seed: number, bend: number) {
  "worklet";
  if (look === "babylon") babylonLink(pen, a, b, kind, t, seed);
  else if (look === "christmas") christmasLink(pen, a, b, kind, t, seed);
  else if (look === "halloween") halloweenLink(pen, a, b, kind, t, seed);
  else if (look === "iraq") iraqLink(pen, a, b, kind, t, seed);
  else if (look === "cyberpunk") cyberpunkLink(pen, a, b, kind, t, seed, bend);
  else if (look === "galaxy") galaxyLink(pen, a, b, kind, t, seed);
  else if (look === "baghdad") baghdadLink(pen, a, b, kind, t, seed);
}

/** Round a circle, under it. `from`: the one it hangs on. */
export function dressKnot(look: Look, pen: Pen, k: Knot, from: Knot | null, t: number, seed: number) {
  "worklet";
  if (look === "babylon") babylonKnot(pen, k, t);
  else if (look === "christmas") christmasKnot(pen, k, from, t);
  else if (look === "halloween") halloweenKnot(pen, k, t, seed);
  else if (look === "iraq") iraqKnot(pen, k, t);
  else if (look === "cyberpunk") cyberpunkKnot(pen, k, t, seed);
  else if (look === "galaxy") galaxyKnot(pen, k, t);
  else if (look === "baghdad") baghdadKnot(pen, k, t, seed);
}
