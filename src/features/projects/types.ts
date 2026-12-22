// The data shapes of projects and sprints, shared by the real API, the fake one and the pages.
import type { Priority, StatusTone, TaskStatus } from "@/shared/api/types";

export type ProjectState = "planned" | "active" | "paused" | "done";

/** A stage of a project. Optional (the brief): a project with no phases has `phases: []`. */
export interface Phase {
  id: number;
  name: string;
}

export interface Project {
  id: number;
  code: string;
  name: string;
  name_en?: string;
  description: string;
  pm_id: number;
  member_ids: number[];
  start: string;
  /**
   * The expected end day (the deadline). Optional since 14 December 2026: the forms have a switch next to it, and a
   * project may have none ("no deadline"). Without it the project is never late and nothing is planned by a day.
   */
  end?: string;
  state: ProjectState;
  priority: Priority;
  /** Some projects work in sprints, some don't (the brief): the board shows the sprint only when true. */
  uses_sprints: boolean;
  /** The statuses of this project, in board order. */
  statuses: TaskStatus[];
  /** The project's phases, in order. Empty when the project doesn't use phases. */
  phases: Phase[];
  /** Who created it (set by the server; may be missing on projects made before 8 December 2026). */
  created_by?: number;
  /** A project being tried out («تجريبي»): set by the monitor or the CEO (canMarkTrial), shown next to its name. */
  trial?: boolean;
  /** Overwatch is on for the person asking: they hear of every new and finished task here (section 7.1). */
  watching?: boolean;
  /** The project's one short video (up to a minute), shown as a small planet in its sky; null or missing: none yet. */
  video?: ProjectVideo | null;
}

/**
 * A short video that shows the project (Yasser, 21 December 2026: "a place for short videos in the project… up to 60
 * seconds… one video for a project"). Set and replaced by who manages the project (canSetProjectVideo).
 */
export interface ProjectVideo {
  url: string;
  /** Its length in seconds (at most VIDEO_LIMITS.seconds). */
  duration: number;
  /** In bytes. */
  size: number;
  name: string;
  uploaded_by: number;
  uploaded_at: string;
}

/** A project in a list, with its counts (worked out by the server). */
export interface ProjectSummary extends Project {
  tasks_total: number;
  tasks_done: number;
  tasks_late: number;
  tasks_blocked: number;
}

export interface Sprint {
  id: number;
  project_id: number;
  name: string;
  start: string;
  end: string;
  /** Where the plan says the sprint should be today, 0–1 (for "64% done of 70% planned"). */
  planned_ratio: number;
  /** When the sprint was ended. A closed sprint can't change and takes no new tasks. */
  closed_at?: string;
  /** Its numbers when it was ended (kept, because its unfinished tasks moved away). */
  result?: SprintResult;
}

/** A sprint's final numbers: tasks in it when it ended, how many were done, how many moved on (and where). */
export interface SprintResult {
  planned: number;
  done: number;
  moved: number;
  /** The sprint the unfinished tasks went to; none = back to the backlog. */
  moved_to?: number;
}

/** Ending a sprint (the brief: unfinished tasks need handling): where its unfinished tasks go. null = the backlog. */
export interface SprintClose {
  move_to: number | null;
}

/** A new project. The server makes the code (PRJ-…) and starts it with the seven base statuses. */
export interface ProjectInput {
  name: string;
  name_en?: string;
  description: string;
  pm_id: number;
  member_ids: number[];
  start: string;
  /** Left out (or "" on a change) = no deadline. */
  end?: string;
  priority: Priority;
  uses_sprints: boolean;
  /** Start from a template: its statuses, phases and tasks are copied into the new project. */
  template_id?: number;
  /** A trial project: only the monitor and the CEO may send it (403 for anyone else). Absent from a change: it stays. */
  trial?: boolean;
}

/** One task of a template: what to do, not who or when (those belong to the real project). */
export interface TemplateTask {
  title: string;
  description: string;
  priority: Priority;
  /** The phase's name in the template, if the template has phases. */
  phase?: string;
}

/**
 * A project template (the brief: "templates for recurring projects, so they can be created easily"): a project's
 * statuses, phases, sprint setting and task list, saved under a name. Nobody's names or dates are kept.
 */
export interface ProjectTemplate {
  id: number;
  name: string;
  description: string;
  statuses: TaskStatus[];
  phases: string[];
  uses_sprints: boolean;
  tasks: TemplateTask[];
  /** The project it was saved from (its name then). */
  from_project?: string;
  created_by: number;
  created_at: string;
}

/** Changes to a project. `note` says why (kept in the project's history, for example why the plan changed). */
export type ProjectPatch = Partial<ProjectInput & { state: ProjectState }> & { note?: string };

/** A status in the statuses editor. A new one has no `key` yet: the server makes it. */
export interface StatusInput {
  key?: string;
  name: string;
  name_en: string;
  tone: StatusTone;
}

/** A phase in the phases editor. A new one has no `id` yet. */
export interface PhaseInput {
  id?: number;
  name: string;
}

export interface SprintInput {
  name: string;
  start: string;
  end: string;
}

/** One line of a project's history. Nobody can edit or hide it (the brief). */
export type ProjectEventKind =
  | "created"
  | "details"
  | "dates"
  | "state"
  | "pm"
  | "member_added"
  | "member_removed"
  | "statuses"
  | "phases"
  | "sprint_added"
  | "sprint_changed"
  | "sprint_removed"
  | "sprint_closed"
  | "attachment_added"
  | "attachment_removed";

export interface ProjectEvent {
  id: number;
  project_id: number;
  actor_id: number;
  kind: ProjectEventKind;
  /** Old and new values as text: days, states, user ids, names. */
  from?: string;
  to?: string;
  /** The reason given for the change, if any. */
  note?: string;
  at: string;
}

/**
 * A note on a completed project (the client, 30 November 2026: "for every project that is done, the monitor can add PDFs
 * and notes"): the monitoring officer's (or the CEO's) closing remarks, kept with the project. The PDFs are the project's
 * files (section 8); the notes are these.
 */
export interface ProjectNote {
  id: number;
  project_id: number;
  author_id: number;
  /** 1–2000 letters, trimmed. */
  body: string;
  created_at: string;
}

/** Where a pressed card was on the screen (CSS px): what opens grows out of it. */
export interface PressSpot {
  x: number;
  y: number;
}
