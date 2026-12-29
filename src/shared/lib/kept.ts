// Something of a person's own that this browser keeps, for each person apart: their priorities (marked-projects.ts), their
// folders of projects (features/projects/folders.ts). Every place that shows it changes at once, in the other tabs too.
import { useSyncExternalStore } from "react";
import { getSessionUser, useSession } from "./session";

/**
 * `prefix`: its name in the browser's storage, before the person's number. `read` makes what was saved into a clean value
 * (null: nothing was saved yet).
 */
export function keptFor<T>(prefix: string, read: (raw: string | null) => T) {
  const nothing = read(null);
  const listeners = new Set<() => void>();
  // The same value back while nothing changed, as useSyncExternalStore needs. Kept here too: a browser that refuses to save still shows it.
  const kept = new Map<number, { raw: string | null; value: T }>();

  function of(user: number | undefined): T {
    if (user === undefined) return nothing;
    const old = kept.get(user);
    let raw = old?.raw ?? null;
    try {
      raw = localStorage.getItem(prefix + user);
    } catch {}
    if (old && old.raw === raw) return old.value;
    const value = read(raw);
    kept.set(user, { raw, value });
    return value;
  }

  function subscribe(l: () => void) {
    listeners.add(l);
    // Another tab of the same person.
    const onStorage = (e: StorageEvent) => {
      if (e.key === null || e.key.startsWith(prefix)) l();
    };
    window.addEventListener("storage", onStorage);
    return () => {
      listeners.delete(l);
      window.removeEventListener("storage", onStorage);
    };
  }

  return {
    /** The signed-in person's, outside React (the right-click menu asks when it opens). */
    now: () => of(getSessionUser()?.id),
    save(value: T) {
      const user = getSessionUser()?.id;
      if (user === undefined) return;
      const raw = JSON.stringify(value);
      try {
        localStorage.setItem(prefix + user, raw);
        kept.set(user, { raw, value });
      } catch {
        // Not saved: it holds until the page is loaded again.
        kept.set(user, { raw: kept.get(user)?.raw ?? null, value });
      }
      listeners.forEach((l) => l());
    },
    /** The signed-in person's, in a component. */
    use(): T {
      const user = useSession()?.user.id;
      return useSyncExternalStore(subscribe, () => of(user), () => nothing);
    },
  };
}
