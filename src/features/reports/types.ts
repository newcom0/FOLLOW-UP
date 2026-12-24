// The data shapes of the dashboard and the reports. The server counts them over the projects the person may see.
import type { ProjectState } from "@/features/projects";

/** One project's numbers: tasks, and progress against the plan (time gone). */
export interface ProjectRow {
  id: number;
  code: string;
  name: string;
  name_en?: string;
  state: ProjectState;
  pm_id: number;
  start: string;
  /** None: the project has no deadline. */
  end?: string;
  total: number;
  done: number;
  late: number;
  blocked: number;
  /** Done / total, 0–1. */
  ratio: number;
  /** Where the plan says it should be today (days gone / project length), 0–1. */
  planned_ratio: number;
  /** Past its expected end day and not done. */
  overdue: boolean;
  /** Active, and its progress is more than 15 points behind the plan. */
  behind: boolean;
}

/** One person's tasks in the projects shown. */
export interface PersonRow {
  user_id: number;
  team_id?: number;
  open: number;
  done: number;
  late: number;
  blocked: number;
  in_review: number;
}

/** One team: its people's tasks added up (the brief: "team levels"). */
export interface TeamRow {
  team_id: number;
  name: string;
  name_en?: string;
  members: number;
  open: number;
  done: number;
  late: number;
  /** Done / all its tasks, 0–1. */
  ratio: number;
}

/** One sprint (the brief: planned, done, left, velocity). */
export interface SprintRow {
  project_id: number;
  sprint_id: number;
  name: string;
  start: string;
  end: string;
  closed: boolean;
  planned: number;
  done: number;
  left: number;
}

export interface BugCounts {
  open: number;
  late: number;
  closed: number;
  critical_open: number;
}

export interface Overview {
  /** The day the numbers are for. */
  today: string;
  projects: ProjectRow[];
  people: PersonRow[];
  teams: TeamRow[];
  sprints: SprintRow[];
  bugs: BugCounts;
}

/**
 * A report kept in the reports archive (TSK-1178, 21 December 2026: "a place for the reports: I upload reports as PDF,
 * each with the report's date; a short archive of the reports"). One file (PDF, and since 23 December 2026 Excel or
 * Word: REPORT_FORMATS), its title and the day it is about.
 */
export interface ArchivedReport {
  id: number;
  title: string;
  /** The day the report is about ("YYYY-MM-DD"), chosen by whoever uploads it; not the upload day. */
  report_date: string;
  /** The file. `url` opens or downloads it. */
  file: { name: string; size: number; url: string };
  uploaded_by: number;
  created_at: string;
  /**
   * Set when it was deleted (21 December 2026: "a place for deleted reports, for 30 days"): it then sits in the
   * deleted reports, where it can be restored, until the server deletes it for good 30 days later.
   */
  deleted_at?: string | null;
  deleted_by?: number | null;
}

/** What is sent to add a report to the archive. */
export interface ArchiveInput {
  title: string;
  report_date: string;
  file: File;
}
