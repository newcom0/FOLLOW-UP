import type { BugEvent } from "@/features/bugs";
import type { Project, ProjectEvent } from "@/features/projects";
import type { TaskEvent } from "@/features/tasks";

/** A project, with what is needed to put its history in words and to say how far it is. */
export interface OverviewProject extends Pick<Project, "id" | "name" | "name_en" | "state" | "statuses" | "phases"> {
  done: number;
  total: number;
  late: number;
}

/** A task that someone is on now: its status is in the "in progress" family. */
export interface OverviewTask {
  id: number;
  code: string;
  title: string;
  project_id: number;
  assignee_id?: number;
  helper_ids?: number[];
  status: string;
  due?: string;
}

/** One line of a history (a task's, a project's or a bug's), and what it is about. */
export type Happening = {
  at: string;
  actor_id: number;
  project_id: number;
  item: { id: number; code?: string; title: string; title_en?: string };
} & ({ on: "task"; event: TaskEvent } | { on: "project"; event: ProjectEvent } | { on: "bug"; event: BugEvent });

export interface Overview {
  /** Since the day that was asked for, the newest first. */
  happenings: Happening[];
  projects: OverviewProject[];
  doing: OverviewTask[];
}
