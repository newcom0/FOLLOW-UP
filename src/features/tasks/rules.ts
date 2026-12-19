// Who may do what with tasks, and what a status change means. Pure functions: the pages use them to show only
// what a person may do, the demo backend uses the SAME functions to refuse the rest (and the real backend must
// keep the same rules, see docs/backend.md). Tested in tests/unit/task-rules.test.ts.
//
// Not yet decided by the client (BRIEF.md question 5, who approves completion): for now the project's PM, a team
// leader in the project, and the CEO. Kept in `canApprove` only, so changing it later is one line.
import { isFinished, type Project } from "@/features/projects";
import type { TaskStatus, User } from "@/shared/api/types";
import { canTakePart, isCeo, isMember } from "@/shared/lib/access";
import { today } from "@/shared/lib/utils";
import type { Task, TaskEventKind } from "./types";

type P = Pick<Project, "pm_id" | "member_ids" | "statuses">;

/**
 * Create tasks, edit any task, change any task's status: the project's PM, its team leaders, the monitoring officer,
 * and the CEO. The monitoring officer works like a team leader (the client, 7 December 2026: "a monitor can make tasks
 * like a team leader"), in every project, since she follows them all (she sees every project).
 */
export function canManageTasks(user: User, project: P) {
  return isCeo(user) || project.pm_id === user.id || user.role === "monitor" || (user.role === "lead" && isMember(user, project));
}

/**
 * Add a task: the managers above, and everyone working in the project (its members), employees included (the client,
 * 7 December 2026: "any employee in a project can create a task and add people who are with them in the project").
 */
export function canAddTasks(user: User, project: P) {
  return canManageTasks(user, project) || (user.role !== "admin" && isMember(user, project));
}

/**
 * Who someone may put on a task they add. The managers: anyone (an outsider joins the project). Everyone else: only
 * the people already in the project (its manager and members), never someone from outside.
 */
export function canBringIntoProject(user: User, project: P) {
  return canManageTasks(user, project);
}

/**
 * The person who made a task, while still working in the project, owns it: they move it (Done included, no approval),
 * cancel it and edit it as they want (Yasser, 16 December 2026: "if someone made a task he should be able to move or
 * edit it as he wants").
 */
export function madeTask(user: User, project: P, task: Pick<Task, "created_by"> | undefined) {
  return !!task && task.created_by === user.id && user.role !== "admin" && isMember(user, project);
}

/** Edit a task (its title, text, people, days, phase, what it waits for): the managers, and the person who made it. */
export function canEditTask(user: User, project: P, task: Pick<Task, "created_by">) {
  return canManageTasks(user, project) || madeTask(user, project, task);
}

/**
 * Add, change or remove a project's tracks (محاور): the people who manage its tasks (its manager, the CEO, the
 * monitoring officer, a team leader in it). Everyone who sees the project sees its tracks.
 */
export function canManageEpics(user: User, project: P) {
  return canManageTasks(user, project);
}

/**
 * Add, tick, change or remove a task's sub-tasks: whoever may edit the task (its managers and the person who made it)
 * and the people on it (the main person and the participants), who do the steps.
 */
export function canEditSubtasks(user: User, project: P, task: Pick<Task, "created_by" | "assignee_id" | "helper_ids">) {
  return canEditTask(user, project, task) || isOnTask(user.id, task);
}

/** Cancel a task, or bring a cancelled one back: the people who manage the project's tasks, and the person who made it. */
export function canCancelTask(user: User, project: P, task?: Pick<Task, "created_by">) {
  return canManageTasks(user, project) || madeTask(user, project, task);
}

/** Approve (or send back) a task marked done. */
export function canApprove(user: User, project: P) {
  return isCeo(user) || canManageTasks(user, project);
}

/** Everyone working on a task: the main person first, then the participants. */
export function peopleOn(task: Pick<Task, "assignee_id" | "helper_ids">): number[] {
  return [...(task.assignee_id ? [task.assignee_id] : []), ...(task.helper_ids ?? []).filter((id) => id !== task.assignee_id)];
}

