// Who may run the platform and read the audit log, and the checks on users, teams and settings. Pure functions used by
// the pages (to show only what a person may do) and by the demo backend (to refuse the rest); docs/backend.md
// section 14 lists them for the real server.
import type { Role, User } from "@/shared/api/types";
import { hasAdminRights, isCeo } from "@/shared/lib/access";
import type { Settings } from "./types";

/** Every job, in the order the role picker shows them (their names are in shared/lib/access.ts, ROLES). */
export const ROLE_KEYS: Role[] = ["ceo", "pm", "monitor", "lead", "employee", "viewer", "admin"];

/** Who is acting: their job, and the system admin's rights when they were added to it (27 December 2026). */
type Actor = Pick<User, "role" | "admin_rights">;

/**
 * Users, teams, settings, data health: the system admin (the brief), and the monitor since 21 December 2026 (Yasser:
 * "make the monitor see and do what the system admin sees and does"; hasAdminRights in shared/lib/access.ts), and anyone
 * who has the admin's rights added to their own job.
 */
export const canAdminister = (user: Actor) => isCeo(user) || hasAdminRights(user);

/**
 * Adding accounts and seeing the list of them: the admin, the CEO, and the monitor (the client, 24 November 2026: "add
 * the user panel to the monitor so she can add new users"). She may also stop and restart accounts (canStopUser);
 * changing or unlocking an account stays the admin's.
 */
export const canAddUsers = (user: Actor) => canAdminister(user) || user.role === "monitor";

/**
 * Changing an account (its name, job, team, password…): whoever administers, but the monitor not the CEO's own account
 * (21 December 2026).
 */
export const canChangeAccount = (actor: Actor, target: Pick<User, "role">) => canAdminister(actor) && !(actor.role === "monitor" && isCeo(target));

/** The jobs a person may give: all of them for the admin and the CEO; the monitor every job but the CEO's (21 December 2026). */
export const rolesToGive = (user: Actor): Role[] => (user.role === "monitor" ? ROLE_KEYS.filter((r) => r !== "ceo") : canAdminister(user) ? ROLE_KEYS : []);

/**
 * Stopping an account (removing the person from the platform) and restarting it. The admin and the CEO: any account but
 * their own. The monitor (the client, 7 December 2026: "the monitor can remove users"): the jobs she can give, so not
 * the CEO, not the system admin, and not herself. Nothing is deleted: stopping blocks sign-in and keeps the history.
 */
export const canStopUser = (actor: Actor & Pick<User, "id">, target: Pick<User, "id" | "role">) =>
  actor.id !== target.id && canAdminister(actor) && !(actor.role === "monitor" && isCeo(target));

/**
 * Deleting an account (the monitor, 15 December 2026: "able to delete users"): whoever may stop it, and only once it is
 * stopped, so a delete is always a second, deliberate step. A deleted account leaves every list and can't come back;
 * its name stays on its tasks, comments and messages (nothing else is deleted), and its email is free again.
 */
export const canDeleteUser = (actor: Actor & Pick<User, "id">, target: Pick<User, "id" | "role" | "active">) =>
  !target.active && canStopUser(actor, target);

/**
 * Making teams and changing them (the name, the leader and the people): the admin, the CEO, and the monitor (Yasser for
 * the client, 14 December 2026: "monitor and ceo should be able to create a new team, edit the old ones"; it replaces
 * her rename-only right of 7 December). Choosing a leader changes the team only, never the person's job: the leader
 * must already have the team leader job (a job is changed on the account, by the admin or the CEO).
 */
export const canManageTeams = (user: Actor) => canAdminister(user) || user.role === "monitor";

/**
 * Changing a member's job from a team's page (21 December 2026, Yasser: the CEO and the monitor open a team, choose a
 * member and make them team leader, department manager…, but never CEO). These jobs only: not the CEO's, not the
 * system admin's. Not their own job, and not the job of the CEO or a system admin.
 */
export const MEMBER_JOBS: Role[] = ["pm", "monitor", "lead", "employee", "viewer"];

export const canChangeMemberJob = (actor: Actor & Pick<User, "id">, target: Pick<User, "id" | "role">) =>
  canManageTeams(actor) && actor.id !== target.id && !isCeo(target) && target.role !== "admin";

/**
 * The jobs the system admin's rights can be added to: the ones that don't have them already (the CEO, the monitor and
 * the system admin do), and not the view-only employee, who changes nothing.
 */
export const ADMIN_RIGHTS_JOBS: Role[] = ["pm", "lead", "employee"];

/** The audit log: the admin and the CEO. Read only; nobody can change or remove a line (the brief). */
export const canSeeAudit = (user: Actor) => canAdminister(user);

/**
 * Sign-in sessions (who is signed in, from where, on what device) and ending them: the admin and the CEO. Sessions are
 * personal data like the audit log's addresses (docs/backend.md section 14).
 */
export const canManageSessions = (user: Actor) => canAdminister(user);

/** How many related lines `GET /audit/:id` sends (the same person that day; the same subject). */
export const RELATED_LIMIT = 20;

export const ADMIN_LIMITS ={ name: 120, title: 80, teamName: 80 };

/** What the admin reads when a birth date is refused (the check itself: birthDateProblem in shared/lib/birthday.ts). */
export const BIRTH_DATE_ERRORS = {
  date: { ar: "اكتب تاريخ ميلاد صحيحاً.", en: "Enter a real birth date." },
  future: { ar: "تاريخ الميلاد لا يكون في المستقبل.", en: "A birth date can't be in the future." },
  young: { ar: "العمر أقل من 16 سنة: راجع السنة.", en: "That makes them younger than 16: check the year." },
  old: { ar: "العمر أكثر من 80 سنة: راجع السنة.", en: "That makes them older than 80: check the year." },
} as const;

export const isEmail = (s: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s);

/** The limits of each setting. */
export const SETTING_RANGE: Record<keyof Settings, [number, number]> = {
  due_soon_days: [1, 7],
  lock_after: [3, 10],
  lock_minutes: [5, 120],
};

export const DEFAULT_SETTINGS: Settings = { due_soon_days: 1, lock_after: 5, lock_minutes: 15 };

/** The first setting that is out of range, or null. */
export function settingsProblem(s: Settings): keyof Settings | null {
  for (const key of Object.keys(SETTING_RANGE) as (keyof Settings)[]) {
    const [min, max] = SETTING_RANGE[key];
    if (!Number.isInteger(s[key]) || s[key] < min || s[key] > max) return key;
  }
  return null;
}

/** Is the account locked now? */
export const isLocked = (u: { locked_until?: string }, now: string) => !!u.locked_until && u.locked_until > now;
