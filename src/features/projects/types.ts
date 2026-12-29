// The data shapes of projects, shared by the real API, the fake one and the pages.
import type { Priority, StatusTone, TaskStatus } from "@/shared/api/types";

/** There is no "planned" (Yasser, 29 December 2026): a project is active from the day it is made (./from-server.ts). */
export type ProjectState = "active" | "paused" | "done";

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
  /** The server still keeps it as "planned", so it may refuse it where only active projects are taken (./from-server.ts). */
  still_planned?: boolean;
  priority: Priority;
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
  /** The project's one short video (up to a minute), opened from the project's page; null or missing: none yet. */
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
  /** A trial project: only the monitor and the CEO may send it (403 for anyone else). Absent from a change: it stays. */
  trial?: boolean;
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
