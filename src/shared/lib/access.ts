// The jobs, who may see which project, and the main menu. The menu hides what a job doesn't use, but the server is
// the judge: it must refuse what a job may not see (the brief: each person sees only their part).
import type { Role, User } from "../api/types";
import type { Design } from "./design";

/**
 * THE CEO RULE (the client, 21 November 2026): the CEO may see and do everything any other job can, today and for
 * everything added later, including the system admin's work. So every permission rule starts with `isCeo(user) ||`,
 * and the menu shows the CEO every item (navFor). tests/unit/ceo-rule.test.ts fails when a new `can…` rule in a
 * feature's rules.ts forgets the CEO. The one thing it does not open: other people's private one-to-one chats.
 */
export const isCeo = (user: Pick<User, "role">) => user.role === "ceo";

/**
 * The new «موظف» (Employee, Yasser 21 December 2026): "can see everything but can't do anything, only chat; things just
 * for the CEO or the system admin he can't see". He sees what a department manager sees (every project and team,
 * performance, reports, announcements), changes nothing (the server answers 403 VIEW_ONLY), and chats. The old
 * employee is now «مطوّر» (Developer), with the same rights as before.
 */
export const isViewer = (user: Pick<User, "role">) => user.role === "viewer";

/**
 * The system admin's rights ADDED to someone's own job (Yasser, 27 December 2026: "add on them system admin, not make
 * them; whatever they had, add on it the system admin permissions"). The job itself stays, so nothing is lost: making
 * someone a real system admin takes their projects, tasks and chats away. Never the view-only employee.
 */
export const hasAddedAdminRights = (user: Pick<User, "role" | "admin_rights">) => !!user.admin_rights && !isViewer(user);

/** May the person be given work (a task, a project's membership)? Not the system admin, not the view-only employee. */
export const takesWork = (user: Pick<User, "role">) => user.role !== "admin" && !isViewer(user);

/**
 * The changes a view-only employee may still make: chat (messages, chats, servers and their channels), and their own
 * bookkeeping (signing out, reading notifications and chats, their notification choices, picture and banner).
 */
export function viewerMay(url: string) {
  const p = url.replace(/\?.*$/, "").replace(/\/+$/, "");
  return (
    /^\/(chats|messages|servers|broadcasts|channels|categories|emoji|roles)(\/|$)/.test(p) ||
    /^\/requests\/\d+\/(accept|deny)$/.test(p) ||
    p.startsWith("/presence/") ||
    ["/auth/logout", "/notifications/read-all", "/notifications/preferences", "/me/avatar", "/me/banner", "/me/special", "/me/profile", "/me/push-subscriptions", "/me/password"].includes(p) ||
    (p.startsWith("/notifications/") && p.endsWith("/read")) ||
    (p.startsWith("/announcements/") && (p.endsWith("/seen") || p.endsWith("/vote"))) ||
    // Their own folders and priorities (section 33).
    /^\/project-folders(\/\d+)?$/.test(p) ||
    /^\/projects\/\d+\/folders$/.test(p) ||
    p === "/me/priority-projects" ||
    // The requests and the announcements they put out of sight (sections 18.3 and 9.1).
    p === "/me/hidden-requests" ||
    p === "/me/hidden-announcements"
  );
}

/**
 * Marking a team or a project as a trial («تجريبي»), and taking the mark off: the monitor and the CEO (Yasser for the
 * client, 14 December 2026; it replaces the separate trial teams page). Everyone sees the mark; nobody else may set it.
 */
export const canMarkTrial = (user: Pick<User, "role">) => isCeo(user) || user.role === "monitor";

/** The part of a project these rules need (any project-like object fits). */
type Members = { pm_id: number; member_ids: number[] };

/** The person runs the project or is one of its members. */
export const isMember = (user: Pick<User, "id">, project: Members) =>
  project.pm_id === user.id || project.member_ids.includes(user.id);

/** The brief: the CEO, M&E and the admin see every project; a PM the ones they run; others the ones they're in. */
export function canSeeProject(user: Pick<User, "id" | "role" | "admin_rights">, project: Members) {
  if (isCeo(user) || hasAdminRights(user) || isViewer(user)) return true;
  return isMember(user, project);
}

/**
 * Where a person's name leads: their performance page, or undefined when the viewer may not open it (then the name
 * stays plain text). The same rule as canSeePerson in features/performance/rules.ts, for places that know only some of
 * the facts: without the person's job, or (for a PM) without the projects, there is no link rather than a wrong one.
 * tests/unit/person-href.test.ts checks it never links where canSeePerson says no.
 */
