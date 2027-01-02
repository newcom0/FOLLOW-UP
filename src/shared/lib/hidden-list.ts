// What a person put out of their own sight in a list they have: their old requests (features/monitoring/hidden.ts), the
// old announcements (features/announcements/hidden.ts). Each person's own, in this browser and in their account; the
// thing itself stays as it is, and nobody else's list changes.
import { useMemo } from "react";
import { inAccount, useFromAccount } from "./in-account";
import { keptFor } from "./kept";

/** The number of the thing, and how new it was when it was hidden. */
export type Hidden = Record<string, string>;
/** The oldest fall out first: nobody hides this many. */
export const MOST_HIDDEN = 500;

export function readHidden(raw: string | null): Hidden {
  try {
    const saved: unknown = JSON.parse(raw ?? "{}");
    if (!saved || typeof saved !== "object" || Array.isArray(saved)) return {};
    return Object.fromEntries(Object.entries(saved).filter(([id, at]) => /^\d+$/.test(id) && typeof at === "string").slice(-MOST_HIDDEN));
  } catch {
    return {};
  }
}

export interface HiddenListOptions<T> {
  /** Its name in the browser's storage. */
  name: string;
  /** The time of the last news on it ("": none yet). Newer than when it was hidden: it comes back by itself, so nothing is missed. */
  news: (item: T) => string;
  ask: () => Promise<Hidden>;
  send: (hidden: Hidden) => Promise<unknown>;
}

export function hiddenList<T extends { id: number }>({ name, news, ask, send }: HiddenListOptions<T>) {
  const isHidden = (hidden: Hidden, item: T) => hidden[item.id] === news(item);
  const withHidden = (hidden: Hidden, list: T[]): Hidden => ({ ...hidden, ...Object.fromEntries(list.map((x) => [x.id, news(x)])) });
  const withoutHidden = (hidden: Hidden, list: T[]): Hidden => {
    const back = new Set(list.map((x) => String(x.id)));
    return Object.fromEntries(Object.entries(hidden).filter(([id]) => !back.has(id)));
  };

  const store = keptFor<Hidden>(`p3.${name}.`, readHidden);
  const account = inAccount<Hidden>({
    state: `p3.${name}-in-account.`,
    here: store.now,
    keep: store.save,
    ask: () => ask().then((h) => readHidden(JSON.stringify(h))),
    // The server refuses more than it keeps.
    send: (h) => send(readHidden(JSON.stringify(h))),
    // Hidden on two devices at different news: the later one is the one that was seen.
    join: (there, here) => ({ ...there, ...Object.fromEntries(Object.entries(here).filter(([id, at]) => at >= (there[id] ?? ""))) }),
    same: (a, b) => {
      const ids = Object.keys(a);
      return ids.length === Object.keys(b).length && ids.every((id) => a[id] === b[id]);
    },
  });
  // No net, or not on the server: this browser's own list stays as it is.
  const askAccount = () => void account.bring().catch(() => {});
  function save(next: Hidden) {
    store.save(next);
    account.changed();
  }
  const hide = (items: T[]) => save(withHidden(store.now(), items));
  const show = (items: T[]) => save(withoutHidden(store.now(), items));

  /** The list in two: what is in sight and what was put away, and the ways between. */
  function useHiddenList(list: T[]) {
    const hidden = store.use();
    // Asked for only where the list is shown.
    useFromAccount(askAccount);
    return useMemo(() => ({ seen: list.filter((x) => !isHidden(hidden, x)), away: list.filter((x) => isHidden(hidden, x)), hide, show }), [list, hidden]);
  }
  return { isHidden, withHidden, withoutHidden, bring: account.bring, useHiddenList };
}
