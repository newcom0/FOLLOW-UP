// Projects, tracks, tasks and steps as nodes of the map. Plain functions (tests/unit/nodes-map.test.ts).
import { Search, UserRound, Wrench } from "lucide-react";
import { isFinished, keysOfTone, lateDays, PROJECT_STATE, type Project, type ProjectSummary } from "@/features/projects";
import { epicStats, fitsShow, leadsOf, SHOW_NAMES, statusOf, urgentFirst, type Epic, type Subtask, type Task } from "@/features/tasks";
import type { User } from "@/shared/api/types";
import { arN, enN, W } from "@/shared/lib/count-words";
import type { Fmt } from "@/shared/lib/format";
import type { BoardShow } from "@/shared/lib/board-link";
import { flipMark } from "@/shared/lib/marked-projects";
import { PRIORITY, type MapNode } from "@/shared/ui";
import { nameOf, personFace } from "./faces";
import type { Here } from "./place";
import { blockedNote, brief, hear, lateNote, openNote } from "./words";

export const projectHref = (id: number) => `/projects/${id}`;
export const trackHref = (project: number, track: number) => `/projects/${project}?track=${track}`;
/** The project is in it, so the map knows where the task hangs before it has loaded. */
export const taskHref = (t: Pick<Task, "id" | "project_id">) => `/tasks/${t.id}?project=${t.project_id}`;

/** More tasks than this don't stand round one circle: a search and the late ones apart help then. Fewer stay simple. */
export const MANY = 12;
/** Its press opens find-dialog.tsx beside it. */
export const findNode = (f: Fmt, press: () => void): MapNode => ({ key: "find", label: f.tr("ابحث", "Search"), weight: 0.2, face: <Search />, keep: true, press });

/**
 * Every level is sorted the same way (Yasser, 27 December 2026): what is still open, then one place for what is
 * completed, one for the level's tools, and the "+". A project holds its tracks, a track its tasks, a task its sub-tasks.
 */
const COMPLETED = {
  project: { ar: "المشاريع المكتملة", en: "Completed projects", word: W.project, drag: ["اسحب مشروعاً وضعه هنا لإنهائه.", "Drag a project here to end it."] },
  track: { ar: "المحاور المكتملة", en: "Completed tracks", word: W.track, drag: ["اسحب محوراً وضعه هنا لإكماله.", "Drag a track here to complete it."] },
  task: { ar: "المهام المكتملة", en: "Completed tasks", word: W.task, drag: ["اسحب مهمة وضعها هنا لإكمالها.", "Drag a task here to complete it."] },
  step: { ar: "المهام الفرعية المكتملة", en: "Completed sub-tasks", word: W.subtask, drag: ["اسحب مهمة فرعية وضعها هنا لإكمالها.", "Drag a sub-task here to complete it."] },
} as const;
export const completedNode = (what: keyof typeof COMPLETED, n: number, href: string, f: Fmt): MapNode => {
  const { ar, en, word, drag } = COMPLETED[what];
  return { key: "done", label: f.tr(ar, en), href, weight: 0.35, face: String(n), look: "done", keep: true, takes: true, about: f.tr(drag[0], drag[1]), hint: n ? f.tr(arN(n, word), enN(n, word)) : f.tr("لا شيء بعد", "None yet") };
};
/** What a level can do beside showing its things, behind one node: `note` names a few of them. */
export const toolsNode = (label: string, href: string, note: (string | false | undefined)[], f: Fmt): MapNode => ({
  key: "about",
  label,
  href,
  note: note.filter(Boolean).slice(0, 4).join(f.tr("، ", ", ")),
  weight: 0.35,
  face: <Wrench />,
  keep: true,
});
/** ?done=1: the completed ones of what is open. */
export const wantsDone = (here: Here) => here.query.get("done") === "1";

const tasksWord = (n: number, f: Fmt) => (n ? f.tr(arN(n, W.task), enN(n, W.task)) : f.tr("لا مهام بعد", "No tasks yet"));
const doneOf = (done: number, total: number, f: Fmt) => (total ? f.tr(`أُنجز ${done} من ${total}`, `${done} of ${total} done`) : undefined);