export function personHref(
  viewer: Pick<User, "id" | "role" | "team_id">,
  person: { id: number; role?: Role; team_id?: number },
  projects: Members[] = [],
) {
  const href = `/performance/${person.id}`;
  if (viewer.id === person.id) return href;
  // The CEO and the admin have no task numbers to show.
  if (!person.role || person.role === "ceo" || person.role === "admin") return undefined;
  if (isCeo(viewer) || viewer.role === "monitor") return href;
  if (viewer.role === "pm") return projects.some((p) => p.pm_id === viewer.id && p.member_ids.includes(person.id)) ? href : undefined;
  if (viewer.role === "lead") return person.role === "employee" && !!viewer.team_id && person.team_id === viewer.team_id ? href : undefined;
  return undefined;
}

/**
 * Change a project's setup: details, members, statuses, phases, GitHub. The project's PM and the CEO. Here (not
 * in the projects feature) because the GitHub feature needs it too, and features may not import each other in a loop.
 */
export function canManageProjectSetup(user: Pick<User, "id" | "role">, project: { pm_id: number }) {
  return isCeo(user) || project.pm_id === user.id;
}

/**
 * Takes part in a project's work: comments, adds files. Everyone who can see the project, except the system admin
 * (accounts, not project work). Used by the task rules and the file attachments, so both follow the same rule.
 */
export function canTakePart(user: Pick<User, "id" | "role">, project: Members) {
  if (user.role === "admin") return false;
  return isCeo(user) || user.role === "monitor" || isMember(user, project);
}

/**
 * The full birth date, with the year: the person themself, the admin (who keeps the accounts) and the CEO. Everyone
 * else sees only the day and month (birthdayView in shared/lib/birthday.ts uses this; docs/backend.md section 20).
 */
export function canSeeBirthDate(viewer: Pick<User, "id" | "role" | "admin_rights">, person: Pick<User, "id">) {
  return isCeo(viewer) || hasAdminRights(viewer) || viewer.id === person.id;
}

/**
 * Start a private chat with someone. Only the monitoring officer talks to the CEO directly (the client, 22 November 2026:
 * "only the monitor can speak directly with the CEO in the chat"); everyone else sends a request (/requests), which
 * reaches the monitoring officer first. The CEO may start a chat with anyone, and that person may then answer.
 */
export const canStartDirect = (user: Pick<User, "role">, other: Pick<User, "role">) => isCeo(user) || !isCeo(other) || user.role === "monitor";

/** A phone number: its owner, the admin and the CEO; colleagues only when its owner shows it in their profile (section 32). */
export function canSeePhone(viewer: Pick<User, "id" | "role" | "admin_rights">, person: Pick<User, "id">, shown = false) {
  return isCeo(viewer) || hasAdminRights(viewer) || viewer.id === person.id || shown;
}

export const ROLES: Record<Role, { ar: string; en: string }> = {
  ceo: { ar: "المدير التنفيذي", en: "CEO" },
  pm: { ar: "مدير القسم", en: "Department manager" },
  monitor: { ar: "مسؤول المتابعة والتقييم", en: "Monitoring & evaluation" },
  lead: { ar: "قائد الفريق", en: "Team leader" },
  employee: { ar: "مطوّر", en: "Developer" },
  viewer: { ar: "موظف", en: "Employee" },
  admin: { ar: "مسؤول النظام", en: "System admin" },
};

export interface NavItem {
  key: string;
  ar: string;
  en: string;
  href: string;
  /** Who sees it. */
  roles: Role[];
  /** false = not built yet: shown greyed out with "soon", never a broken link. */
  ready: boolean;
  /**
   * Not in the CEO's menu, the only exceptions to the CEO seeing every item: "My tasks" (nobody gives the CEO tasks)
   * and "My requests" (requests go TO the CEO).
   */
  notForCeo?: boolean;
  /** Opened from the account menu (the avatar), not from the top bar. */
  inAccountMenu?: boolean;
  /** For these jobs only, in the account menu instead of the side rail (the monitor's rail is full). */
  accountMenuFor?: Role[];
  /**
   * Not in the side rail: opened from inside the projects and tasks (the bugs, Yasser 14 December 2026). Still listed
   * here, so the CEO's feature switch and the custom roles' pages keep deciding who sees it.
   */
  insideProjects?: boolean;
  /**
   * This page belongs to another one (its key): a custom role sees both or neither, and reads or changes both. So a role
   * saved before this page existed sees it too, and the role editor has one line for the two.
   */
  partOf?: string;
}

const ALL: Role[] = ["ceo", "pm", "monitor", "lead", "employee", "viewer", "admin"];
const WORK: Role[] = ["ceo", "pm", "monitor", "lead", "employee", "viewer"];

