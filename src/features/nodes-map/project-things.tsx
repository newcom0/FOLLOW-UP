// A project's own things as nodes of the map: its bugs, sprints and people. Plain functions
// (tests/unit/nodes-map-project-things.test.ts).
import { Bug as BugIcon, ListChecks, Repeat2 } from "lucide-react";
import { BUG_STATUS, bugLateDays, bySeverity, isOpen, SEVERITY, type Bug } from "@/features/bugs";
import { currentSprint, isClosed, isFinished, sprintNumbers, type Project, type Sprint } from "@/features/projects";
import { canEditTask, type Task } from "@/features/tasks";
import type { User } from "@/shared/api/types";
import type { Fmt } from "@/shared/lib/format";
import type { MapNode } from "@/shared/ui";
import { jobOf, nameOf, personFace } from "./faces";
import type { Here } from "./place";
import { hear, lateBugs, openBugs, openNote, urgentBugs } from "./words";
import { projectHref } from "./work";

/** What an address of a project opens beside its work. */
export const TOOLS = ["about", "info", "files", "members", "bugs", "sprints", "timeline", "tasks", "notes", "settings"] as const;
export type Tool = (typeof TOOLS)[number];

/** Which of them an address opens: a page of its own (/projects/1/files), an old view of the board, or ?open=. */
export function toolOf({ path, query }: Here): Tool | null {
  const page = /^\/projects\/\d+\/(files|bugs|settings)/.exec(path)?.[1];
  if (page) return page as Tool;
  if (/^\/bugs(\/|$)/.test(path)) return "bugs";
  const view = query.get("view");
  if (view === "timeline") return "timeline";
  if (view === "sprint" || view === "backlog" || query.get("sprint")) return "sprints";
  const open = query.get("open");
  return open === null ? null : (TOOLS.find((t) => t === open) ?? "about");
}

// ---------- several tasks at once ----------

/** Opens the tasks as a list, to change several of them together (a track's, or the whole project's). */
export const severalNode = (href: string, f: Fmt): MapNode => ({ key: "several", label: f.tr("غيّر عدة مهام", "Change several"), href, weight: 0.25, face: <ListChecks />, keep: true });
/** Worth a node: there are at least two that this person may change. */
export const mayChangeSeveral = (user: User, project: Project, tasks: Task[]) => project.state !== "done" && tasks.filter((t) => canEditTask(user, project, t)).length > 1;

// ---------- bugs ----------

/** The project is in it, so the map knows where the bug hangs before it has loaded. */
export const bugHref = (b: Pick<Bug, "id" | "project_id">) => `/bugs/${b.id}?project=${b.project_id}`;

/** Worth a red point: still open, and critical, high or past its day. */
export const isUrgentBug = (b: Bug, today: string) => isOpen(b) && (b.severity === "critical" || b.severity === "high" || bugLateDays(b, today) > 0);

const BUG_WEIGHT = { critical: 1, high: 0.75, medium: 0.5, low: 0.35 } as const;

export function bugNode(b: Bug, people: Map<number, User>, f: Fmt, today: string): MapNode {
  const late = bugLateDays(b, today);
  const open = isOpen(b);
  const who = b.assignee_id ? people.get(b.assignee_id) : undefined;
  const status = BUG_STATUS[b.status];
  const severity = SEVERITY[b.severity];
  return {
    key: `b${b.id}`,
    label: b.title,
    href: bugHref(b),
    note: late > 0 ? f.due(-late) : f.tr(status.ar, status.en),
    weight: open ? BUG_WEIGHT[b.severity] : 0.25,
    face: !open ? undefined : who ? personFace(who, f.lang) : <BugIcon />,
    photo: open && !!who,
    look: open ? undefined : "done",
    alert: isUrgentBug(b, today),
    more: [
      { label: f.tr("الخطورة", "Severity"), value: f.tr(severity.ar, severity.en), bad: open && (b.severity === "critical" || b.severity === "high") },
      ...(b.due ? [{ label: f.tr("الإصلاح", "Fix by"), value: f.day(b.due), bad: late > 0 }] : []),
    ],
    hint: hear(f, b.code, f.tr(severity.ar, severity.en), late > 0 && f.tr(status.ar, status.en), who && nameOf(who, f.lang)),
  };
}

/** The open ones first, the most severe on top. */
export const bugNodes = (bugs: Bug[], people: Map<number, User>, f: Fmt, today: string) =>
  [...bugs].sort((a, b) => Number(isOpen(b)) - Number(isOpen(a)) || bySeverity(a, b)).map((b) => bugNode(b, people, f, today));

/** What some open bugs ask for: late ones first, then serious ones, then how many they are. */
export function bugsNote(open: Bug[], f: Fmt, today: string) {
  const late = open.filter((b) => bugLateDays(b, today) > 0).length;
  const urgent = open.filter((b) => isUrgentBug(b, today)).length;
  const all = open.length ? openBugs(open.length, f) : f.tr("لا مفتوح منها", "None open");
  const note = late ? lateBugs(late, f) : urgent ? urgentBugs(urgent, f) : all;
  return { note, alert: urgent > 0, hint: note === all ? undefined : all };
}

