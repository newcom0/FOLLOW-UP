// Old announcements a person put out of their own sight (Yasser, 2 January 2027: "a button here to hide older ads, but
// with a confirmation"). Each person's own, in this browser and in their account (docs/backend.md section 9.1): nothing is
// removed, and everyone else still has them.
import { useMemo } from "react";
import { hiddenList } from "@/shared/lib/hidden-list";
import { announcementsApi } from "./api";
import type { Announcement } from "./types";

const WEEK = 7 * 24 * 60 * 60 * 1000;
/**
 * Old: I have read it, and it was posted (or last changed) more than a week ago. One that was not read is never put away
 * with the others, nor one where people still vote.
 */
export const isOld = (a: Announcement, now = Date.now()) => a.seen && !(a.poll && !a.poll.ended) && now - Date.parse(a.edited_at ?? a.created_at) > WEEK;

export const { isHidden, withHidden, bring: bringHidden, useHiddenList } = hiddenList<Announcement>({
  name: "hidden-announcements",
  // Changed since it was hidden: it comes back by itself, so an update is not missed.
  news: (a) => a.edited_at ?? "",
  ask: () => announcementsApi.hidden(),
  send: (h) => announcementsApi.saveHidden(h),
});

/** The announcements in two: those in sight and those put away, with the old ones among the first, and the ways between. */
export function useHiddenAnnouncements(all: Announcement[]) {
  const parts = useHiddenList(all);
  return useMemo(() => ({ ...parts, old: parts.seen.filter((a) => isOld(a)) }), [parts]);
}
