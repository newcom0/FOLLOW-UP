// Who may do what with tasks, and what a status change means. Pure functions: the pages use them to show only
// what a person may do, the demo backend uses the SAME functions to refuse the rest (and the real backend must
// keep the same rules, see docs/backend.md). Tested in tests/unit/task-rules.test.ts.
//
// Not yet decided by the client (BRIEF.md question 5, who approves completion): for now the project's PM, a team
// leader in the project, and the CEO. Kept in `canApprove` only, so changing it later is one line.
import { isDone, type Project } from "@/features/projects";
import type { TaskStatus, User } from "@/shared/api/types";
import { canTakePart, isCeo, isMember } from "@/shared/lib/access";
import type { Task } from "./types";

type P = Pick<Project, "pm_id" | "member_ids" | "statuses">;

/**
 * Create tasks, edit any task, change any task's status: the project's PM, its team leaders, the monitoring officer,
 * and the CEO. The monitoring officer works like a team leader (the client, 7 December 2026: "a monitor can make tasks
 * like a team leader"), in every project, since she follows them all (she sees every project).
 */
export function canManageTasks(user: User, project: P) {
  return isCeo(user) || project.pm_id === user.id || user.role === "monitor" || (user.role === "lead" && isMember(user, project));
}

/** Approve (or send back) a task marked done. */
export function canApprove(user: User, project: P) {
  return isCeo(user) || canManageTasks(user, project);
}

/** Move a task: the managers, or the person the task is assigned to. */
export function canMoveTask(user: User, project: P, task: Pick<Task, "assignee_id">) {
  return canManageTasks(user, project) || (task.assignee_id === user.id && isMember(user, project));
}

/** Comment: everyone who can see the project, except the system admin (accounts, not project work). */
export function canComment(user: User, project: P) {
  return canTakePart(user, project);
}

export function statusOf(project: Pick<Project, "statuses">, key: string): TaskStatus | undefined {
  return project.statuses.find((s) => s.key === key);
}

/**
 * What happens when `user` moves `task` to `to`:
 * - "forbidden": they may not move this task;
 * - "same": it is already there;
 * - "unknown": the project has no such status;
 * - "needs_reason": a blocked status without a reason (ask for one first);
 * - "request_approval": a done status by someone who may not approve: the task stays, a request is made;
 * - "move": the status changes.
 */
export type MovePlan = "forbidden" | "same" | "unknown" | "needs_reason" | "request_approval" | "move";

export function planMove(user: User, project: P, task: Pick<Task, "status" | "assignee_id" | "approval">, to: string, reason?: string): MovePlan {
  if (!canMoveTask(user, project, task)) return "forbidden";
  const target = statusOf(project, to);
  if (!target) return "unknown";
  if (task.status === to) return "same";
  if (target.tone === "blocked" && !reason?.trim()) return "needs_reason";
  if (target.tone === "done" && !canApprove(user, project)) {
    return task.approval?.state === "pending" && task.approval.to === to ? "same" : "request_approval";
  }
  return "move";
}

/** Limits that the form and the server share. */
export const LIMITS = {
  title: 160,
  description: 5000,
  comment: 2000,
  reason: 300,
  /** Tasks one task may wait for. */
  dependencies: 10,
};

type Dep = Pick<Task, "id" | "status" | "depends_on">;

/** The tasks this one waits for that aren't done yet. While there are any, the task can't be marked done. */
export function openDependencies<T extends Dep>(project: Pick<Project, "statuses">, task: Pick<Task, "depends_on">, all: T[]): T[] {
  const ids = new Set(task.depends_on ?? []);
  return all.filter((t) => ids.has(t.id) && !isDone(project, t));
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