/** A project's bugs as one node beside its work, with how many are open in it. null: they could not be loaded. */
export function bugsNode(project: number, bugs: Bug[] | null, f: Fmt, today: string): MapNode {
  const open = (bugs ?? []).filter(isOpen);
  return {
    key: "bugs",
    label: f.tr("الأخطاء", "Bugs"),
    href: `${projectHref(project)}/bugs`,
    weight: 0.4,
    face: open.length ? String(open.length) : <BugIcon />,
    keep: true,
    ...(bugs ? bugsNote(open, f, today) : { note: f.tr("تعذّر تحميلها", "Could not be loaded") }),
  };
}

// ---------- sprints ----------

export const sprintHref = (project: number, sprint: number) => `${projectHref(project)}?view=sprint&sprint=${sprint}`;
export const backlogHref = (project: number) => `${projectHref(project)}?view=backlog`;

/** The tasks waiting in no sprint. */
export const backlogOf = (project: Project, tasks: Task[]) => tasks.filter((t) => !t.sprint_id && !isFinished(project, t));

export function sprintNode(project: Project, s: Sprint, tasks: Task[], f: Fmt, today: string): MapNode {
  const n = sprintNumbers(project, s, tasks);
  const closed = isClosed(s);
  // Its days are over and nobody ended it: the tasks left in it wait for a decision.
  const over = !closed && s.end < today;
  const note = closed ? f.tr("انتهت", "Ended") : over ? f.tr("تنتظر الإنهاء", "Waiting to be ended") : s.start > today ? f.tr(`تبدأ ${f.day(s.start)}`, `Starts ${f.day(s.start)}`) : f.tr(`حتى ${f.day(s.end)}`, `Until ${f.day(s.end)}`);
  return {
    key: `sp${s.id}`,
    label: s.name,
    href: sprintHref(project.id, s.id),
    note,
    weight: closed ? 0.25 : s.start <= today ? 0.9 : 0.45,
    face: n.planned ? `${n.done}/${n.planned}` : <Repeat2 />,
    ring: n.planned ? n.ratio : undefined,
    look: closed ? "done" : undefined,
    alert: over,
    more: [
      { label: f.tr("من", "From"), value: f.day(s.start) },
      { label: f.tr("إلى", "To"), value: f.day(s.end), bad: over },
    ],
  };
}

/** The one to work in now, then the coming ones, then the ended ones from the last. */
export function sprintsInOrder(sprints: Sprint[], today: string): Sprint[] {
  const now = currentSprint(sprints, today);
  return [...sprints].sort(
    (a, b) => Number(b === now) - Number(a === now) || Number(isClosed(a)) - Number(isClosed(b)) || (isClosed(a) ? b.start.localeCompare(a.start) : a.start.localeCompare(b.start)),
  );
}

/** Which sprint an address asks for: its number, or the one to work in now (?view=sprint). */
export function sprintOf({ query }: Here, sprints: Sprint[], today: string): Sprint | undefined {
  const id = Number(query.get("sprint"));
  if (id) return sprints.find((s) => s.id === id);
  return query.get("view") === "sprint" ? currentSprint(sprints, today) : undefined;
}

// ---------- people ----------

export const memberHref = (project: number, person: number) => `${projectHref(project)}?open=members&person=${person}`;

/** The project's people: its leader first, then who has the most open work in it. A deleted account is not one of them. */
export function membersOf(project: Project, users: User[], tasks: Task[]): { user: User; open: number }[] {
  const ids = new Set([project.pm_id, ...project.member_ids]);
  return users
    .filter((u) => ids.has(u.id) && !u.deleted_at)
    .map((user) => ({ user, open: tasksFor(project, tasks, user.id).length }))
    .sort((a, b) => Number(b.user.id === project.pm_id) - Number(a.user.id === project.pm_id) || b.open - a.open || a.user.name.localeCompare(b.user.name, "ar"));
}

/** A person's open tasks here, as the one who does them or takes part. */
export const tasksFor = (project: Project, tasks: Task[], person: number) => tasks.filter((t) => !isFinished(project, t) && (t.assignee_id === person || !!t.helper_ids?.includes(person)));

export function projectMemberNode(project: Project, { user, open }: { user: User; open: number }, f: Fmt): MapNode {
  const work = open ? openNote(open, f) : f.tr("لا مهام مفتوحة", "No open tasks");
  const leads = user.id === project.pm_id;
  return {
    key: `u${user.id}`,
    label: nameOf(user, f.lang),
    href: memberHref(project.id, user.id),
    note: leads ? f.tr("المسؤول", "Leader") : work,
    weight: leads ? 0.8 : 0.4 + Math.min(open, 6) / 15,
    face: personFace(user, f.lang),
    photo: true,
    person: user.id,
    more: [{ label: f.tr("مهام مفتوحة", "Open tasks"), value: String(open) }],
    hint: hear(f, jobOf(user, f.lang), leads && work),
  };
}
