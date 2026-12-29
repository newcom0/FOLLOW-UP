// A circle that was let go on "Completed" (Yasser, 27 December 2026: "drag a node and put it in its completed place, with
// a confirmation before it is moved"): what may happen to it, by the same rules as everywhere else. Plain functions
// (tests/unit/nodes-map-finish.test.ts).
import { canEndProject, isFinished, keysOfTone, type Project } from "@/features/projects";
import { canEditSubtasks, planMove, stepsClosed, type Subtask, type Task } from "@/features/tasks";
import type { User } from "@/shared/api/types";

type P = Pick<Project, "id" | "statuses" | "pm_id" | "member_ids" | "state">;

export type Finishing =
  | { what: "project"; project: Pick<Project, "id" | "name" | "name_en" | "pm_id"> }
  /** `tasks`: all of the track's. A track is completed when they all are. */
  | { what: "track"; project: P; name: string; tasks: Task[] }
  | { what: "task"; project: P; task: Task }
  | { what: "step"; project: P; task: Task; step: Subtask };

export interface FinishPlan {
  /** The status that means "done" in this project. */
  to: string;
  /** Changed now. */
  move: Task[];
  /** Sent to whoever runs the project, for their OK: they stay open until then. */
  approval: Task[];
  /** Not theirs to complete. */
  left: number;
  /** Already sent, and waiting. */
  waiting: number;
}

const doneKey = (project: P) => [...keysOfTone(project, "done")][0] ?? "done";

/** The open ones of these tasks, each as if it were completed alone. */
export function planTasks(user: User, project: P, tasks: Task[]): FinishPlan {
  const plan: FinishPlan = { to: doneKey(project), move: [], approval: [], left: 0, waiting: 0 };
  for (const t of tasks) {
    if (isFinished(project, t)) continue;
    const way = planMove(user, project as Project, t, plan.to);
    if (way === "move") plan.move.push(t);
    else if (way === "request_approval") plan.approval.push(t);
    else if (way === "same") plan.waiting += 1;
    else plan.left += 1;
  }
  return plan;
}

/** May this person do anything at all with it? */
export function mayFinish(user: User, f: Finishing): boolean {
  if (f.what === "project") return canEndProject(user, f.project);
  if (f.what === "step") return canEditSubtasks(user, f.project as Project, f.task) && !stepsClosed(f.project as Project, f.task);
  const plan = planTasks(user, f.project, f.what === "task" ? [f.task] : f.tasks);
  return plan.move.length + plan.approval.length > 0;
}
