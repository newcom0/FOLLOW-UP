// "Today" as nodes of the map: only what needs this person now. Plain functions (tests/unit/nodes-map-today.test.ts).
import { BadgeCheck, BellRing, Bug as BugIcon, Cake, CalendarClock, CalendarDays, ClipboardList, FolderKanban, Hand, Hourglass, Mail, Megaphone } from "lucide-react";
import type { Announcement } from "@/features/announcements";
import { bugLateDays, isOpen, type Bug } from "@/features/bugs";
import { canTrackRequests, canUseCeoInbox, type MonitorNote } from "@/features/monitoring";
import { isFinished, keysOfTone, lateDays, type ProjectSummary } from "@/features/projects";
import type { TeamListRow } from "@/features/ratings";
import { canApprove, type Task } from "@/features/tasks";
import type { User } from "@/shared/api/types";
import { profileHref } from "@/shared/lib/people";
import { upcomingBirthdays } from "@/shared/lib/birthday";
import { arN, enN, W } from "@/shared/lib/count-words";
import type { Fmt } from "@/shared/lib/format";
import { daysBetween } from "@/shared/lib/utils";
import type { MapNode } from "@/shared/ui";
import { announcementNode, announcementOrder } from "./announcements";
import { nameOf, personFace } from "./faces";
import { approvesIn, waitsForApproval } from "./my-tasks";
import { asksMonitor, INBOX, inboxNode, inboxOrder, isNew, isUnread, MY_REQUESTS, noteHref, receivedNode, receivedOrder, requestNode, REQUESTS, requestOrder } from "./notes";
import { waits } from "./people";
import { bugNodes } from "./project-things";
import { hear, howMany } from "./words";
import { projectNode, taskNode } from "./work";

export const TODAY = "/dashboard";
export const TODAY_KEYS = ["inbox", "requests", "received", "approvals", "late", "blocked", "projects", "bugs", "due", "news", "teams", "birthdays", "soon"] as const;
export type TodayKey = (typeof TODAY_KEYS)[number];
export const todayHref = (key: TodayKey) => `${TODAY}?show=${key}`;

/** How many circles Today shows before things of one kind go behind one circle. */
export const ROOM = 10;
const SOON_DAYS = 7;

export interface Work {
  task: Task;
  project: ProjectSummary;
}

export interface TodayData {
  me: User;
  users: User[];
  projects: ProjectSummary[];
  /** Those this person made a priority. */
  marks?: readonly number[];
  /** The tasks of the projects this person watches (watchedBy), and their own. */
  work: Work[];
  /** The projects past their day or behind their plan (the reports count them). */
  attention: { id: number; overdue: boolean; behind: boolean }[];
  inbox: MonitorNote[];
  requests: MonitorNote[];
  received: MonitorNote[];
  news: Announcement[];
  bugs: Bug[];
  teams: TeamListRow[];
}

/** One kind of thing that waits: its own circle, and the things themselves. */
export interface TodayGroup {
  key: TodayKey;
  node: MapNode;
  things: MapNode[];
  /** Good to know, but nobody has to do anything: always one small circle. */
  quiet?: boolean;
  /** Its circle leads to another place on the map, where these things are listed. */
  elsewhere?: boolean;
}

const runs = (me: Pick<User, "role">) => me.role === "pm" || me.role === "lead";
/** Whose work this person follows: a manager or a leader, the projects they run; the CEO and monitoring, all of them. */
export const watchedBy = (me: User, projects: ProjectSummary[]) => (runs(me) ? approvesIn(me, projects) : projects.filter((p) => p.state !== "done"));

