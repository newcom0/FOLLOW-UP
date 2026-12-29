// "My tasks" as nodes of the map. Plain functions (tests/unit/nodes-map-my-tasks.test.ts).
import { isFinished, type Project } from "@/features/projects";
import { canAddTasks, canApprove, type Task } from "@/features/tasks";
import type { User } from "@/shared/api/types";
import type { Fmt } from "@/shared/lib/format";
import { daysBetween } from "@/shared/lib/utils";
import type { MapNode } from "@/shared/ui";
import { nameOf } from "./faces";
import { hear } from "./words";
import { taskNode } from "./work";

export const MY_TASKS = "/my-tasks";
/** A task opened from here keeps hanging here. */
export const myTaskHref = (id: number) => `/tasks/${id}?in=my-tasks`;

type P = Pick<Project, "id" | "statuses" | "name" | "name_en" | "state" | "pm_id" | "member_ids">;

/** My tasks in the projects still at work: the open ones by their day (so the latest come first, those with no day last), and the finished ones, the newest first. */
export function splitMine(tasks: Task[], projects: P[]) {
  const of = new Map(projects.map((p) => [p.id, p]));
  const mine = tasks.flatMap((task) => {
    const project = of.get(task.project_id);
    return project && project.state !== "done" ? [{ task, project, done: isFinished(project, task) }] : [];
  });
  return {
    open: mine.filter((m) => !m.done).sort((a, b) => (a.task.due ?? "9999").localeCompare(b.task.due ?? "9999") || a.task.code.localeCompare(b.task.code, "en", { numeric: true })),
    done: mine.filter((m) => m.done).sort((a, b) => b.task.updated_at.localeCompare(a.task.updated_at)),
  };
}

/**
 * One of my tasks: when it is due matters here, not whose it is. `whose`: the people, for tasks of others (to approve).
 * `named`: they are from several projects, so each says in its line which one it is in.
 */
export function myTaskNode({ task, project }: { task: Task; project: P }, f: Fmt, today: string, { whose, named }: { whose?: Map<number, User>; named?: boolean } = {}): MapNode {
  const node = taskNode(project, task, whose ?? new Map(), f, today);
  const where = nameOf(project, f.lang);
  const when = isFinished(project, task) || task.approval?.state === "pending" || node.alert || !task.due ? null : f.due(daysBetween(today, task.due));
  return {
    ...node,
    href: myTaskHref(task.id),
    note: hear(f, when ?? node.note, named && where),
    more: [{ label: f.tr("المشروع", "Project"), value: where }, ...(node.more ?? [])],
    hint: hear(f, when !== null && node.note, node.hint, !named && where),
  };
}

/** Whether these are from more than one project. */
export const fromSeveral = (tasks: Pick<Task, "project_id">[]) => new Set(tasks.map((t) => t.project_id)).size > 1;

/** The projects whose finished tasks wait for this person's word. */
export const approvesIn = (user: User, projects: P[]) => projects.filter((p) => p.state !== "done" && canApprove(user, p));
export const waitsForApproval = (t: Task) => t.approval?.state === "pending";

/** The projects this person may add a task to. */
export const addsIn = <T extends P>(user: User, projects: T[]) => projects.filter((p) => p.state !== "done" && canAddTasks(user, p));
