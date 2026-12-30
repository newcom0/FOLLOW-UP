// Movement from Animate UI (animate-ui.com, Yasser, 30 December 2026: "use animate ui in our dashboard just to make
// things better"). Animate UI is code one copies and fits to one's own parts, so ./moving.ts holds its movements for ours.
// They come a moment after the page (`warmMoves`, app/(signed-in)/background.tsx), never with it. Until then, and for
// whoever asked for less movement, `useMoves` is null: every part stands still and looks the same. The phone app has its
// own copy of this file (mobile/src/shared/ui/animate/moves.ts), where it is always null.
import { useSyncExternalStore } from "react";
import { useStill } from "@/shared/lib/look";

export type Moves = typeof import("./moving");

const LESS = "(prefers-reduced-motion: reduce)";
let moves: Moves | null = null;
let asked: Promise<void> | null = null;
const listeners = new Set<() => void>();

function subscribe(cb: () => void) {
  const less = window.matchMedia(LESS);
  listeners.add(cb);
  less.addEventListener("change", cb);
  return () => {
    listeners.delete(cb);
    less.removeEventListener("change", cb);
  };
}
const read = () => (window.matchMedia(LESS).matches ? null : moves);

/** Downloads the movements now, once. Without a connection nothing moves, and the next one who asks tries again. */
export function warmMoves() {
  asked ??= import("./moving").then(
    (loaded) => {
      moves = loaded;
      listeners.forEach((l) => l());
    },
    () => {
      asked = null;
    },
  );
}

/** The movements, or null while they are not here or not wanted. */
export function useMoves(): Moves | null {
  const still = useStill();
  const here = useSyncExternalStore(subscribe, read, () => null);
  return still ? null : here;
}