/** Whether a person works on a task (its main person or a participant). */
export function isOnTask(userId: number, task: Pick<Task, "assignee_id" | "helper_ids">) {
  return task.assignee_id === userId || !!task.helper_ids?.includes(userId);
}

/**
 * The participants as they are kept: each once, never the main person, and only those `ok` accepts. Used by the form
 * when the main person changes, and by the demo backend.
 */
export function cleanHelpers(ids: number[], assigneeId: number | null | undefined, ok: (id: number) => boolean = () => true) {
  return [...new Set(ids)].filter((id) => id !== assigneeId && ok(id));
}

/** Move a task: the managers, the people working on it (the main person and the participants), and the person who made it. */
export function canMoveTask(user: User, project: P, task: Pick<Task, "assignee_id" | "helper_ids"> & Partial<Pick<Task, "created_by">>) {
  return canManageTasks(user, project) || (isOnTask(user.id, task) && isMember(user, project)) || madeTask(user, project, task as Pick<Task, "created_by">);
}

/** Comment: everyone who can see the project, except the system admin (accounts, not project work). */
export function canComment(user: User, project: P) {
  return canTakePart(user, project);
}

export function statusOf(project: Pick<Project, "statuses">, key: string): TaskStatus | undefined {
  return project.statuses.find((s) => s.key === key);
}

/**
 * A finished or cancelled task's sub-tasks are closed: no ticking, adding or removing until the task is opened again
 * (Yasser, 19 December 2026: a task showed "complete" with 1 of 4 steps done and its steps could still be unticked).
 * Finishing a task finishes all its steps (the server does it with the move).
 */
export function stepsClosed(project: Pick<Project, "statuses">, task: Pick<Task, "status">) {
  const tone = statusOf(project, task.status)?.tone;
  return tone === "done" || tone === "cancelled";
}

/**
 * What happens when `user` moves `task` to `to`:
 * - "forbidden": they may not move this task;
 * - "same": it is already there;
 * - "unknown": the project has no such status;
 * - "managers_only": cancelling a task, or bringing a cancelled one back, by someone who doesn't manage the tasks;
 * - "needs_reason": a blocked or a cancelled status without a reason (ask for one first);
 * - "request_approval": a done status by someone who may not approve: the task stays, a request is made;
 * - "move": the status changes.
 */
export type MovePlan = "forbidden" | "same" | "unknown" | "managers_only" | "needs_reason" | "request_approval" | "move";

export function planMove(user: User, project: P, task: Pick<Task, "status" | "assignee_id" | "helper_ids" | "approval"> & Partial<Pick<Task, "created_by">>, to: string, reason?: string): MovePlan {
  if (!canMoveTask(user, project, task)) return "forbidden";
  const target = statusOf(project, to);
  if (!target) return "unknown";
  if (task.status === to) return "same";
  // Cancelling is a manager's decision (15 December 2026, Yasser: "a team leader can cancel a task"): the project's
  // PM, its team leaders, the monitoring officer and the CEO, and the task's own maker (16 December 2026). The same
  // people bring a cancelled task back.
  if ((target.tone === "cancelled" || statusOf(project, task.status)?.tone === "cancelled") && !canCancelTask(user, project, task as Pick<Task, "created_by">)) return "managers_only";
  if ((target.tone === "blocked" || target.tone === "cancelled") && !reason?.trim()) return "needs_reason";
  // The person the task is given to moves it as they want, Done included, with no approval (Yasser, 15 December 2026:
  // "anyone doing a task can move it how he wants"). Participants and others still ask for approval.
  // The person who made it too (16 December 2026).
  if (target.tone === "done" && !canApprove(user, project) && task.assignee_id !== user.id && !madeTask(user, project, task as Pick<Task, "created_by">)) {
    return task.approval?.state === "pending" && task.approval.to === to ? "same" : "request_approval";
  }
  return "move";
}

/**
 * What a row of the task list may change in place (Yasser, 19 December 2026: "Yes, add them"): exactly what the task's
 * own edit card allows (canEditTask: the managers and the person who made it) for its priority, due day and person,
 * and its status as a move (canMoveTask, with planMove deciding each move). Everyone else sees them read-only.
 */
