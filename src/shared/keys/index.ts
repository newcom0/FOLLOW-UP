// The keyboard: which keys do what, what each person chose for themself, and the one listener that hears them.
import { opened } from "@/shared/lib/opened";
export { Caps } from "./caps";
export { canBeUsed, clash, comboOf, inTwo, type Combo } from "./combo";
export { COMMANDS, commandsFor, pageCommand, TILE_KEYS, tileCommand, type Command, type Group } from "./commands";
export { isTyping, stopWaiting, useCommand, useWaiting } from "./press";
export { keysOf, resetKeys, setKeys, takenBy, useChosenKeys, useKeysOf } from "./store";

const window_ = opened();
/** The window with all the shortcuts, opened from the search, the account menu and the "?" key. */
export const openKeys = () => window_.open(true);
export const closeKeys = window_.close;
export const useKeysOpen = () => window_.useOpen() !== null;
