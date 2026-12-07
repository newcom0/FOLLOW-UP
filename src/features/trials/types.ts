// The data shapes of trial teams: new teams the monitoring officer is trying out, their new members (people on trial,
// not accounts of the platform), and her ratings and notes about each one. Shared by the real API, the demo backend and
// the screens (docs/backend.md section 24).

export type TrialStatus = "running" | "ended";

/** Where a person on trial stands: still being judged, kept, or not kept. */
export type TrialDecision = "pending" | "accepted" | "rejected";

export interface TrialTeam {
  id: number;
  name: string;
  /** What the trial is for (optional). */
  goal?: string;
  /** The first day of the trial ("YYYY-MM-DD"). */
  started_on: string;
  status: TrialStatus;
  /** The day it was ended. */
  ended_on?: string;
  created_by: number;
  created_at: string;
}

export interface TrialMember {
  id: number;
  team_id: number;
  /**
   * An employee already on the platform, put on the trial team (the client, 3 December 2026: "she can choose from the
   * employees we have, or make a new one"). Their name, job and email are copied from the account when added. Absent:
   * a new person, not an account.
   */
  user_id?: number;
  name: string;
  /** What they do: "Front-end developer", "Designer"… */
  specialty: string;
  phone?: string;
  email?: string;
  joined_on: string;
  decision: TrialDecision;
  created_at: string;
}

/** One rating, one note, or both: a score from 1 to 5 and/or a few words, about one member. */
export interface TrialEntry {
  id: number;
  member_id: number;
  score?: number;
  text?: string;
  by_id: number;
  at: string;
}

/** Where a trial task stands. */
export type TrialTaskStatus = "todo" | "doing" | "done";

/**
 * A task the monitoring officer gives on a trial team (the client, 7 December 2026: "a simple task manager in the trial
 * teams; the monitor can assign tasks for them"): to one person on the team, or to the whole team. Hers only, like the
 * rest of the trial team; the people on trial are not told (most have no account).
 */
export interface TrialTask {
  id: number;
  team_id: number;
  title: string;
  /** A few more words (optional). */
  note?: string;
  /** The person on the team it is for; absent: the whole team. */
  member_id?: number;
  /** The day it is due ("YYYY-MM-DD", optional). */
  due?: string;
  status: TrialTaskStatus;
  /** When it was marked done. */
  done_at?: string;
  created_by: number;
  created_at: string;
}

export interface TrialTaskInput {
  title: string;
  note?: string;
  /** null or absent: the whole team. */
  member_id?: number | null;
  /** null clears it. */
  due?: string | null;
}

export interface TrialTaskPatch extends Partial<TrialTaskInput> {
  status?: TrialTaskStatus;
}

/** A member with their numbers. */
export interface TrialMemberRow extends TrialMember {
  /** The average score (1–5), when there is at least one. */
  average?: number;
  scores: number;
  notes: number;
  last_at?: string;
}

/** A trial team in the list, with its numbers. */
export interface TrialTeamRow extends TrialTeam {
  members: number;
  /** The average of every score in the team. */
  average?: number;
  entries: number;
  accepted: number;
  /** Tasks not done yet (absent from a server that has no trial tasks yet). */
  open_tasks?: number;
}

/** One trial team with its members and every entry, newest first. */
export interface TrialTeamDetail {
  team: TrialTeam;
  members: TrialMemberRow[];
  entries: TrialEntry[];
  /** The team's tasks: not done first, then by due day (absent from a server that has no trial tasks yet: none). */
  tasks?: TrialTask[];
}

export interface TrialTeamInput {
  name: string;
  goal?: string;
  started_on: string;
}

export interface TrialTeamPatch extends Partial<TrialTeamInput> {
  status?: TrialStatus;
}

export interface TrialMemberInput {
  /** An existing employee: the server fills name, specialty, phone and email from the account (the rest is ignored). */
  user_id?: number;
  name: string;
  specialty: string;
  phone?: string;
  email?: string;
  joined_on?: string;
}

export interface TrialMemberPatch extends Partial<TrialMemberInput> {
  decision?: TrialDecision;
}

export interface TrialEntryInput {
  score?: number;
  text?: string;
}

/** The demo backend's store (a real server keeps three tables the same way). */
export interface TrialStore {
  teams: TrialTeam[];
  members: TrialMember[];
  entries: TrialEntry[];
  /** Absent in a demo saved before trial tasks. */
  tasks?: TrialTask[];
}
