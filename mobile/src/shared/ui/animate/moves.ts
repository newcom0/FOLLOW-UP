// The website's small movements of its menu, tabs and numbers (Animate UI) are for a mouse and a browser: the app has the
// phone's own. Here they are never there, so the website's parts stand still and the `motion` package stays out of the app.
import type { Moves } from "@web/shared/ui/animate/moves";

export function warmMoves() {}
export const useMoves = (): Moves | null => null;
