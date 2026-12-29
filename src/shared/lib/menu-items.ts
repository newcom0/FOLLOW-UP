// What a feature adds to the site's right-click menu (shared/shell/site-menu.tsx) for the thing under the mouse. The menu
// is shared code and never imports a feature: the feature gives it a function, and the menu asks that one when it opens.

/** One line of the menu; `sep` puts a thin line above it. */
export interface MenuItem {
  key: string;
  label: string;
  icon: React.ComponentType<{ size?: number; "aria-hidden"?: boolean }>;
  run: () => void | Promise<void>;
  sep?: boolean;
}

/** What was pressed. */
export interface MenuPress {
  el: Element;
  /** The place on this site its link leads to ("/tasks/4"), or, pressed beside every link and picture, the page we are on. */
  at: URL | null;
  /** The project under the mouse, itself and not something in it. */
  project: number | null;
}

type Source = (press: MenuPress) => MenuItem[];
const sources = new Set<Source>();

/** Adds items until the function it returns is called. */
export function addMenuItems(source: Source): () => void {
  sources.add(source);
  return () => void sources.delete(source);
}

export const menuItemsFor = (press: MenuPress): MenuItem[] => [...sources].flatMap((s) => s(press));
