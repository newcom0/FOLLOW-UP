import type { ProjectState, ProjectSummary } from "./types";

/**
 * Which projects a list shows (?show=): the ones still running, active or paused ones, the ones with late or blocked
 * tasks, or the completed ones. Planned projects have no button of their own (Yasser, 8 December 2026); they show
 * under "All". Completed projects are never in the main list (the client, 30 November 2026: "any completed project,
 * we don't want it to show anywhere, but make a place for them"): they have their own place, ?show=done. One rule for
 * the three designs, so a shared link opens the same projects in each.
 */
export type ProjectShow = "" | ProjectState | "attention";
export const PROJECT_SHOWS: ProjectShow[] = ["", "active", "paused", "done", "attention"];
export const fits = (p: Pick<ProjectSummary, "state" | "tasks_late" | "tasks_blocked">, show: ProjectShow) =>
  show === "done" ? p.state === "done" : p.state !== "done" && (!show || (show === "attention" ? p.tasks_late + p.tasks_blocked > 0 : p.state === show));
