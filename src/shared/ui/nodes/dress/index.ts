import type { World } from "@/shared/lib/look";
import type { Dress } from "./base";

export type { Dress, Knot } from "./base";

/** Each world's lines and rings, downloaded when it is worn. */
export const DRESS: Record<World, () => Promise<{ dress: Dress }>> = {
  babylon: () => import("./babylon"),
  christmas: () => import("./christmas"),
  halloween: () => import("./halloween"),
  iraq: () => import("./iraq"),
  cyberpunk: () => import("./cyberpunk"),
};