export const NAV: NavItem[] = [
  { key: "dashboard", ar: "لوحة التحكم", en: "Dashboard", href: "/dashboard", roles: ["ceo", "pm", "monitor", "lead", "viewer"], ready: true },
  { key: "my-tasks", ar: "مهامي", en: "My tasks", href: "/my-tasks", roles: ["pm", "lead", "employee"], ready: true, notForCeo: true },
  { key: "projects", ar: "المشاريع", en: "Projects", href: "/", roles: WORK, ready: true },
  { key: "chat", ar: "المحادثات", en: "Chat", href: "/chat", roles: WORK, ready: true },
  { key: "bugs", ar: "الأخطاء البرمجية", en: "Bugs", href: "/bugs", roles: WORK, ready: true, insideProjects: true },
  // The monitoring officer's own workspaces: not in the CEO's top bar (his account is administrative, the client,
  // 7 December 2026); the pages still open for him.
  { key: "quick-actions", ar: "إجراءات سريعة", en: "Quick actions", href: "/quick-actions", roles: ["monitor"], ready: true, notForCeo: true },
  { key: "announcements", ar: "الإعلانات", en: "Announcements", href: "/announcements", roles: ALL, ready: true },
  // Who is online, who works on what, what each did today and what changed in every project, in one place (Yasser,
  // 27 December 2026: "a second main node for the CEO, the monitor and the system admin").
  { key: "overview", ar: "نظرة عامة", en: "Overview", href: "/overview", roles: ["ceo", "monitor", "admin"], ready: true },
  { key: "performance", ar: "الأداء", en: "Performance", href: "/performance", roles: WORK, ready: true },
  { key: "teams", ar: "الفرق", en: "Teams", href: "/teams", roles: ["ceo", "pm", "monitor", "viewer"], ready: true },
  // People and teams rated, the leaderboard and the log (14 December 2026).
  { key: "ratings", ar: "التقييمات", en: "Ratings", href: "/ratings", roles: ["ceo", "monitor"], ready: true },
  { key: "reports", ar: "التقارير", en: "Reports", href: "/reports", roles: ["ceo", "pm", "monitor", "lead", "viewer"], ready: true },
  { key: "monitoring", ar: "المتابعة", en: "Monitoring", href: "/monitoring", roles: ["monitor"], ready: true, notForCeo: true },
  // Every employee's request, who sent it and where it stands, also while the CEO has not answered yet (Yasser, 21 and
  // 22 December 2026: "put here a page for the employees' requests").
  { key: "request-tracking", ar: "طلبات الموظفين", en: "Employee requests", href: "/monitoring/requests", roles: ["monitor"], ready: true, notForCeo: true, partOf: "monitoring" },
  // The monitor adds accounts here (from her account menu: the top bar is full); the CEO and the admin have the whole
  // administration page instead.
  { key: "users", ar: "المستخدمون", en: "Users", href: "/users", roles: ["monitor"], ready: true, notForCeo: true, inAccountMenu: true },
  { key: "inbox", ar: "ملاحظات المتابعة", en: "Monitoring notes", href: "/inbox", roles: ["ceo"], ready: true },
  { key: "requests", ar: "طلباتي", en: "My requests", href: "/requests", roles: ["pm", "monitor", "lead", "employee", "admin"], ready: true, notForCeo: true },
  // The monitor has the system admin's rights (21 December 2026): both pages, from her account menu.
  { key: "admin", ar: "إدارة النظام", en: "Administration", href: "/admin", roles: ["admin", "monitor"], ready: true, accountMenuFor: ["monitor"] },
  { key: "audit", ar: "سجل العمليات", en: "Audit log", href: "/audit", roles: ["ceo", "admin", "monitor"], ready: true, accountMenuFor: ["monitor"] },
  { key: "advanced", ar: "الإعدادات المتقدمة", en: "Advanced settings", href: "/advanced", roles: ["ceo"], ready: true, inAccountMenu: true },
  // Who may see and change what, per job and role (TSK-1181, 21 December 2026: "done by the system admin and the
  // monitor"; the CEO too).
  { key: "permissions", ar: "الصلاحيات", en: "Permissions", href: "/permissions", roles: ["ceo", "monitor", "admin"], ready: true, inAccountMenu: true },
];

/** Is this item in the account menu (the avatar) for this job, instead of the side rail? */
export const inAccountMenu = (item: Pick<NavItem, "inAccountMenu" | "accountMenuFor">, role: Role) => !!item.inAccountMenu || !!item.accountMenuFor?.includes(role);

