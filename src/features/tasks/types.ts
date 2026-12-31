// The data shapes of tasks: comments, history, approvals and changes. Shared by the real API, the fake one and the pages.
// Dates are ISO 8601; days are "YYYY-MM-DD".
import type { Priority } from "@/shared/api/types";
import type { Attachment } from "@/features/attachments";

export interface Task {
  id: number;
  /** A short code people can say and search: "TSK-104". */
  code: string;
  project_id: number;
  phase_id?: number;
  /** The track (محور, an epic) the task belongs to: one of its project's tracks, or none. */
  epic_id?: number;
  title: string;
  description: string;
  /** The tasks (same project) this one waits for (the brief: task dependencies). It can't be done before them. */
  depends_on?: number[];
  /** The main person: the task is theirs. */
  assignee_id?: number;
  /**
   * The participants (the client, 7 December 2026: "choose more than one person in a task"): they work on it with the
   * main person, see it in their tasks, can move it and hear about it. Never the main person; at most LIMITS.helpers.
   */
  helper_ids?: number[];
  /**
   * The day the task starts (the client, 14 December 2026: "every task has a start date, the day I made it"). A new
   * task gets the day it was made, in the maker's time zone, unless they choose another day. It can be changed later.
   */
  start?: string;
  due?: string;
  priority: Priority;
  /** One of the project's status keys. */
  status: string;
  /** Required when the status is in the "blocked" family (the brief). */
  blocked_reason?: string;
  /**
   * Why it was cancelled: required when it moves to a "cancelled" status (Yasser, 16 December 2026: "when a card moves
   * to cancelled it needs a reason, just like stopped"). Cleared when it is brought back.
   */
  cancel_reason?: string;
  /** The completion approval (the brief: "Completed" needs a way to approve it). */
  approval?: TaskApproval;
  subtasks_done: number;
  subtasks_total: number;
  created_by?: number;
  created_at?: string;
  /**
   * When the task last changed status (moved to another column), approval and sending back included. The same as
   * `created_at` until it first moves. An older server may leave it out: then `movedAt()` uses `created_at`.
   */
  moved_at?: string;
  /**
   * Who made the move `moved_at` records (whoever moved it, approved it or sent it back); on a new task, who made it.
   * An older server may leave it out: the card then shows how long it has been in the column, without the name.
   */
  moved_by?: number;
  updated_at: string;
}

/**
 * Someone who may not approve asked to mark the task done. The task stays where it was (`from`) until the
 * PM, the team leader or the CEO approves (→ the done status) or sends it back with a note.
 */
export interface TaskApproval {
  state: "pending" | "approved" | "rejected";
  /** The status the task was in when it was asked. */
  from: string;
  /** The done status that was asked for. */
  to: string;
  requested_by: number;
  requested_at: string;
  decided_by?: number;
  decided_at?: string;
  note?: string;
}

export interface TaskComment {
  id: number;
  task_id: number;
  author_id: number;
  body: string;
  /** The people called by name with @ in it (they get "task_mention"). */
  mentions?: number[];
  created_at: string;
  /** A reply: the comment it answers (always a comment that is not itself a reply: one level, 14 December 2026). */
  parent_id?: number;
  /** When its writer last changed it (within the hour after writing it). */
  edited_at?: string;
  /** Deleted by its writer while it had replies: it stays as "deleted" (no text) so the replies keep their place. */
  deleted?: boolean;
  /** Its pictures and files, when the server sends them with it (else the site asks `GET /comments/:id/attachments`). */
  attachments?: Attachment[];
}

/** One line of a task's history. Nobody can edit or hide it (the brief). */
export type TaskEventKind =
  | "created"
  | "status"
  | "blocked"
  | "unblocked"
  | "approval_requested"
  | "approved"
  | "rejected"
  | "assignee"
  | "helpers"
  | "due"
  | "start"
  | "priority"
  | "title"
  | "description"
  | "phase"
  | "dependency_added"
  | "dependency_removed"
  | "comment"
  | "attachment_added"
  | "attachment_removed";

