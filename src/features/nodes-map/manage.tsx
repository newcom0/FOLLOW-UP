// The site's own tools as nodes of the map: the accounts by job, the teams, security, the system's health, the roles and
// the advanced settings. Plain functions (tests/unit/nodes-map-manage.test.ts).
import { Activity, AlarmClock, Database, DatabaseBackup, FileUp, HardDrive, History, Info, KeyRound, Lock, MonitorSmartphone, Network, Settings2, ShieldAlert, ShieldCheck, UserCog, UserRoundX, Users } from "lucide-react";
import { acrossTeams, bytesText, isLocked, needsAttention, storageUsed, type AdminSession, type AdminUser, type Attention, type DataHealth, type FixKind, type SecuritySummary, type Structure } from "@/features/admin";
import { DEFAULT_RULES, diffRules, FEATURES, PART_NAMES, partHref, partOf, type AdvancedRules, type CustomRole, type PartKey } from "@/features/advanced";
import type { Role, Team } from "@/shared/api/types";
import { ROLES } from "@/shared/lib/access";
import { arN, enN, W } from "@/shared/lib/count-words";
import type { Fmt } from "@/shared/lib/format";
import type { MapNode } from "@/shared/ui";
import { jobOf, nameOf, personFace } from "./faces";
import { GROUP_FROM, NO_TEAM, teamKeyOf } from "./people";
import { MANAGE, type Here } from "./place";
import { hear, howMany, lockedNote } from "./words";

const count = (n: number, words: (typeof W)[keyof typeof W], f: Fmt) => f.tr(arN(n, words), enN(n, words));

// ---------- what the management node holds ----------

export type Place = "accounts" | "structure" | "security" | "health" | "import" | "rules" | "audit" | "permissions" | "advanced";

/** The tool an address opens; null on the management node itself. */
export function placeOf({ path, query }: Here): Place | null {
  if (query.get("at") === MANAGE) return null;
  if (path === "/audit") return "audit";
  if (path === "/permissions") return "permissions";
  if (path === "/advanced") return "advanced";
  const part = path.split("/")[2];
  if (part === "structure" || part === "security" || part === "health" || part === "import") return part;
  const tab = path === "/admin" ? query.get("tab") : null;
  return tab === "teams" ? "structure" : tab === "settings" ? "rules" : "accounts";
}

/** The tools of the pages this person may open, the most used first. */
export function placesFor(pages: string[]): Place[] {
  const admin = pages.includes("admin");
  return [
    ...(admin || pages.includes("users") ? (["accounts"] as const) : []),
    ...(admin ? (["structure", "security"] as const) : []),
    ...(["audit", "permissions", "advanced"] as const).filter((k) => pages.includes(k)),
    ...(admin ? (["health", "import", "rules"] as const) : []),
  ];
}

const PLACES: Record<Place, { ar: string; en: string; href: string; weight: number; face: React.ReactNode }> = {
  accounts: { ar: "الحسابات", en: "Accounts", href: "/admin", weight: 0.9, face: <Users /> },
  structure: { ar: "الفرق والهيكل", en: "Teams and structure", href: "/admin/structure", weight: 0.65, face: <Network /> },
  security: { ar: "الأمان", en: "Security", href: "/admin/security", weight: 0.6, face: <ShieldCheck /> },
  audit: { ar: "سجل العمليات", en: "Audit log", href: "/audit", weight: 0.55, face: <History /> },
  permissions: { ar: "الصلاحيات", en: "Permissions", href: "/permissions", weight: 0.5, face: <UserCog /> },
  advanced: { ar: "الإعدادات المتقدمة", en: "Advanced settings", href: "/advanced", weight: 0.6, face: <Settings2 /> },
  health: { ar: "صحة النظام", en: "System health", href: "/admin/health", weight: 0.45, face: <Activity /> },
  import: { ar: "استيراد حسابات", en: "Import accounts", href: "/admin/import", weight: 0.35, face: <FileUp /> },
  rules: { ar: "القفل والتذكير", en: "Locks and reminders", href: "/admin?tab=settings", weight: 0.35, face: <AlarmClock /> },
};

export interface People {
  users: AdminUser[];
  teams: Team[];
  health?: DataHealth;
}