/** The star of a project's circle: `marks` are this person's priorities (shared/lib/marked-projects.ts). */
export const starOf = (p: Pick<Project, "id" | "name" | "name_en">, marks: readonly number[], f: Fmt): MapNode["mark"] => {
  const on = marks.includes(p.id), name = nameOf(p, f.lang);
  return { on, project: p.id, label: f.tr(`أولوية: ${name}`, `Priority: ${name}`), tip: on ? f.tr("أزل الأولوية", "Remove the priority") : f.tr("اجعله أولوية", "Make it a priority"), press: () => flipMark(p.id) };
};

/** `people`: to name who runs it in its details. */
export function projectNode(p: ProjectSummary, f: Fmt, today: string, people?: Map<number, User>, marks?: readonly number[]): MapNode {
  const over = !!p.end && p.state !== "done" && p.end < today;
  const red = p.tasks_late + p.tasks_blocked > 0 || over;
  const ratio = p.tasks_total ? p.tasks_done / p.tasks_total : 0;
  const state = PROJECT_STATE[p.state];
  const late = p.tasks_late > 0 && lateNote(p.tasks_late, f);
  const blocked = p.tasks_blocked > 0 && blockedNote(p.tasks_blocked, f);
  const passed = over && f.tr("تجاوز موعده", "Past its day");
  const note = p.state !== "active" ? f.tr(state.ar, state.en) : late || blocked || passed || tasksWord(p.tasks_total, f);
  return {
    key: `p${p.id}`,
    label: nameOf(p, f.lang),
    href: projectHref(p.id),
    note: hear(f, p.trial && f.tr("تجريبي", "Trial"), note),
    // Bigger with its work, and bigger still when something in it is late or stopped.
    weight: Math.min(1, 0.35 + Math.min(p.tasks_total, 40) / 70 + (red ? 0.2 : 0)),
    face: p.state === "done" ? undefined : f.pct(ratio),
    ring: ratio,
    look: p.state === "done" ? "done" : undefined,
    alert: red && p.state !== "done",
    more: [
      { label: f.tr("مكتملة", "Done"), value: `${p.tasks_done}/${p.tasks_total}` },
      { label: f.tr("متأخرة", "Late"), value: String(p.tasks_late), bad: p.tasks_late > 0 },
      { label: f.tr("متوقفة", "Blocked"), value: String(p.tasks_blocked), bad: p.tasks_blocked > 0 },
      ...(people?.get(p.pm_id) ? [{ label: f.tr("المدير", "Manager"), value: nameOf(people.get(p.pm_id)!, f.lang) }] : []),
      { label: f.tr("الأعضاء", "Members"), value: String(p.member_ids.length) },
      ...(p.end ? [{ label: f.tr("الموعد النهائي", "Deadline"), value: f.day(p.end), bad: over }] : []),
    ],
    about: brief(p.description),
    mark: marks && starOf(p, marks, f),
    hint: hear(f, p.code, doneOf(p.tasks_done, p.tasks_total, f), ...[late, blocked, passed].filter((x) => x !== note)),
  };
}

type P = Pick<Project, "statuses" | "id">;

/** A track with its tasks (`track` null: the tasks in none). */
export function trackNode(project: P, track: Epic | null, tasks: Task[], f: Fmt, today: string, people?: Map<number, User>): MapNode {
  const s = epicStats(tasks, (t) => isFinished(project, t), today);
  const blocked = keysOfTone(project, "blocked");
  const stopped = tasks.filter((t) => blocked.has(t.status)).length;
  const leads = leadsOf(track).flatMap((id) => people?.get(id) ?? []);
  const names = leads.map((u) => nameOf(u, f.lang));
  return {
    key: `t${track?.id ?? 0}`,
    label: track?.title ?? f.tr("بلا محور", "No track"),
    href: trackHref(project.id, track?.id ?? 0),
    note: s.late ? lateNote(s.late, f) : stopped ? blockedNote(stopped, f) : !s.total ? tasksWord(0, f) : s.open ? openNote(s.open, f) : f.tr("مكتمل", "Done"),
    weight: Math.min(1, 0.4 + Math.min(s.total, 12) / 24 + (s.late + stopped ? 0.1 : 0)),
    face: s.total ? `${s.done}/${s.total}` : "0",
    ring: s.total ? s.ratio : undefined,
    tone: track?.tone,
    leads: leads.map((u) => personFace(u, f.lang)),
    look: s.total && !s.open ? "done" : undefined,
    alert: s.late + stopped > 0,
    more: [
      { label: f.tr("مكتملة", "Done"), value: `${s.done}/${s.total}` },
      { label: f.tr("متأخرة", "Late"), value: String(s.late), bad: s.late > 0 },
      { label: f.tr("متوقفة", "Blocked"), value: String(stopped), bad: stopped > 0 },
      { label: f.tr("المهام الفرعية", "Sub-tasks"), value: `${s.subDone}/${s.subTotal}` },
      ...(names.length ? [{ label: names[1] ? f.tr("المسؤولان", "Leads") : f.tr("المسؤول", "Lead"), value: names.join(f.tr("، ", ", ")) }] : []),
      ...(track?.due ? [{ label: f.tr("التسليم", "Due"), value: f.day(track.due), bad: s.open > 0 && track.due < today }] : []),
    ],
    about: brief(track?.description),
    hint: hear(f, !!names.length && f.tr(`${names[1] ? "المسؤولان" : "المسؤول"} ${names.join(" و")}`, `led by ${names.join(" and ")}`), doneOf(s.done, s.total, f), s.late > 0 && stopped > 0 && blockedNote(stopped, f)),
  };
}

