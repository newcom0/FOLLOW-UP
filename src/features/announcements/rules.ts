// Who may post announcements and see who read them, and the limits the form and the server share.
// Not decided by the client yet (written as assumptions in docs/backend.md, changed here only):
// - who posts: the CEO, the system admin and the monitoring officer (the client, 21 November 2026), and anyone given the
//   right on their account (22 December 2026);
// - the seen / not-seen lists: the author, the CEO and the system admin.
import type { User } from "@/shared/api/types";
import { hasAddedAdminRights, hasAdminRights, isCeo, isViewer } from "@/shared/lib/access";
import type { Announcement } from "./types";

export function canPostAnnouncements(user: Pick<User, "role" | "can_post_announcements" | "admin_rights">) {
  return isCeo(user) || hasAdminRights(user) || postsByOwnRight(user);
}

/**
 * Given the right on their own account (this one, or all the system admin's rights): a custom role can't take it away.
 * Never the view-only employee.
 */
export const postsByOwnRight = (user: Pick<User, "role" | "can_post_announcements" | "admin_rights">) => (!!user.can_post_announcements && !isViewer(user)) || hasAddedAdminRights(user);

/** See who has and hasn't seen it, change it and remove it. */
export function canManageAnnouncement(user: Pick<User, "id" | "role" | "admin_rights">, a: Pick<Announcement, "author_id">) {
  return isCeo(user) || a.author_id === user.id || hasAdminRights(user);
}

/** Change its words or its importance: whoever may remove it, once the server has the call (it then sends `edited_at`, also as null). */
export const canEditAnnouncement = (user: Pick<User, "id" | "role" | "admin_rights">, a: Pick<Announcement, "author_id" | "edited_at">) => a.edited_at !== undefined && canManageAnnouncement(user, a);

export const ANNOUNCEMENT_LIMITS = { title: 160, body: 5000 };
