// The projects a person made a priority of theirs (Yasser, 29 December 2026: "I want here the ability to highlight a
// project that I'm interested in", "it should be both in the map and in the dashboard, and it's called priority"): a star
// on the project's circle or card, a ring round it and its name on a plate, and it stands first in the list. Nobody else
// sees it, and it is not the project's own level (high, medium, low), which is the same for everyone. It is kept in this browser, for each person apart, as the design and
// the theme are. The map, the cards, the project's window and the right-click menu all use this one list.
import { useSyncExternalStore } from "react";
import { getSessionUser, useSession } from "./session";

const KEY = "p3.marked-projects.";
const NONE: readonly number[] = [];
const listeners = new Set<() => void>();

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

// The same list back while nothing changed, as useSyncExternalStore needs. Kept here too: a browser that refuses to save still shows it.
const kept = new Map<number, { raw: string | null; marks: readonly number[] }>();
function marksOf(user: number | undefined): readonly number[] {
  if (user === undefined) return NONE;
  const old = kept.get(user);
  let raw = old?.raw ?? null;
  try {
    raw = localStorage.getItem(KEY + user);
  } catch {}
  if (old && old.raw === raw) return old.marks;
  const marks = parseMarks(raw);
  kept.set(user, { raw, marks });
  return marks;
}

function subscribe(l: () => void) {
  listeners.add(l);
  // Another tab of the same person.
  const onStorage = (e: StorageEvent) => {
    if (e.key === null || e.key.startsWith(KEY)) l();
  };
  window.addEventListener("storage", onStorage);
  return () => {
    listeners.delete(l);
    window.removeEventListener("storage", onStorage);
  };
}

/** Is it a priority of the signed-in person? Outside React (the right-click menu asks when it opens). */
export const isMarked = (project: number) => marksOf(getSessionUser()?.id).includes(project);

/** Makes a project a priority of the signed-in person, or no longer one. */
export function flipMark(project: number) {
  const user = getSessionUser()?.id;
  if (user === undefined) return;
  const old = marksOf(user);
  const marks = old.includes(project) ? old.filter((id) => id !== project) : [...old, project];
  const raw = JSON.stringify(marks);
  try {
    localStorage.setItem(KEY + user, raw);
    kept.set(user, { raw, marks });
  } catch {
    // Not saved: it holds until the page is loaded again.
    kept.set(user, { raw: kept.get(user)?.raw ?? null, marks });
  }
  listeners.forEach((l) => l());
}

/** The signed-in person's priorities. The lists put them first at once ("the priority ones should be on top", 29 December 2026). */
export function useMarkedProjects(): readonly number[] {
  const user = useSession()?.user.id;
  return useSyncExternalStore(subscribe, () => marksOf(user), () => NONE);
}
