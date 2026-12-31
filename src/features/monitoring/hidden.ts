// Old requests a person put out of sight on «طلباتي» (Yasser, 31 December 2026: "I should be able to hide old requests").
// Kept on this device, for each person apart: the server has no "hide", and nobody else's list changes.
import { useMemo } from "react";
import { keptFor } from "@/shared/lib/kept";
import { answeredAt, isAnswered } from "./rules";
import type { MonitorNote } from "./types";

/** The request's number, and the answer it had when it was hidden. */
export type HiddenRequests = Record<string, string>;
/** The oldest fall out first: nobody has this many requests. */
const MOST = 500;

/** The answer a request has now ("": none yet). Another answer is news. */
const answerNow = (n: MonitorNote) => (isAnswered(n) ? (answeredAt(n) ?? "done") : "");

export function readHidden(raw: string | null): HiddenRequests {
  try {
    const saved: unknown = JSON.parse(raw ?? "{}");
    if (!saved || typeof saved !== "object" || Array.isArray(saved)) return {};
    return Object.fromEntries(Object.entries(saved).filter(([id, at]) => /^\d+$/.test(id) && typeof at === "string").slice(-MOST));
  } catch {
    return {};
  }
}

/** Hidden, and nothing new since: one that gets an answer comes back by itself, so no answer is missed. */
export const isHidden = (hidden: HiddenRequests, n: MonitorNote) => hidden[n.id] === answerNow(n);
export const withHidden = (hidden: HiddenRequests, list: MonitorNote[]): HiddenRequests => ({ ...hidden, ...Object.fromEntries(list.map((n) => [n.id, answerNow(n)])) });
export const withoutHidden = (hidden: HiddenRequests, list: MonitorNote[]): HiddenRequests => {
  const back = new Set(list.map((n) => String(n.id)));
  return Object.fromEntries(Object.entries(hidden).filter(([id]) => !back.has(id)));
};

const store = keptFor<HiddenRequests>("p3.hidden-requests.", readHidden);

/** A person's requests in two: those in sight and those put away, with what is finished among the first, and the ways between. */
export function useHiddenRequests(list: MonitorNote[]) {
  const hidden = store.use();
  return useMemo(() => {
    const seen = list.filter((n) => !isHidden(hidden, n));
    return {
      seen,
      away: list.filter((n) => isHidden(hidden, n)),
      finished: seen.filter(isAnswered),
      hide: (notes: MonitorNote[]) => store.save(withHidden(store.now(), notes)),
      show: (notes: MonitorNote[]) => store.save(withoutHidden(store.now(), notes)),
    };
  }, [list, hidden]);
}
