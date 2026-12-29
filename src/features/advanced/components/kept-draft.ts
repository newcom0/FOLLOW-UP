// What someone changed in the advanced settings or in the roles and has not saved yet. On the Nodes map one press leads to
// another node, so there it waits for them while the site is open (`keep`); on the site's pages leaving drops it.
import { useCallback, useState, useSyncExternalStore } from "react";
import { useUser } from "@/shared/lib/session";

/** `from`: what was saved when it was last changed, `to`: how this person wants it. */
export interface Draft<T> {
  from: T;
  to: T;
}
type DraftOf = "settings" | "roles";

const kept = new Map<string, Draft<unknown>>();
const listeners = new Set<() => void>();
const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => {
    listeners.delete(l);
  };
};
const none = () => null;

/** useState for a draft (null: nothing changed). Each person has their own. */
export function useKeptDraft<T>(of: DraftOf, keep: boolean): [Draft<T> | null, (draft: Draft<T> | null) => void] {
  const key = `${useUser().id}/${of}`;
  const waiting = useSyncExternalStore(subscribe, () => (kept.get(key) as Draft<T> | undefined) ?? null, none);
  const [here, setHere] = useState<Draft<T> | null>(null);
  const set = useCallback(
    (draft: Draft<T> | null) => {
      if (!keep) return setHere(draft);
      if (draft) kept.set(key, draft);
      else kept.delete(key);
      listeners.forEach((l) => l());
    },
    [key, keep],
  );
  return [keep ? waiting : here, set];
}

/** Does something of theirs wait to be saved? */
export function useDraftWaits(of: DraftOf): boolean {
  const key = `${useUser().id}/${of}`;
  return useSyncExternalStore(
    subscribe,
    () => kept.has(key),
    () => false,
  );
}