/**
 * The system admin's rights (accounts, teams, settings, sessions, the audit log, data health, import): the system
 * admin, and the monitor (Yasser, 21 December 2026: "make the monitor see and do what the system admin sees and does").
 * The monitor keeps her own work too (monitoring, ratings, projects). Two limits stay hers: she never makes anyone CEO,
 * and the CEO's own account is changed by the CEO or the system admin only.
 * Also anyone who has these rights added to their own job (27 December 2026), without the monitor's two limits.
 */
export const hasAdminRights = (user: Pick<User, "role" | "admin_rights">) => user.role === "admin" || user.role === "monitor" || hasAddedAdminRights(user);

/** What a page is called: in the Nodes design there is no dashboard, what it says about today is a section of its own. */
export const navName = (item: Pick<NavItem, "key" | "ar" | "en">, design: Design): { ar: string; en: string } => (design === "nodes" && item.key === "dashboard" ? { ar: "اليوم", en: "Today" } : { ar: item.ar, en: item.en });

/** The menu of a job. The CEO sees every item, also the ones added later (the CEO rule above). */
export function navFor(role: Role) {
  return role === "ceo" ? NAV.filter((n) => !n.notForCeo) : NAV.filter((n) => n.roles.includes(role));
}

/** Does this page come with the system admin's rights added to the person's own job? */
export const isAddedAdminPage = (item: Pick<NavItem, "roles">, user: Pick<User, "role" | "admin_rights">) => hasAddedAdminRights(user) && item.roles.includes("admin");

/** The menu of a person: their job's, and the system admin's pages too when those rights were added to it. */
export function menuOf(user: Pick<User, "role" | "admin_rights">) {
  const job = navFor(user.role);
  return isCeo(user) ? job : NAV.filter((n) => job.includes(n) || isAddedAdminPage(n, user));
}

/**
 * Which page of the menu an address is, for the pages a role may only read: like activeNavKey, but the bugs are their
 * own page ("/bugs", "/projects/3/bugs"), and a page that is part of another counts as that one.
 */
export function pageOfPath(path: string) {
  if (path.startsWith("/bugs") || /^\/projects\/\d+\/bugs/.test(path)) return "bugs";
  const key = activeNavKey(path);
  return NAV.find((n) => n.key === key)?.partOf ?? key;
}

/** Which menu item a page belongs to: "/projects/3" → "projects"; the closest one ("/monitoring/requests" is its own). */
export function activeNavKey(path: string) {
  if (path === "/" || path.startsWith("/projects") || path.startsWith("/tasks") || path.startsWith("/bugs")) return "projects";
  const mine = NAV.filter((n) => n.href !== "/" && path.startsWith(n.href));
  return mine.sort((a, b) => b.href.length - a.href.length)[0]?.key;
}

/**
 * The team page (name, leader, members): management, monitoring, PMs and the admin see every team; others their own.
 * Here (not in the ratings feature) because quick search finds teams too, and features may not import each other in a loop.
 */
export const canSeeTeam = (user: Pick<User, "id" | "role" | "team_id" | "admin_rights">, team: { id: number }) =>
  isCeo(user) || hasAdminRights(user) || ["pm", "viewer"].includes(user.role) || (!!user.team_id && user.team_id === team.id);

/**
 * Is in a team's chat: the people of the team, and the CEO and the monitor, who follow every team (docs/backend.md
 * section 11). Others who see the team's page (a project manager, the admin) are not in its chat, so they get no way to it.
 */
export const inTeamChat = (user: Pick<User, "role" | "team_id">, team: { id: number }) => isCeo(user) || user.role === "monitor" || user.team_id === team.id;

/** A monitoring note or a request, as far as who may see it goes (monitoring's notes; also their files). */
interface NoteAccess {
  author_id: number;
  kind: string;
  shared_with?: { id: number }[];
}

/**
 * See a note: its writer, the CEO (who sees them all), the people it was sent to, and the monitoring officer for every
 * request (requests reach her first).
 */
export const canSeeNote = (user: Pick<User, "id" | "role">, note: NoteAccess) =>
  isCeo(user) || note.author_id === user.id || (user.role === "monitor" && note.kind === "request") || !!note.shared_with?.some((s) => s.id === user.id);

/**
 * Attach files to a note (14 December 2026, Yasser: "she should be able to add a file with it"): its writer, and on a
 * request the monitoring officer (or the CEO) who sends it on. Only people who may see it.
 */
export const canAddNoteFiles = (user: Pick<User, "id" | "role">, note: NoteAccess) =>
  canSeeNote(user, note) && (note.author_id === user.id || (note.kind === "request" && (isCeo(user) || user.role === "monitor")));
