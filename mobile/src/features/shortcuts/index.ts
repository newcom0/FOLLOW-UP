// The keyboard's shortcuts: a phone has no keys to press. The chat of what is open is a button on it there. The panel of
// a person's own shortcuts is the website's.
import type { ComponentProps } from "react";
import type { Shortcuts as Web } from "@web/features/shortcuts/components/shortcuts";
export { ShortcutsButton, ShortcutsPanel, TileIcon } from "@web/features/shortcuts/components/panel";
export { tileName, useTiles, type Tile } from "@web/features/shortcuts/tiles";
export const Shortcuts: (props: ComponentProps<typeof Web>) => null = () => null;