export function placeNode(place: Place, data: People | null | undefined, problems: number, now: Date, f: Fmt, admin = true): MapNode {
  const p = PLACES[place];
  const base: MapNode = { key: place, label: f.tr(p.ar, p.en), href: place === "accounts" && !admin ? "/users" : p.href, weight: p.weight, face: p.face };
  if (!data) return base;
  if (place === "accounts") return { ...base, note: count(data.users.filter((u) => u.active).length, W.account, f) };
  if (place === "structure") return { ...base, note: problems ? f.tr(`للإصلاح: ${problems}`, `${problems} to fix`) : count(data.teams.length, W.team, f) };
  const look = needsAttention({ ...data, now });
  if (place === "security") {
    const locked = look.find((a) => a.key === "locked")?.count ?? 0;
    return { ...base, note: locked ? lockedNote(locked, f) : undefined, alert: locked > 0 };
  }
  if (place === "health" && data.health) {
    const bad = look.find((a) => a.key === "backup" || a.key === "storage");
    return { ...base, note: !bad ? f.tr("سليم", "All well") : bad.key === "backup" ? f.tr("راجع النسخ", "Check the backup") : f.tr("المساحة تمتلئ", "Storage is filling"), alert: !!bad };
  }
  return base;
}

// ---------- the accounts ----------

/** People of the same job together. */
const JOB_GROUP: Record<Role, { ar: string; en: string }> = {
  ceo: { ar: "المديرون التنفيذيون", en: "CEOs" },
  pm: { ar: "مديرو الأقسام", en: "Department managers" },
  monitor: { ar: "المتابعة والتقييم", en: "Monitoring officers" },
  lead: { ar: "قادة الفرق", en: "Team leaders" },
  employee: { ar: "المطوّرون", en: "Developers" },
  viewer: { ar: "الموظفون", en: "Employees" },
  admin: { ar: "مسؤولو النظام", en: "System admins" },
};
const JOBS = Object.keys(JOB_GROUP) as Role[];

export type AccountGroup = Role | "stopped" | "locked";
export interface AccountsPlace {
  find: boolean;
  group?: AccountGroup;
  /** One team of a big group. */
  team?: string;
  person?: number;
}

const inGroup = (group: AccountGroup, now: string) => (u: AdminUser) => (group === "stopped" ? !u.active : group === "locked" ? isLocked(u, now) : u.active && u.role === group);
export const accountsIn = (users: AdminUser[], group: AccountGroup, now: string) =>
  users.filter(inGroup(group, now)).sort((a, b) => Number(isLocked(b, now)) - Number(isLocked(a, now)) || a.name.localeCompare(b.name, "ar"));
/** A big group opens on its teams first. */
export const splits = (rows: AdminUser[]) => rows.length > GROUP_FROM && new Set(rows.map(teamKeyOf)).size > 1;

/** What an address of the accounts opens. A person stands under their job today, whatever the address says. */
export function accountsPlace(query: URLSearchParams, users: AdminUser[], now: string): AccountsPlace {
  const person = Number(query.get("person")) || undefined;
  if (person) {
    const u = users.find((x) => x.id === person);
    if (!u) return { find: false, person };
    if (query.get("status") === "locked" && isLocked(u, now)) return { find: false, group: "locked", person };
    const group = u.active ? u.role : "stopped";
    const rows = accountsIn(users, group, now);
    // Someone who is alone in their job stands beside the groups.
    if (group !== "stopped" && rows.length === 1) return { find: false, person };
    return { find: false, group, team: splits(rows) ? teamKeyOf(u) : undefined, person };
  }
  if (query.has("find") || query.get("q") || query.get("nobirth")) return { find: true };
  const status = query.get("status");
  const role = JOBS.find((r) => r === query.get("role"));
  const group = status === "stopped" || status === "locked" ? status : role;
  return { find: false, group, team: group ? (query.get("team") ?? undefined) : undefined };
}

export const groupHref = (base: string, group: AccountGroup, team?: string) => `${base}?${group === "stopped" || group === "locked" ? "status" : "role"}=${group}${team ? `&team=${team}` : ""}`;
export const accountHref = (base: string, id: number, group?: AccountGroup) => `${base}?${group === "locked" ? "status=locked&" : ""}person=${id}`;

export function accountNode(u: AdminUser, teams: Team[], href: string, now: Date, f: Fmt, note?: string): MapNode {
  const locked = isLocked(u, now.toISOString());
  const team = teams.find((t) => t.id === u.team_id);
  return {
    key: `u${u.id}`,
    label: nameOf(u, f.lang),
    href,
    note: locked ? f.tr("مقفل الآن", "Locked now") : !u.active ? f.tr("موقوف", "Stopped") : (note ?? jobOf(u, f.lang)),
    weight: u.active ? 0.6 : 0.4,
    face: personFace(u, f.lang),
    photo: true,
    person: u.id,
    alert: locked,
    more: [
      { label: f.tr("آخر دخول", "Last sign-in"), value: u.last_login_at ? f.ago(u.last_login_at, now) : f.tr("لم يدخل بعد", "never") },
      ...(team ? [{ label: f.tr("الفريق", "Team"), value: nameOf(team, f.lang) }] : []),
    ],
  };
}

