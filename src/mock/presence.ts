// What the demo server knows of who is online: kept in this browser's storage, apart from the rest of the demo data,
// because every open tab writes to it every half minute and that must not make every screen load again. Each person has an
// entry of their own: two tabs that write at the same moment are two people, and neither writes over the other. Only the
// demo build loads it.
//
// Two tabs of one browser can be two people, and each sees the other come and go. Someone who never signed in here has an
// example status, so the demo is not a list of people who are all away; from their first sign-in in this browser on,
// only what is true counts.
import type { PresenceLine } from "@/features/presence";
import { today } from "@/shared/lib/utils";

const KEY = "p3.mock.presence.";

export interface PersonPresence {
  line: PresenceLine;
  /** What they said they work on, and on which day. */
  today?: { day: string; project_ids: number[] };
}

/** Undefined: they never signed in here (or the demo started again). */
export function readPerson(id: number): PersonPresence | undefined {
  try {
    const saved = JSON.parse(localStorage.getItem(KEY + id) ?? "null") as PersonPresence | null;
    return saved?.line?.tabs ? saved : undefined;
  } catch {
    return undefined;
  }
}

export function savePerson(id: number, person: PersonPresence) {
  try {
    localStorage.setItem(KEY + id, JSON.stringify(person));
  } catch {}
}

/** The demo starts again: nobody was here, except who is here now (their tab says so within half a minute). */
export function clearPresence(ids: number[]) {
  try {
    ids.forEach((id) => localStorage.removeItem(KEY + id));
  } catch {}
}

/** The example people: their status, since how many minutes, and what they work on. */
export const EXAMPLES: Record<number, { status: "online" | "idle" | "dnd" | "offline"; minutes: number; project_ids: number[] }> = {
  1: { status: "online", minutes: 48, project_ids: [] },
  2: { status: "online", minutes: 96, project_ids: [1, 2] },
  3: { status: "idle", minutes: 121, project_ids: [1] },
  4: { status: "dnd", minutes: 74, project_ids: [1] },
  5: { status: "online", minutes: 133, project_ids: [1] },
  6: { status: "offline", minutes: 37, project_ids: [2] },
  7: { status: "online", minutes: 61, project_ids: [1, 3] },
  8: { status: "offline", minutes: 190, project_ids: [] },
  9: { status: "offline", minutes: 1130, project_ids: [] },
};

/** The projects someone said they work on today; null: they have not said. */
export function todayOf(id: number, person = readPerson(id)): number[] | null {
  if (person?.today?.day === today()) return person.today.project_ids;
  return person ? null : (EXAMPLES[id]?.project_ids ?? null);
}