const WEIGHTS = { high: 0.75, medium: 0.55, low: 0.4 } as const;

export function taskNode(project: P, t: Task, people: Map<number, User>, f: Fmt, today: string): MapNode {
  const status = statusOf(project, t.status);
  const done = isFinished(project, t);
  const late = lateDays(project as Project, t, today);
  const red = late > 0 || status?.tone === "blocked";
  const who = t.assignee_id ? people.get(t.assignee_id) : undefined;
  const state = status ? (f.lang === "en" ? status.name_en : status.name) : t.status;
  const waits = t.approval?.state === "pending" && f.tr("تنتظر الاعتماد", "Awaiting approval");
  // Nobody does it yet: until it starts, that says more than "New".
  const nobody = !done && !t.assignee_id && f.tr("بلا مسؤول", "Nobody on it");
  const note = late > 0 ? f.due(-late) : waits || (status?.tone === "todo" && nobody) || state;
  return {
    key: `k${t.id}`,
    label: t.title,
    href: taskHref(t),
    note,
    weight: done ? 0.25 : Math.min(1, WEIGHTS[t.priority] + (red ? 0.2 : 0)),
    face: done ? undefined : who ? personFace(who, f.lang) : nobody ? <UserRound /> : t.subtasks_total ? `${t.subtasks_done}/${t.subtasks_total}` : undefined,
    photo: !done && !!who,
    ring: !done && t.subtasks_total ? t.subtasks_done / t.subtasks_total : undefined,
    look: done ? "done" : undefined,
    checked: undefined,
    alert: red,
    more: [
      // Its line under the name may say something more pressing than its state or who does it.
      ...(state !== note ? [{ label: f.tr("الحالة", "State"), value: state }] : []),
      ...(who ? [{ label: f.tr("المسؤول", "Person"), value: nameOf(who, f.lang) }] : []),
      ...(t.helper_ids?.length ? [{ label: f.tr("المشاركون", "Participants"), value: t.helper_ids.map((id) => people.get(id)).filter((u) => !!u).map((u) => nameOf(u, f.lang)).join(f.tr("، ", ", ")) || String(t.helper_ids.length) }] : []),
      { label: f.tr("الأولوية", "Priority"), value: f.tr(PRIORITY[t.priority].ar, PRIORITY[t.priority].en) },
      ...(t.subtasks_total ? [{ label: f.tr("المهام الفرعية", "Sub-tasks"), value: `${t.subtasks_done}/${t.subtasks_total}` }] : []),
      ...(t.due ? [{ label: f.tr("التسليم", "Due"), value: f.day(t.due), bad: late > 0 }] : []),
      ...(status?.tone === "blocked" && t.blocked_reason ? [{ label: f.tr("سبب التوقف", "Why it stopped"), value: brief(t.blocked_reason, 80)!, bad: true }] : []),
    ],
    about: brief(t.description),
    hint: hear(f, t.code, ...[waits, state, who ? nameOf(who, f.lang) : nobody].filter((x) => x !== note), !!t.subtasks_total && f.tr(`المهام الفرعية ${t.subtasks_done} من ${t.subtasks_total}`, `${t.subtasks_done} of ${t.subtasks_total} sub-tasks done`)),
  };
}