const WORDS: Record<TodayKey, { ar: string; en: string; note_ar?: string; note_en?: string; weight: number; face: React.ReactNode; alert?: boolean }> = {
  inbox: { ar: "ملاحظات لم تفتحها", en: "Notes not opened", note_ar: "من المتابعة", note_en: "From monitoring", weight: 0.8, face: <Mail /> },
  requests: { ar: "طلبات تنتظرك", en: "Requests for you", note_ar: "من الموظفين", note_en: "From employees", weight: 0.8, face: <ClipboardList /> },
  received: { ar: "ملاحظات لك", en: "Notes for you", note_ar: "من المتابعة", note_en: "From monitoring", weight: 0.7, face: <Mail /> },
  approvals: { ar: "تنتظر موافقتك", en: "Waiting for your OK", weight: 0.8, face: <BadgeCheck /> },
  late: { ar: "مهام متأخرة", en: "Late tasks", note_ar: "فات موعدها", note_en: "Past their day", weight: 0.9, face: <Hourglass />, alert: true },
  blocked: { ar: "مهام متوقفة", en: "Blocked tasks", note_ar: "تحتاج إلى حل", note_en: "Need a solution", weight: 0.75, face: <Hand />, alert: true },
  projects: { ar: "مشاريع تحتاج قراراً", en: "Projects to decide on", note_ar: "متأخرة عن الخطة", note_en: "Behind their plan", weight: 0.75, face: <FolderKanban />, alert: true },
  bugs: { ar: "أخطاء عاجلة", en: "Urgent bugs", weight: 0.65, face: <BugIcon />, alert: true },
  due: { ar: "تُسلَّم اليوم", en: "Due today", weight: 0.7, face: <CalendarClock /> },
  news: { ar: "إعلانات جديدة", en: "New announcements", note_ar: "لم تقرأها بعد", note_en: "Not read yet", weight: 0.5, face: <Megaphone /> },
  teams: { ar: "فرق تنتظر تقييماً", en: "Teams to rate", note_ar: "لم تُقيَّم منذ شهر", note_en: "Not rated for a month", weight: 0.5, face: <BellRing /> },
  birthdays: { ar: "أعياد الميلاد", en: "Birthdays", note_ar: "خلال 30 يوماً", note_en: "The next 30 days", weight: 0.3, face: <Cake /> },
  soon: { ar: "الأيام القادمة", en: "Coming days", weight: 0.3, face: <CalendarDays /> },
};

