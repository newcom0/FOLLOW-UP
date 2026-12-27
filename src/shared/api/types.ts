// The words the whole app speaks: people, jobs, priorities and status colours. They are here (not in a feature)
// because the design system and the top bar use them too, and shared/ never imports a feature.
// Dates are ISO 8601; days are "YYYY-MM-DD".

/** The six jobs in the client's brief. HR may be added later. */
/**
 * The jobs. "employee" is shown as «مطوّر» (Developer) since 21 December 2026; "viewer" is the new «موظف» (Employee):
 * sees what a department manager sees, changes nothing, only chats (shared/lib/access.ts isViewer).
 */
export type Role = "ceo" | "pm" | "monitor" | "lead" | "employee" | "viewer" | "admin";

export interface User {
  id: number;
  name: string;
  name_en?: string;
  email: string;
  phone?: string;
  role: Role;
  /**
   * A job the CEO made (advanced settings): its key. `role` then holds the job it starts like, so every rule keeps
   * working from it; the custom role can only take away (docs/backend.md section 17).
   */
  custom_role?: string;
  /** Job title shown under the name, e.g. "مطورة واجهات". */
  title: string;
  team_id?: number;
  active: boolean;
  /**
   * When the account was deleted (15 December 2026, the monitor: "able to delete users"). Only a stopped account can be
   * deleted; it is then gone from every list and can't come back, but its name stays on its old work.
   */
  deleted_at?: string;
  /**
   * The person's profile picture (square, 256×256), or none: then their initial on a colour shows instead. The real
   * server gives a URL; the demo keeps the picture itself as a "data:" link. Only the person sets it (docs/backend.md §18).
   */
  avatar_url?: string;
  /**
   * The full birth date ("YYYY-MM-DD"). Only the person themself, the admin and the CEO get it (canSeeBirthDate in
   * shared/lib/access.ts, docs/backend.md section 20); everyone else gets `birthday` alone, never the year.
   */
  birth_date?: string;
  /** The birthday without the year ("MM-DD"): what colleagues see. Comes with every account that has a birth date. */
  birthday?: string;
  /**
   * When the account was made (ISO). The first-week welcome card counts from it (the client, 2 December 2026). Optional:
   * a server that doesn't send it yet gets a careful guess instead (celebrations/rules.ts, welcomeStart).
   */
  created_at?: string;
  /**
   * A special member (shared/lib/special.ts, docs/backend.md section 21): true for an employee rated 4 stars or more,
   * and for everyone above an employee.
   */
  special_member?: boolean;
  /**
   * This person may post announcements whatever their job (22 December 2026; docs/backend.md section 9). The system
   * admin, the monitor and the CEO set it on the account. Absent: the server doesn't have it yet.
   */
  can_post_announcements?: boolean;
  /**
   * The system admin's rights added to this person's own job (Yasser, 27 December 2026: "add on them system admin, not
   * make them"): they keep everything their job has and get the admin's pages and powers too (hasAddedAdminRights in
   * shared/lib/access.ts; docs/backend.md section 14.0.1). Set on the account. Absent: the server doesn't have it yet.
   */
  admin_rights?: boolean;
  /** A special member's badge emoji next to their name (one of SPECIAL_BADGES); none = the first. */
  badge?: string;
  /**
   * A special member's profile banner: one of the site's gradients ("rose", "sky"…) or a picture's URL. Shown on the
   * profile card when someone presses their name or picture in the chat. None = their theme colour.
   */
  banner?: string;
}

/**
 * A team of people (the brief: team chats, team reports). Its members are the people with this `team_id`.
 * Not decided by the client yet (BRIEF question 6): for now a team is fixed, not made per project.
 */
export interface Team {
  id: number;
  name: string;
  name_en?: string;
  lead_id?: number;
  /** A team being tried out («تجريبي»): set by the monitor or the CEO, shown next to its name. */
  trial?: boolean;
}

export interface Session {
  token: string;
  user: User;
}

/**
 * The colour family of a status. Projects may add their own statuses (the brief), so the board never
 * hard-codes the seven: each status says which family it belongs to, and the family picks the colour.
 */
export type StatusTone = "new" | "todo" | "progress" | "review" | "testing" | "done" | "blocked" | "cancelled";

export interface TaskStatus {
  key: string;
  name: string;
  name_en: string;
  tone: StatusTone;
}

export type Priority = "high" | "medium" | "low";