export function stepNode(s: Subtask, done: boolean, people: Map<number, User>, f: Fmt, press?: () => void): MapNode {
  const who = s.assignee_id ? people.get(s.assignee_id) : undefined;
  return { key: `s${s.id}`, label: s.title, note: who ? nameOf(who, f.lang) : undefined, weight: 0.1, look: done ? "done" : "todo", checked: done, press, more: [{ label: f.tr("الحالة", "State"), value: done ? f.tr("منجزة", "Done") : f.tr("لم تُنجز بعد", "Not done yet") }], about: press && (done ? f.tr("اضغط لإعادة فتحها.", "Press to open it again.") : f.tr("اضغط لتأشيرها منجزة.", "Press to tick it as done.")) };
}

/** Which tasks a link asks for ("2 late" on a report opens a project's late tasks), as a node of its own; null: no such ask. */
export interface TaskFilter {
  key: string;
  label: string;
  keep: (t: Task) => boolean;
}

/** The late, the open, or those in one state of a project, asked for by ?show=. */
function shown(show: BoardShow, project: Project, f: Fmt, today: string): TaskFilter | null {
  const tone = (name: "blocked" | "review") => {
    const keys = keysOfTone(project, name);
    return (t: Task) => keys.has(t.status) || (name === "review" && t.approval?.state === "pending");
  };
  const key = `show-${show}`;
  if (show === "late") return { key, label: f.tr("متأخرة", "Late"), keep: (t) => lateDays(project, t, today) > 0 };
  if (show === "open") return { key, label: f.tr("مفتوحة", "Open"), keep: (t) => !isFinished(project, t) };
  if (show === "blocked") return { key, label: f.tr("متوقفة", "Blocked"), keep: tone("blocked") };
  if (show === "review") return { key, label: f.tr("قيد المراجعة", "In review"), keep: tone("review") };
  if (show && SHOW_NAMES[show]) return { key, label: f.tr(...SHOW_NAMES[show]), keep: (t) => fitsShow(project, t, show, today) };
  return null;
}

/** In a project with many tasks: the late, the blocked and the ones in review are each one press away, when there are any. */
export function showNodes(project: Project, tasks: Task[], f: Fmt, today: string): MapNode[] {
  if (tasks.length <= MANY) return [];
  return (["late", "blocked", "review"] as const).flatMap((show) => {
    const { key, label, keep } = shown(show, project, f, today)!;
    const n = tasks.filter(keep).length;
    return n ? [{ key, label, href: `${projectHref(project.id)}?show=${show}`, face: String(n), weight: 0.3, keep: true, alert: show !== "review", hint: tasksWord(n, f) }] : [];
  });
}

export function filterOf(here: Here, project: Project, people: Map<number, User>, f: Fmt, today: string): TaskFilter | null {
  const q = here.query;
  const parts: { label: string; keep: (t: Task) => boolean }[] = [];
  const group = shown(q.get("show") as BoardShow, project, f, today);
  if (group) parts.push(group);
  const who = Number(q.get("assignee"));
  if (who) parts.push({ label: nameOf(people.get(who) ?? { name: "" }, f.lang), keep: (t) => t.assignee_id === who || !!t.helper_ids?.includes(who) });
  const phase = q.get("phase");
  if (phase === "none") parts.push({ label: f.tr("بلا مرحلة", "No phase"), keep: (t) => !t.phase_id });
  else if (phase) parts.push({ label: project.phases.find((p) => p.id === Number(phase))?.name ?? f.tr("المرحلة", "Phase"), keep: (t) => t.phase_id === Number(phase) });
  const text = q.get("q")?.trim().toLowerCase();
  if (text) parts.push({ label: `«${text}»`, keep: (t) => `${t.code} ${t.title}`.toLowerCase().includes(text) });
  if (!parts.length) return null;
  // Asked for by its own node: that node opens.
  if (group && parts.length === 1) return group;
  return { key: "found", label: parts.map((p) => p.label).filter(Boolean).join(f.lang === "ar" ? "، " : ", "), keep: (t) => parts.every((p) => p.keep(t)) };
}

/** `finish`: what happens when an open one is let go on "Completed tasks". */
export const taskNodes = (project: Project, tasks: Task[], people: Map<number, User>, f: Fmt, today: string, finish?: (t: Task) => MapNode["finish"]) =>
  urgentFirst(tasks, today, (t) => isFinished(project, t)).map((t) => ({ ...taskNode(project, t, people, f, today), ...(finish && !isFinished(project, t) && { finish: finish(t) }) }));

/** The tasks of a level as they are searched: also by their number, their state and who does them. */
export const findable = (nodes: MapNode[]) => nodes.filter((n) => !n.keep).map((node) => ({ node, words: [node.hint] }));
