import type { MapWorld } from "@/shared/lib/look";
import type { Dress } from "./base";

export type { Dress, Knot, Layer, Mist, Orb, View } from "./base";

/** The worlds whose circles stand free in space: until their file is here nothing is shown, so that no line is ever seen. */
export const FREE: readonly MapWorld[] = ["galaxy"];

/** Each world's lines and rings, downloaded when it is worn. */
export const DRESS: Record<MapWorld, () => Promise<{ dress: Dress }>> = {
  babylon: () => import("./babylon"),
  christmas: () => import("./christmas"),
  halloween: () => import("./halloween"),
  iraq: () => import("./iraq"),
  cyberpunk: () => import("./cyberpunk"),
  galaxy: () => import("./galaxy"),
  mafia: () => import("./mafia"),
  baghdad: () => import("./baghdad"),
};
