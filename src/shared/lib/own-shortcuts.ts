import { opened } from "./opened";

const window_ = opened();
/** The window where a person chooses their own shortcuts (features/shortcuts): opened from the panel, the top row and the account menu. */
export const openTiles = () => window_.open(true);
export const closeTiles = window_.close;
export const useTilesOpen = () => window_.useOpen() !== null;