export function todayGroups(d: TodayData, f: Fmt, today: string, now = new Date()): TodayGroup[] {
  const { tr } = f;
  const { me } = d;
  const people = new Map(d.users.map((u) => [u.id, u]));
  const group = (key: TodayKey, things: MapNode[], more: Partial<TodayGroup> = {}, node: Partial<MapNode> = {}): TodayGroup => {
    const w = WORDS[key];
    return {
      key,
      things,
      node: { key: `today-${key}`, label: tr(w.ar, w.en), href: todayHref(key), note: w.note_ar && tr(w.note_ar, w.note_en!), weight: w.weight, face: things.length ? String(things.length) : w.face, alert: w.alert && things.length > 0, keep: more.quiet, hint: howMany(things.length, f), ...node },
      ...more,
    };
  };

  // A task is in one group only, the one that says most about what to do with it.
  const heaps: Record<"approvals" | "late" | "blocked" | "due" | "soon", Work[]> = { approvals: [], late: [], blocked: [], due: [], soon: [] };
  for (const w of d.work) {
    const { task: t, project: p } = w;
    if (isFinished(p, t)) continue;
    const days = t.due ? daysBetween(today, t.due) : undefined;
    if (waitsForApproval(t) && canApprove(me, p)) heaps.approvals.push(w);
    else if (lateDays(p, t, today) > 0) heaps.late.push(w);
    else if (keysOfTone(p, "blocked").has(t.status)) heaps.blocked.push(w);
    else if (days === 0) heaps.due.push(w);
    else if (days !== undefined && days <= SOON_DAYS) heaps.soon.push(w);
  }
  const RANK = { high: 0, medium: 1, low: 2 } as const;
  const tasks = (list: Work[], note?: (t: Task) => string) =>
    [...list]
      .sort((a, b) => (a.task.due ?? "9999").localeCompare(b.task.due ?? "9999") || RANK[a.task.priority] - RANK[b.task.priority])
      .map(({ task, project }): MapNode => {
        const node = taskNode(project, task, people, f, today);
        // What its own line said (its state, how late it is) is still heard when the group's line stands there instead.
        return { ...node, note: note ? note(task) : node.note, hint: hear(f, !!note && node.note, node.hint), more: [{ label: tr("المشروع", "Project"), value: nameOf(project, f.lang) }, ...(node.more ?? [])] };
      });

  const projects = d.attention.flatMap((a) => {
    const p = d.projects.find((x) => x.id === a.id);
    return p ? [{ ...projectNode(p, f, today, undefined, d.marks), note: a.overdue ? tr("تجاوز موعده", "Past its day") : tr("متأخر عن الخطة", "Behind the plan"), alert: true }] : [];
  });
  const mine = new Set(watchedBy(me, d.projects).map((p) => p.id));
  const urgent = d.bugs.filter((b) => isOpen(b) && mine.has(b.project_id) && (b.severity === "critical" || bugLateDays(b, today) > 0));
  // Among tasks: it says it is a bug.
  const lateBug = new Set(urgent.filter((b) => bugLateDays(b, today) > 0).map((b) => `b${b.id}`));
  const bugs = bugNodes(urgent, people, f, today).map((n) => ({ ...n, note: lateBug.has(n.key) ? tr("خطأ متأخر", "Late bug") : tr("خطأ حرج", "Critical bug") }));
  const unrated = d.teams.filter((r) => r.can_rate && waits(r.ratings?.last?.created_at, now));
  const born = me.role === "monitor" ? upcomingBirthdays(d.users, today) : [];
  const birthdays = born.map(({ person, date, days }): MapNode => ({
    key: `u${person.id}`,
    label: nameOf(person, f.lang),
    href: profileHref(person.id),
    // The day and the month only: never the year or the age.
    note: days === 0 ? tr("عيد ميلاد اليوم", "Birthday today") : `${f.day(date)}`,
    weight: days === 0 ? 0.7 : days <= SOON_DAYS ? 0.5 : 0.35,
    face: personFace(person, f.lang),
    photo: true,
    person: person.id,
    hint: days ? f.due(days) : undefined,
  }));

  const list = [
    group("inbox", canUseCeoInbox(me) ? inboxOrder(d.inbox.filter(isNew)).map((n) => inboxNode(n, people, noteHref(INBOX, n.id), f)) : []),
    group("requests", canTrackRequests(me) && !canUseCeoInbox(me) ? requestOrder(d.requests.filter((n) => n.kind === "request" && asksMonitor(n))).map((n) => requestNode(n, people, noteHref(REQUESTS, n.id), f)) : []),
    group("received", receivedOrder(d.received.filter((n) => isUnread(n, me.id)), me.id).map((n) => receivedNode(n, me.id, noteHref(`${MY_REQUESTS}?tab=received`, n.id), f))),
    group("approvals", tasks(heaps.approvals, () => tr("تنتظر موافقتك", "Waiting for your OK")), {}, { note: tr("مهام أُنجزت", "Finished tasks") }),
    group("late", tasks(heaps.late)),
    group("blocked", tasks(heaps.blocked)),
    group("projects", projects),
    group("bugs", bugs, {}, { note: tr("حرجة أو متأخرة", "Critical or late") }),
    group("due", tasks(heaps.due, () => tr("تُسلَّم اليوم", "Due today")), {}, { note: f.day(today) }),
    group("news", announcementOrder(d.news.filter((a) => !a.seen)).map((a) => announcementNode(a, people, me, f))),
    // The teams themselves are listed in their own section, with their ratings.
    group("teams", unrated.map((r) => ({ key: `team${r.team.id}`, label: nameOf(r.team, f.lang) })), { elsewhere: true }, { href: "/teams?show=waiting" }),
    group("birthdays", birthdays, { quiet: true }),
    group("soon", runs(me) ? tasks(heaps.soon, (t) => f.due(daysBetween(today, t.due!))) : [], { quiet: true }, { note: tr(arN(heaps.soon.length, W.task), enN(heaps.soon.length, W.task)), hint: undefined }),
  ];
  return list.filter((g) => g.things.length);
}

/**
 * The circles of Today. A few things stand there themselves, so one press opens the thing; when they are many, the kinds
 * that hold the most go behind one circle each, until there is room. A kind of one or two is never worth a circle.
 */
export function todayNodes(groups: TodayGroup[], room = ROOM): MapNode[] {
  const needs = groups.filter((g) => !g.quiet);
  const shut = new Set(needs.filter((g) => g.elsewhere).map((g) => g.key));
  const total = () => needs.reduce((n, g) => n + (shut.has(g.key) ? 1 : g.things.length), 0);
  while (total() > room) {
    const biggest = needs.filter((g) => !shut.has(g.key) && g.things.length > 2).sort((a, b) => b.things.length - a.things.length)[0];
    if (!biggest) break;
    shut.add(biggest.key);
  }
  // Someone's birthday today is worth its own circle, the coming ones are not.
  const born = groups.filter((g) => g.key === "birthdays").flatMap((g) => g.things.filter((n) => n.hint === undefined));
  return [...needs.flatMap((g) => (shut.has(g.key) ? [g.node] : g.things)), ...born, ...groups.filter((g) => g.quiet).map((g) => g.node)];
}

/** What a kind's circle is called when nothing of it is left (its address is still open). */
export const emptyGroup = (key: TodayKey, f: Fmt): MapNode => ({ key: `today-${key}`, label: f.tr(WORDS[key].ar, WORDS[key].en), href: todayHref(key), weight: 0.4, face: WORDS[key].face });
