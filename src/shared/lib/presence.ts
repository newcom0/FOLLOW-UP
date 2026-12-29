// Who is online now, for every picture of a person on the site (Yasser, 27 December 2026: "an online offline system like
// the one in discord: online, idle, offline, do not disturb… if the site is closed the member won't appear online").
// The presence feature asks the server and puts the answer here; the pictures (shared/ui/avatar.tsx), the map's circles
// and the alerts only read it, so nothing in shared/ imports a feature. Nothing is drawn until the server has said.
import { useSyncExternalStore } from "react";

/** What others see. Someone who chose to appear offline is simply offline to them. */
export type PresenceStatus = "online" | "idle" | "dnd" | "offline";
/** What a person may choose for themselves. "online" is by itself: it turns to idle when they do nothing for a while. */
export type PresenceChoice = "online" | "idle" | "dnd" | "invisible";

export interface Presence {
  user_id: number;
  status: PresenceStatus;
  /** Online (or idle, or busy): since when. Offline: when they were last here, if ever. */
  since?: string;
  /** The projects they said they work on today (only the ones the reader may see). */
  projects: { id: number; name: string; name_en?: string }[];
}

export interface MyPresence {
  choice: PresenceChoice;
  /** When the choice ends and they are simply online again; none: until they change it. */
  until?: string;
  /** The length that was chosen for it, in minutes. */
  minutes?: number;
  /** What I work on today; null: not said yet today. */
  project_ids: number[] | null;
}

export interface PresenceNow {
  people: Presence[];
  me: MyPresence;
}

let now: PresenceNow | null = null;
let byId = new Map<number, Presence>();
let said = "";
const listeners = new Set<() => void>();
const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => void listeners.delete(l);
};

/** The newest answer. The same as before tells nobody, so nothing is drawn again every half minute. */
export function setPresence(next: PresenceNow | null) {
  const text = JSON.stringify(next);
  if (text === said) return;
  said = text;
  now = next;
  byId = new Map(next?.people.map((p) => [p.user_id, p]));
  listeners.forEach((l) => l());
}

/** Everyone, and me; null until the server has said (or when it can't say yet). */
export const usePresence = () => useSyncExternalStore(subscribe, () => now, () => null);

/** One person; undefined when nothing is known of them. */
export const usePresenceOf = (id: number | undefined) =>
  useSyncExternalStore(subscribe, () => (id === undefined ? undefined : byId.get(id)), () => undefined);

/** One person's status; undefined when it isn't known. */
export const useStatusOf = (id: number | undefined) =>
  useSyncExternalStore(subscribe, () => (id === undefined ? undefined : byId.get(id)?.status), () => undefined);

/** Who said they work on this project today. */
export function useWorkingOn(projectId: number): ReadonlySet<number> {
  const now = usePresence();
  return new Set(now?.people.filter((p) => p.projects.some((x) => x.id === projectId)).map((p) => p.user_id));
}

/** I asked not to be disturbed: no sound and no window of the system, only the number on the bell. */
export const doNotDisturb = () => now?.me.choice === "dnd";

// A choice made in one tab shows in the others at once, and so does someone who comes or leaves in another tab of this
// browser. Told through the browser's storage, not a BroadcastChannel: the demo keeps the lines there too, and a message
// could arrive before the line it is about.
const NEWS = "p3.presence.news";
export function presenceChanged() {
  try {
    localStorage.setItem(NEWS, `${Date.now()}${Math.random()}`);
  } catch {}
}
export function onPresenceChange(listener: () => void) {
  const heard = (e: StorageEvent) => e.key === NEWS && listener();
  window.addEventListener("storage", heard);
  return () => window.removeEventListener("storage", heard);
}