export function listTools(user: User, project: P, task: Pick<Task, "created_by" | "assignee_id" | "helper_ids">) {
  const edit = canEditTask(user, project, task);
  return { priority: edit, due: edit, assignee: edit, phase: edit, status: canMoveTask(user, project, task) };
}

/** Why a ticked task was left out of a change made to many at once. */
export type BulkSkip = "not_allowed" | "no_change" | "managers_only" | "needs_reason" | "unknown";
export type BulkSkips = Partial<Record<BulkSkip, number>>;

const SKIP_OF: Partial<Record<MovePlan, BulkSkip>> = {
  forbidden: "not_allowed",
  same: "no_change",
  managers_only: "managers_only",
  needs_reason: "needs_reason",
  unknown: "unknown",
};

/**
 * Moving many ticked tasks to one status: each follows planMove as if moved alone. `move` change now, `approval` send
 * a request (done by someone who may not approve it), the rest are counted by why they were left out. Blocked and
 * cancelled need a reason per task, so they are always left out here ("needs_reason").
 */
export function planBulkMove<T extends Pick<Task, "status" | "assignee_id" | "helper_ids" | "approval" | "created_by">>(user: User, project: P, tasks: T[], to: string) {
  const move: T[] = [];
  const approval: T[] = [];
  const skipped: BulkSkips = {};
  for (const t of tasks) {
    const plan = planMove(user, project, t, to);
    if (plan === "move") move.push(t);
    else if (plan === "request_approval") approval.push(t);
    else {
      const why = SKIP_OF[plan] ?? "not_allowed";
      skipped[why] = (skipped[why] ?? 0) + 1;
    }
  }
  return { move, approval, skipped };
}

/**
 * Changing a field of many ticked tasks at once (priority, person): only the tasks this person may edit (canEditTask),
 * and only those the change would really change. `change` gives the patch for a task, or null when it is already so.
 */
export function planBulkEdit<T extends Pick<Task, "created_by">, C>(user: User, project: P, tasks: T[], change: (t: T) => C | null) {
  const edit: { task: T; patch: C }[] = [];
  const skipped: BulkSkips = {};
  for (const t of tasks) {
    const patch = canEditTask(user, project, t) ? change(t) : undefined;
    if (patch === undefined) skipped.not_allowed = (skipped.not_allowed ?? 0) + 1;
    else if (patch === null) skipped.no_change = (skipped.no_change ?? 0) + 1;
    else edit.push({ task: t, patch });
  }
  return { edit, skipped };
}

/**
 * The start day of a new task when none is chosen: the day it is made, in the maker's time zone (the client, 14 December
 * 2026). A due day before it (a task written down late) moves the start back to that day, so start ≤ due still holds.
 */
export function defaultStart(due?: string, now = new Date()) {
  const day = today(0, now);
  return due && due < day ? due : day;
}

/** The history lines that change a task's status (move it to another column). They set `moved_at`. */
export const MOVE_KINDS: ReadonlySet<TaskEventKind> = new Set<TaskEventKind>(["status", "blocked", "unblocked", "approved", "rejected"]);

/** When the task last moved to another status; a task that never moved (or an older server): when it was made. */
export const movedAt = (task: Pick<Task, "moved_at" | "created_at">) => task.moved_at ?? task.created_at;

/** True when the task has moved since it was made (so a "moved" time says something new). */
export const hasMoved = (task: Pick<Task, "moved_at" | "created_at">) => !!task.moved_at && task.moved_at !== task.created_at;

/**
 * Who put the task in the column it is in now (Yasser, 16 December 2026: "let it show who moved the task"): the person
 * of its latest move, or, for a task that never moved, who made it. Undefined when the server doesn't say (an older
 * server without `moved_by`): the card then shows the time alone.
 */
export const movedBy = (task: Pick<Task, "moved_at" | "moved_by" | "created_at" | "created_by">) =>
  task.moved_by ?? (hasMoved(task) ? undefined : task.created_by);

/** How long something has been where it is, cut into whole days, hours and minutes (never below zero). */
export function columnAge(since: string, now: Date) {
  const minutes = Math.max(0, Math.floor((now.getTime() - new Date(since).getTime()) / 60_000));
  return { days: Math.floor(minutes / 1440), hours: Math.floor((minutes % 1440) / 60), minutes: minutes % 60 };
}