export interface TaskEvent {
  id: number;
  task_id: number;
  actor_id: number;
  kind: TaskEventKind;
  /** Old and new values: status keys, user ids, days or priorities, as text. For "created", `to` is the start day. */
  from?: string;
  to?: string;
  /** A blocked reason, an approval note, or a due-date change reason. */
  note?: string;
  at: string;
  /** Done by the person's AI assistant ("mcp"), and the name of the key it used. */
  via?: string;
  token_name?: string;
}

/** A new task. */
export interface TaskInput {
  title: string;
  description?: string;
  assignee_id?: number;
  /** The participants, besides the main person. */
  helper_ids?: number[];
  priority: Priority;
  due?: string;
  start?: string;
  /** One of the project's phases, when the project uses phases. */
  phase_id?: number;
  /** One of the project's tracks. */
  epic_id?: number;
  /** The first status of the project when left out. */
  status?: string;
}

/** Fields that can be changed on a task. `due_note` explains a changed due day (it goes into the history). */
export type TaskPatch = Partial<Pick<Task, "title" | "description" | "priority" | "due" | "start">> & {
  /** `null` takes the task off the person (unassigned). */
  assignee_id?: number | null;
  /** The whole new list of participants (`[]` = none). */
  helper_ids?: number[];
  /** `null` takes the task out of its phase. */
  phase_id?: number | null;
  /** `null` takes the task out of its track. */
  epic_id?: number | null;
  due_note?: string;
};

/** Changing a task's status. `blocked_reason` is required for a blocked-family status, `cancel_reason` for a cancelled one. */
export interface TaskMove {
  status: string;
  blocked_reason?: string;
  cancel_reason?: string;
}

/** What moving a task did: moved, or (for someone who may not approve) asked for approval. */
export interface MoveResult {
  task: Task;
  outcome: "moved" | "approval_requested";
}

/**
 * A track (محور; Yasser, 19 December 2026: "when I press a project I see the epics… information on hover… enter the
 * epic and you see its tasks and sub-tasks"): one big area of a project's work, like a Jira epic. A project has any
 * number of tracks; a task belongs to one or none. The track's progress is counted from its tasks.
 */
export interface Epic {
  id: number;
  project_id: number;
  /** A short code people can say and search: "TRK-3". */
  code: string;
  title: string;
  description: string;
  /** Its circle's colour: 0–5, one of the six. */
  tone: number;
  /** The person who answers for it, and a second one beside them (Yasser, 31 December 2026: "choose two"). */
  owner_id?: number;
  co_owner_id?: number;
  start?: string;
  due?: string;
  created_by: number;
  created_at: string;
  updated_at: string;
}

/** A new track. */
export interface EpicInput {
  title: string;
  description?: string;
  tone?: number;
  owner_id?: number;
  co_owner_id?: number;
  start?: string;
  due?: string;
}

/** Fields that can be changed on a track. `null` clears an owner or a day. */
export type EpicPatch = Partial<Pick<Epic, "title" | "description" | "tone">> & {
  owner_id?: number | null;
  co_owner_id?: number | null;
  start?: string | null;
  due?: string | null;
};

/**
 * A sub-task: one small step of a task, ticked when done. The task's `subtasks_done` / `subtasks_total` are counted
 * from them by the server.
 */
export interface Subtask {
  id: number;
  task_id: number;
  title: string;
  done: boolean;
  /** Who does this step, when it is not the task's own person. */
  assignee_id?: number;
  /** Its place in the task's list (smaller first). */
  position: number;
  created_by: number;
  created_at: string;
  done_by?: number;
  done_at?: string;
}

/** A new sub-task. */
export interface SubtaskInput {
  title: string;
  assignee_id?: number;
}

/** Fields that can be changed on a sub-task. `null` takes it off its person. */
export interface SubtaskPatch {
  title?: string;
  done?: boolean;
  assignee_id?: number | null;
}
