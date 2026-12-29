// What can be done with a thing of the site that is held (on the website: its right-click menu): a project becomes a
// priority, and what the features add for it (a project's folder, a task's track, a track's name and lead). The page's own
// things show it in a list from the bottom (../shell/site-menu.tsx), the map's circles in their card (../ui/nodes/details.tsx).
import { Star, StarOff } from "lucide-react";
import { flipMark, isMarked } from "@/shared/lib/marked-projects";
import { menuItemsFor, type MenuItem } from "@/shared/lib/menu-items";
import { projectIn } from "@web/shared/shell/site-menu";

type Tr = (ar: string, en: string) => string;

/** Nothing around it says what it is: a circle of the map, which is known by its address alone. */
const ALONE = { closest: () => null } as unknown as Element;

export function heldItems(tr: Tr, { to, el = ALONE, project }: { /** Where it leads. */ to?: string | null; el?: Element; /** What stands around it says that it is this one. */ project?: number }): MenuItem[] {
  const id = (to && projectIn(to)) || project || null, on = !!id && isMarked(id);
  return [
    ...(id ? [{ key: "priority", label: on ? tr("أزل أولوية المشروع", "Remove the project's priority") : tr("اجعل المشروع أولوية", "Make the project a priority"), icon: on ? StarOff : Star, run: () => void flipMark(id) }] : []),
    ...menuItemsFor({ el, at: to ? new URL(to, location.href) : null, project: id }),
  ];
}
