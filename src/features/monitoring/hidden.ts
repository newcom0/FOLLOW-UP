// Old requests a person put out of sight on «طلباتي» (Yasser, 31 December 2026: "I should be able to hide old requests").
// Each person's own, in this browser and in their account (docs/backend.md section 18.3); nobody else's list changes.
import { useMemo } from "react";
import { hiddenList } from "@/shared/lib/hidden-list";
import { monitoringApi } from "./api";
import { answeredAt, isAnswered } from "./rules";
import type { MonitorNote } from "./types";

export const { isHidden, withHidden, withoutHidden, bring: bringHidden, useHiddenList } = hiddenList<MonitorNote>({
  name: "hidden-requests",
  // Another answer is news: a request that gets one comes back by itself.
  news: (n) => (isAnswered(n) ? (answeredAt(n) ?? "done") : ""),
  ask: () => monitoringApi.hidden(),
  send: (h) => monitoringApi.saveHidden(h),
});

/** A person's requests in two: those in sight and those put away, with what is finished among the first, and the ways between. */
export function useHiddenRequests(list: MonitorNote[]) {
  const parts = useHiddenList(list);
  return useMemo(() => ({ ...parts, finished: parts.seen.filter(isAnswered) }), [parts]);
}
