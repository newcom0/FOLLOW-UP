// The projects a person made a priority of theirs (Yasser, 29 December 2026: "I want here the ability to highlight a
// project that I'm interested in", "it should be both in the map and in the dashboard, and it's called priority"): a star
// on the project's circle or card, a ring round it and its name on a plate, and it stands first in the list. Nobody else
// sees it, and it is not the project's own level (high, medium, low), which is the same for everyone. It is kept in this
// browser (./kept.ts) and, once the server has a place for it, in the person's account (features/projects/kept-sync.ts). The map, the cards, the project's window and the right-click menu all use this one list.
import { keptFor } from "./kept";

const NONE: readonly number[] = [];

/** What was saved, as a clean list: anything that is not a project's number is left out. */
export function parseMarks(raw: string | null): readonly number[] {
  if (!raw) return NONE;
  try {
    const list: unknown = JSON.parse(raw);
    return Array.isArray(list) ? [...new Set(list.filter((x): x is number => Number.isInteger(x) && x > 0))] : NONE;
  } catch {
    return NONE;
  }
}

/** The priorities first; both groups keep their own order. */
export const markedFirst = <T extends { id: number }>(list: T[], marks: readonly number[]): T[] => (marks.length ? [...list.filter((p) => marks.includes(p.id)), ...list.filter((p) => !marks.includes(p.id))] : list);

const kept = keptFor("p3.marked-projects.", parseMarks);

/** Is it a priority of the signed-in person? */
export const isMarked = (project: number) => kept.now().includes(project);

/** Makes a project a priority of the signed-in person, or no longer one. */
export function flipMark(project: number) {
  const old = kept.now();
  kept.save(old.includes(project) ? old.filter((id) => id !== project) : [...old, project]);
  flips.forEach((l) => l());
}

const flips = new Set<() => void>();
/** Tells `l` about every priority that is set or taken away here, in this tab. */
export function onFlip(l: () => void) {
  flips.add(l);
  return () => void flips.delete(l);
}
/** All of them, outside React; and a whole new list, from the account. */
export const marksNow = kept.now;
export const keepMarks = (marks: readonly number[]) => kept.save(marks);

/** The signed-in person's priorities. The lists put them first at once ("the priority ones should be on top", 29 December 2026). */
export const useMarkedProjects = kept.use;