export function accountGroupNode(base: string, group: AccountGroup, rows: AdminUser[], now: string, f: Fmt): MapNode {
  const locked = group === "locked" ? 0 : rows.filter((u) => isLocked(u, now)).length;
  return {
    key: `g-${group}`,
    label: group === "stopped" ? f.tr("حسابات موقوفة", "Stopped accounts") : group === "locked" ? f.tr("مقفلة الآن", "Locked now") : f.tr(JOB_GROUP[group].ar, JOB_GROUP[group].en),
    href: groupHref(base, group),
    note: count(rows.length, W.account, f),
    weight: group === "stopped" ? 0.3 : Math.min(1, 0.5 + Math.min(rows.length, 20) / 40),
    face: group === "stopped" ? <UserRoundX /> : group === "locked" ? <Lock /> : <Users />,
    alert: group === "locked" || locked > 0,
    hint: locked ? lockedNote(locked, f) : undefined,
  };
}

/** The first level: the locked ones, then each job (one person alone in a job stands there themself), the stopped ones last. */
export function accountNodes(base: string, { users, teams }: People, now: Date, f: Fmt): MapNode[] {
  const iso = now.toISOString();
  const of = (group: AccountGroup) => accountsIn(users, group, iso);
  const group = (key: AccountGroup) => (of(key).length ? [accountGroupNode(base, key, of(key), iso, f)] : []);
  return [
    ...group("locked"),
    ...JOBS.flatMap((job) => {
      const rows = of(job);
      return rows.length === 1 ? [accountNode(rows[0], teams, accountHref(base, rows[0].id), now, f, f.tr(ROLES[job].ar, ROLES[job].en))] : group(job);
    }),
    ...group("stopped"),
  ];
}

/** One team of a big job. */
export function accountTeamNode(base: string, group: AccountGroup, team: string, rows: AdminUser[], teams: Team[], now: string, f: Fmt): MapNode {
  const t = teams.find((x) => String(x.id) === team);
  const locked = rows.filter((u) => isLocked(u, now)).length;
  return {
    key: `t-${team}`,
    label: t ? nameOf(t, f.lang) : f.tr("بلا فريق", "No team"),
    href: groupHref(base, group, team),
    note: count(rows.length, W.account, f),
    weight: Math.min(1, 0.45 + Math.min(rows.length, 20) / 40),
    face: <Users />,
    alert: locked > 0,
    hint: locked ? lockedNote(locked, f) : undefined,
  };
}

// ---------- the teams and what is wrong with them ----------

export const STRUCTURE = "/admin/structure";
export const FIXES: { key: FixKind; ar: string; en: string; of: (s: Structure) => number }[] = [
  { key: "no-team", ar: "بلا فريق", en: "In no team", of: (s) => s.noTeam.length },
  { key: "no-leader", ar: "فرق بلا قائد", en: "Teams, no leader", of: (s) => s.noLeader.length },
  { key: "idle-leads", ar: "قادة بلا فريق", en: "Leaders, no team", of: (s) => s.idleLeads.length },
  { key: "alone", ar: "قادة بلا أعضاء", en: "Leaders alone", of: (s) => s.leaderAlone.length },
];
export const problemsIn = (s: Structure) => FIXES.reduce((n, x) => n + x.of(s), 0);

export function fixNode(kind: FixKind, n: number, f: Fmt): MapNode {
  const x = FIXES.find((y) => y.key === kind)!;
  return { key: `fix-${kind}`, label: f.tr(x.ar, x.en), href: `${STRUCTURE}?fix=${kind}`, note: f.tr("للإصلاح", "To fix"), weight: 0.7, face: String(n), hint: howMany(n, f) };
}

/** Which team an account stands in here: the one they lead or are in, or the people across teams. */
export function teamOf(s: Structure, users: AdminUser[], id: number): string | undefined {
  const t = s.teams.find((x) => x.leader?.id === id || x.members.some((m) => m.id === id));
  return t ? String(t.team.id) : acrossTeams(users).some((u) => u.id === id) ? NO_TEAM : undefined;
}

export function structureTeamNode(t: Structure["teams"][number], f: Fmt): MapNode {
  const people = t.members.length + (t.leader ? 1 : 0);
  return {
    key: `t${t.team.id}`,
    label: nameOf(t.team, f.lang),
    href: `${STRUCTURE}?team=${t.team.id}`,
    note: t.leader ? count(people, W.person, f) : f.tr("بلا قائد", "No leader"),
    weight: Math.min(1, 0.5 + Math.min(people, 20) / 40),
    face: <Users />,
    more: t.leader ? [{ label: f.tr("القائد", "Leader"), value: nameOf(t.leader, f.lang) }] : [],
  };
}