/**
 * `moved_at` from a task's history: the time of its latest status line, else when it was made. Used by the demo's
 * seed, and for data saved before `moved_at` existed.
 */
export function movedAtFrom(task: Pick<Task, "created_at">, events: { kind: TaskEventKind; at: string }[]) {
  const moves = events.filter((e) => MOVE_KINDS.has(e.kind)).map((e) => e.at);
  return moves.sort().at(-1) ?? task.created_at;
}

/** Limits that the form and the server share. */
/**
 * The "done" column of the board shows the latest finished tasks first, 5 at a time, with "Show more" (the client,
 * 7 December 2026: "make the completed 5, and a button to see more"), so a long history doesn't make the board tall.
 */
export const DONE_SHOWN = 5;
export const latestFirst = <T extends Pick<Task, "updated_at">>(list: T[]) => list.slice().sort((a, b) => b.updated_at.localeCompare(a.updated_at));

export const LIMITS = {
  title: 160,
  description: 5000,
  comment: 2000,
  reason: 300,
  /** Tasks one task may wait for. */
  dependencies: 10,
  /** Participants on one task, besides the main person. */
  helpers: 8,
  /** A track's title, and how many tracks one project may have. */
  epicTitle: 80,
  epics: 30,
  /** A sub-task's title, and how many sub-tasks one task may have. */
  subtaskTitle: 160,
  subtasks: 30,
};

type Dep = Pick<Task, "id" | "status" | "depends_on">;

/** The tasks this one waits for that aren't finished yet (a cancelled one no longer holds it up). While there are any, the task can't be marked done. */
export function openDependencies<T extends Dep>(project: Pick<Project, "statuses">, task: Pick<Task, "depends_on">, all: T[]): T[] {
  const ids = new Set(task.depends_on ?? []);
  return all.filter((t) => ids.has(t.id) && !isFinished(project, t));
}

/** The tasks that wait for this one. */
export const waitingOn = <T extends Dep>(task: Pick<Task, "id">, all: T[]) => all.filter((t) => t.depends_on?.includes(task.id));

/**
 * True when "task waits for `dependsOn`" would make a loop (A waits for B, B waits for A, through any chain): then
 * none of them could ever be done.
 */
export function makesLoop(taskId: number, dependsOn: number[], all: Pick<Task, "id" | "depends_on">[]) {
  const byId = new Map(all.map((t) => [t.id, t]));
  const seen = new Set<number>();
  const stack = [...dependsOn];
  while (stack.length) {
    const id = stack.pop()!;
    if (id === taskId) return true;
    if (seen.has(id)) continue;
    seen.add(id);
    stack.push(...(byId.get(id)?.depends_on ?? []));
  }
  return false;
}

const PRIORITY_RANK = { high: 0, medium: 1, low: 2 } as const;

/**
 * The order of the tasks on the project's orbit (Yasser, 19 December 2026: "make them better sorted"): open work before
 * finished work (when a group mixes them, by person or phase); then the late ones
 * first (the longest late at the top), then by priority, high first, then the nearest due day (none last), then by
 * code, so the same tasks always sit in the same places.
 */
export function urgentFirst<T extends Pick<Task, "priority" | "due" | "code">>(list: T[], day: string, done: (t: T) => boolean = () => false): T[] {
  // Dates as plain text (YYYY-MM-DD) compare in time order; "~" sorts after every digit, so "none" goes last.
  const cmp = (x: string, y: string) => (x < y ? -1 : x > y ? 1 : 0);
  const lateKey = (t: T) => (t.due && t.due < day && !done(t) ? t.due : "~");
  return list.slice().sort(
    (a, b) =>
      Number(done(a)) - Number(done(b)) ||
      cmp(lateKey(a), lateKey(b)) ||
      PRIORITY_RANK[a.priority] - PRIORITY_RANK[b.priority] ||
      cmp(a.due ?? "~", b.due ?? "~") ||
      a.code.localeCompare(b.code, "en", { numeric: true }),
  );
}
