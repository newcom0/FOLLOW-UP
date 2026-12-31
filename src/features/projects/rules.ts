// Who may set up projects, and the limits the form and the server share. Pure functions: the pages use them to show
// only what a person may do, the demo backend uses the SAME functions to refuse the rest (docs/backend.md).
//
// Not decided by the client yet (written as assumptions in docs/backend.md, easy to change here):
// - the CEO and department managers create projects; a PM who creates one manages it;
// - a project's setup is changed by its PM or the CEO; only the CEO hands a project to another PM.
import type { User } from "@/shared/api/types";
import { canManageProjectSetup, hasAdminRights, isCeo } from "@/shared/lib/access";
import { DEFAULT_STATUSES } from "@/shared/lib/statuses";

/**
 * Create a project: the CEO, department managers, and the monitoring officer (the client, 21 November 2026: "make the
 * monitor also can create a project"). A department manager runs what they create; the CEO and the monitoring officer pick
 * the department manager who will run it.
 */
export function canCreateProject(user: Pick<User, "role">) {
  return isCeo(user) || user.role === "pm" || user.role === "monitor";
}

/** Change a project's details, members, statuses, phases and GitHub (the rule lives in shared/lib/access.ts). */
export const canManageProject = canManageProjectSetup;

/**
 * Make a project active that the server still keeps as "planned" (the site has no such state any more): whoever manages
 * it, and anyone with the system admin's rights (Yasser, 29 December 2026: "give me a permission to do it, like change
 * from planned to active"). Only this one change: the rest of its setup stays its managers'.
 */
export const canMakeActive = (user: Pick<User, "id" | "role" | "admin_rights">, project: { pm_id: number; still_planned?: boolean }) => !!project.still_planned && (canManageProject(user, project) || hasAdminRights(user));

/**
 * Who can run a project (its `pm_id`): an active department manager or team leader (the client, 29 November 2026:
 * "the monitor, when she creates a project, can choose a team leader or a head of department").
 */
export const mayRunProject = (u: Pick<User, "role" | "active">) => u.active && (u.role === "pm" || u.role === "lead");

/**
 * Who someone may choose to run a project they create: the people above, and for the monitoring officer also the CEO
 * (the client, 7 December 2026: "the monitor can choose the CEO as a project leader when creating a new project").
 */
export const mayLeadNewProject = (u: Pick<User, "role" | "active">, creator: Pick<User, "role">) =>
  mayRunProject(u) || (creator.role === "monitor" && u.active && isCeo(u));

/**
 * End a project (its state becomes "done"): the CEO, the monitoring officer (the client, 29 November 2026: "she can end
 * the projects when she wants"), and the person who runs it.
 */
export function canEndProject(user: Pick<User, "id" | "role">, project: { pm_id: number }) {
  return isCeo(user) || user.role === "monitor" || project.pm_id === user.id;
}

/**
 * Open a completed project again (its state goes back to "active", so it is in the lists of projects at work and its
 * board works as before): the same people who may end it (the client, 7 December 2026: "make the monitor can un-complete
 * a completed project").
 */
export function canReopenProject(user: Pick<User, "id" | "role">, project: { pm_id: number; state: string }) {
  return project.state === "done" && canEndProject(user, project);
}

/**
 * Add PDFs and notes to a completed project (its closing file): the monitoring officer and the CEO, and only once the
 * project is done (the client, 30 November 2026).
 */
export function canAddClosingNotes(user: Pick<User, "role">, project: { state: string }) {
  return project.state === "done" && (isCeo(user) || user.role === "monitor");
}

/** Remove a closing note: its writer, or the CEO. */
export function canDeleteClosingNote(user: Pick<User, "id" | "role">, note: { author_id: number }) {
  return isCeo(user) || note.author_id === user.id;
}

/**
 * Change only a project's name (Arabic and English): whoever manages its setup, and the monitoring officer for every
 * project (the client, 7 December 2026: "make the monitor can change the name of the project when she wants").
 */
export function canRenameProject(user: Pick<User, "id" | "role">, project: { pm_id: number }) {
  return canManageProject(user, project) || user.role === "monitor";
}

/**
 * Change who works on a project (its `member_ids`): whoever manages its setup, and the monitoring officer on every project
 * (Yasser, 31 December 2026: "make the monitor see a button to add people to a project even if the monitor wasn't its
 * leader"). The leader always stays in, and someone with open tasks there can't be taken out.
 */
export function canChangeMembers(user: Pick<User, "id" | "role">, project: { pm_id: number }) {
  return canManageProject(user, project) || user.role === "monitor";
}

/** Give the project to another department manager. */
export function canChangePm(user: Pick<User, "role">) {
  return isCeo(user);
}

/**
 * Change who runs a project (its `pm_id`, "المسؤول"): the CEO and the monitoring officer, on any project (Yasser,
 * 21 December 2026: "the monitor can assign the CEO as the project's manager"; before, the monitor only on the projects
 * she created, the client, 8 December 2026). She may choose the same people as when creating (mayLeadNewProject: a
 * department manager, a team leader, or the CEO).
 */
export function canChangeLeader(user: Pick<User, "id" | "role">) {
  return canChangePm(user) || user.role === "monitor";
}

/** The base statuses (the brief, plus «ملغاة» since 15 December 2026): every project keeps them; they can't be renamed or removed. */
export const BASE_STATUS_KEYS = new Set(DEFAULT_STATUSES.map((s) => s.key));
export const isBaseStatus = (key: string | undefined) => !!key && BASE_STATUS_KEYS.has(key);

export const PROJECT_LIMITS = {
  name: 120,
  description: 5000,
  note: 300,
  statusName: 40,
  statuses: 15,
  phaseName: 80,
  phases: 20,
};

/** The project's short video (types.ts ProjectVideo): one per project, at most a minute, a common video type. */
export const VIDEO_LIMITS = {
  seconds: 60,
  // Cloudflare, in front of the server, takes at most 100 MB for a whole upload (29 December 2026).
  bytes: 95 * 1024 * 1024,
  types: ["video/mp4", "video/webm", "video/quicktime"],
} as const;

/** Set, replace or remove the project's video: whoever manages the project (its leader or the CEO). */
export const canSetProjectVideo = canManageProject;

/** Why this video can't be the project's ("type", "long", "big", "empty"), or null when it can. The server checks the same. */
export function videoProblem(v: { type: string; size: number; duration: number }): "type" | "long" | "big" | "empty" | null {
  if (!(VIDEO_LIMITS.types as readonly string[]).includes(v.type)) return "type";
  if (!(v.size > 0) || !(v.duration > 0)) return "empty";
  if (v.size > VIDEO_LIMITS.bytes) return "big";
  // Half a second of slack: a recording stopped at "1:00" is often 60.3 s long.
  if (v.duration > VIDEO_LIMITS.seconds + 0.5) return "long";
  return null;
}