export const acrossNode = (n: number, f: Fmt): MapNode => ({
  key: "across",
  label: f.tr("على مستوى الشركة", "Across teams"),
  href: `${STRUCTURE}?team=${NO_TEAM}`,
  note: count(n, W.person, f),
  weight: 0.5,
  face: <Network />,
});

// ---------- security ----------

export const SECURITY = "/admin/security";
export type SecurityPart = "sessions" | "failed" | "locked" | "never";
export const SECURITY_PARTS: SecurityPart[] = ["sessions", "failed", "locked", "never"];

export function securityNodes(sessions: AdminSession[], summary: SecuritySummary, f: Fmt): MapNode[] {
  const none = f.tr("لا أحد", "Nobody");
  const locked = summary.locked.length;
  const never = summary.never_signed_in.length;
  // As many wrong passwords on one account, or from one address, as lock an account.
  const tried = Math.max(0, ...summary.by_account.map((a) => a.count), ...summary.by_ip.map((a) => a.count)) >= summary.lock_after;
  const node = (key: SecurityPart, ar: string, en: string, note: string, weight: number, face: React.ReactNode, alert = false, hint?: string): MapNode => ({ key, label: f.tr(ar, en), href: `${SECURITY}?open=${key}`, note, weight, face, alert, hint });
  return [
    node("sessions", "الأجهزة المفتوحة", "Signed in now", count(new Set(sessions.map((s) => s.user_id)).size, W.person, f), 0.7, <MonitorSmartphone />),
    node("failed", "محاولات دخول خاطئة", "Failed sign-ins", summary.failed_total ? f.tr(`${summary.failed_total} في أسبوع`, `${summary.failed_total} in a week`) : f.tr("لا شيء", "None"), 0.6, <ShieldAlert />, tried, tried ? f.tr("كثيرة على حساب واحد أو من جهاز واحد", "Many on one account or from one device") : undefined),
    node("locked", "حسابات مقفلة", "Locked accounts", locked ? count(locked, W.account, f) : none, locked ? 0.8 : 0.4, <Lock />, locked > 0),
    node("never", "لم يدخلوا قط", "Never signed in", never ? count(never, W.account, f) : none, 0.45, <KeyRound />),
  ];
}

// ---------- the system's health ----------

export const HEALTH = "/admin/health";
export type HealthPart = "storage" | "backup" | "data" | "about";
export const HEALTH_PARTS: HealthPart[] = ["storage", "backup", "data", "about"];

/** Where what needs a look is put right, on this map. */
const ATTENTION: Partial<Record<Attention["key"], { ar: string; en: string; href: string }>> = {
  locked: { ar: "حسابات مقفلة", en: "Locked accounts", href: `${SECURITY}?open=locked` },
  never: { ar: "لم يدخلوا قط", en: "Never signed in", href: `${SECURITY}?open=never` },
  no_leader: { ar: "فرق بلا قائد", en: "Teams, no leader", href: `${STRUCTURE}?fix=no-leader` },
  no_team: { ar: "بلا فريق", en: "In no team", href: `${STRUCTURE}?fix=no-team` },
};

export function healthNodes(health: DataHealth, data: People, now: Date, f: Fmt): MapNode[] {
  const look = needsAttention({ ...data, health, now });
  const used = storageUsed(health), quota = health.storage_quota_bytes;
  const b = health.backup;
  const full = look.some((a) => a.key === "storage"), old = look.some((a) => a.key === "backup");
  const node = (key: HealthPart, ar: string, en: string, more: Partial<MapNode>): MapNode => ({ key, label: f.tr(ar, en), href: `${HEALTH}?open=${key}`, weight: 0.5, ...more });
  const filled = quota ? (used > 0 && used / quota < 0.01 ? "<1%" : f.pct(used / quota)) : undefined;
  return [
    ...look.flatMap((a) => {
      const w = ATTENTION[a.key];
      return w ? [{ key: `look-${a.key}`, label: f.tr(w.ar, w.en), href: w.href, note: f.tr("يحتاج انتباهاً", "Needs a look"), weight: 0.6, face: String(a.count), alert: a.level === "high", hint: howMany(a.count, f) }] : [];
    }),
    node("storage", "المساحة", "Storage", {
      face: filled ?? <HardDrive />,
      ring: quota ? used / quota : undefined,
      note: bytesText(used),
      weight: 0.7,
      alert: full,
      hint: hear(f, filled && f.tr(`امتلأ منها ${filled}`, `${filled} full`), full && f.tr("تكاد تمتلئ", "Almost full")),
    }),
    node("backup", "النسخ الاحتياطي", "Backup", {
      face: <DatabaseBackup />,
      note: !b ? f.tr("غير معروف", "Unknown") : b.status === "failed" ? f.tr("فشلت آخر نسخة", "The last one failed") : b.status === "running" ? f.tr("جارٍ الآن", "Running now") : f.ago(b.at, now),
      weight: 0.6,
      alert: old,
      hint: old && b?.status !== "failed" ? f.tr("راجع النسخ", "Check the backup") : undefined,
    }),
    node("data", "حجم البيانات", "How much data", { face: <Database />, note: count(health.tasks, W.task, f) }),
    node("about", "عن النظام", "About the system", { face: <Info />, weight: 0.35 }),
  ];
}

