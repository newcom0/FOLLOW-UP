// A list of a person's own that this browser keeps (./kept.ts) and their account keeps too, so it is the same wherever
// they sign in: their priorities (features/projects/kept-sync.ts), the requests they hid (features/monitoring/hidden.ts).
// While the server has no call for it, it answers 404: the list stays in the browser, and the first visit after the call
// is there sends it up.
import { useCallback, useEffect, useRef } from "react";
import { ApiError } from "@/shared/api";
import { usePoll } from "./poll";
import { getSessionUser, useSession } from "./session";

export interface OwnList<T> {
  /** Its name in the browser's storage, before the person's number: does the account have what is here? */
  state: string;
  here(): T;
  /** What the account says, for this browser. */
  keep(value: T): void;
  ask(): Promise<T>;
  send(value: T): Promise<unknown>;
  /** The first time: what is there and what is here, together. */
  join(there: T, here: T): T;
  same(a: T, b: T): boolean;
}
/** null: never sent from this browser. "late": something here is not in the account yet. "same": what the account says counts. */
type State = "late" | "same" | null;

export function inAccount<T>(list: OwnList<T>) {
  const kept = new Map<number, State>();
  function stateOf(user: number): State {
    try {
      const v = localStorage.getItem(list.state + user);
      return v === "late" || v === "same" ? v : null;
    } catch {
      return kept.get(user) ?? null;
    }
  }
  function say(user: number, state: "late" | "same") {
    kept.set(user, state);
    try {
      localStorage.setItem(list.state + user, state);
    } catch {}
  }
  /** The server has no such call: not asked again until the page is opened anew. */
  let nowhere = false;
  /** Goes up with every change the person makes. */
  let changes = 0;
  let wait: ReturnType<typeof setTimeout> | undefined;

  /** Makes both equal: the account's list comes here, what is only here goes there. */
  async function bring() {
    const user = getSessionUser()?.id;
    if (user === undefined || nowhere) return;
    const before = changes, state = stateOf(user);
    let there: T;
    try {
      there = await list.ask();
    } catch (e) {
      if (e instanceof ApiError && e.status === 404) nowhere = true;
      throw e;
    }
    // Signed out, or changed while it was asked: that change sends the list itself.
    if (getSessionUser()?.id !== user || before !== changes) return;
    const here = list.here(), all = state === "same" ? there : state === "late" ? here : list.join(there, here);
    if (!list.same(all, there)) await list.send(all);
    if (getSessionUser()?.id !== user || before !== changes) return;
    if (!list.same(all, here)) list.keep(all);
    say(user, "same");
  }

  /** The person changed it here: a moment after the last change it goes to the account. */
  function changed() {
    const user = getSessionUser()?.id;
    changes++;
    if (user === undefined || nowhere) return;
    // From now on this browser's list is the newer one. (Never sent before: both together, once.)
    if (stateOf(user)) say(user, "late");
    clearTimeout(wait);
    // Not reached: it stays "late" and goes with the next visit.
    wait = setTimeout(() => void bring().catch(() => {}), 400);
  }
  return { bring, changed, stop: () => clearTimeout(wait) };
}

/** Not again so soon: coming back to a window says so twice. */
const SOON = 10_000;
/**
 * Brings what the account has when the site opens, when somebody comes back to it, and every few minutes, so what was
 * changed on another device is here too. `bring` stays the same function. Used where the list is shown, or once by
 * something that is always there.
 */
export function useFromAccount(bring: () => void) {
  const user = useSession()?.user.id;
  const last = useRef(0);
  const again = useCallback(() => {
    if (Date.now() - last.current < SOON) return;
    last.current = Date.now();
    bring();
  }, [bring]);
  useEffect(() => {
    if (!user) return;
    last.current = 0;
    again();
  }, [user, again]);
  usePoll(again, 5 * 60_000, !!user);
}