// ---------- the roles and the advanced settings ----------

export const unsaved = (f: Fmt) => f.tr("لم يُحفظ بعد", "Not saved yet");
const toFix = (f: Fmt) => f.tr("يحتاج تصحيحاً", "Has a mistake");

/** Just made: it has no name yet. Not a mistake to shout about. */
export const unnamed = (role: CustomRole) => !role.name.trim() && !role.name_en.trim();

export function roleNode(role: CustomRole, people: number | undefined, state: { changed: boolean; bad: boolean }, f: Fmt): MapNode {
  const nameless = unnamed(role);
  const base = ROLES[role.base];
  return {
    key: role.key,
    label: f.tr(role.name || "دور جديد", role.name_en || role.name || "New role"),
    href: `/permissions?role=${encodeURIComponent(role.key)}`,
    note: nameless ? f.tr("اكتب اسمه", "Give it a name") : state.bad ? toFix(f) : state.changed ? unsaved(f) : f.tr(`مثل ${base.ar}`, `Like ${base.en.toLowerCase()}`),
    weight: Math.min(1, 0.55 + Math.min(people ?? 0, 20) / 50),
    face: people ? String(people) : <UserCog />,
    alert: state.bad && !nameless,
    hint: people ? count(people, W.person, f) : undefined,
    more: [
      { label: f.tr("أصحابه", "People"), value: String(people ?? "…") },
      { label: f.tr("صفحات للقراءة فقط", "Read-only pages"), value: String(role.read_pages?.length ?? 0) },
    ],
  };
}

/** The parts of the advanced settings, by how often they are needed. The page's home (its numbers) is these nodes' notes. */
export const SETTINGS: Exclude<PartKey, "home">[] = ["features", "announce", "permissions", "roles", "notify", "work", "tasks", "security", "names", "history"];
export const settingsPart = (s: string | null) => SETTINGS.find((k) => k === s) ?? null;
const SETTINGS_WEIGHT: Partial<Record<PartKey, number>> = { features: 0.8, announce: 0.7, permissions: 0.65, roles: 0.6, history: 0.35 };

export function settingsNodes(r: AdvancedRules, state: { pending: PartKey[]; bad: PartKey[] }, f: Fmt): MapNode[] {
  const changed = new Map<PartKey, number>();
  for (const d of diffRules(DEFAULT_RULES, r)) changed.set(partOf(d.key), (changed.get(partOf(d.key)) ?? 0) + 1);
  const off = FEATURES.filter((x) => !r.features[x.key]).length;
  const note = (k: PartKey) => {
    if (state.bad.includes(k)) return toFix(f);
    if (state.pending.includes(k)) return unsaved(f);
    if (k === "features") return off ? f.tr(`متوقفة: ${off}`, `${off} off`) : f.tr("كلها تعمل", "All on");
    if (k === "announce") return r.read_only.on ? f.tr("القراءة فقط مفعّلة", "Read-only is on") : r.banner ? f.tr("الإعلان ظاهر", "The banner shows") : f.tr("لا إعلان الآن", "No banner now");
    if (k === "roles") return r.roles.length ? f.tr(`أدوار خاصة: ${r.roles.length}`, `${r.roles.length} of your own`) : undefined;
    const n = changed.get(k);
    return n ? f.tr(`معدَّلة: ${n}`, `${n} changed`) : undefined;
  };
  return SETTINGS.map((k) => {
    const { ar, en, icon: Icon } = PART_NAMES[k];
    return { key: `s-${k}`, label: f.tr(ar, en), href: partHref(k), note: note(k), weight: SETTINGS_WEIGHT[k] ?? 0.5, face: <Icon />, alert: state.bad.includes(k) };
  });
}
