// A link to a project's page already showing what was pressed (the client, 29 November 2026: "press anything and it
// takes me where it needs"): "2 late" on a project card opens that project's late tasks, a phase opens the board on
// that phase, a sprint opens that sprint. Here (not in the tasks feature) because projects, reports, bugs and others
// build these links too, and features may not import each other in a loop. The board reads the same names
// (tasks/pages/board-page.tsx). Tested in tests/unit/board-filter.test.ts.

/** Which tasks the board shows: every task, the open ones, or one kind that needs attention. */
export type BoardShow = "" | "open" | "late" | "blocked" | "review";
export const BOARD_SHOWS: BoardShow[] = ["", "open", "late", "blocked", "review"];

export type BoardView = "sprint" | "backlog" | "all" | "timeline";

export interface BoardLink {
  view?: BoardView;
  show?: BoardShow;
  /** A person's id: only their tasks. */
  assignee?: number;
  /** A phase id, or "none" for the tasks with no phase. */
  phase?: number | "none";
  /** A sprint id (the Sprint board opens on it). */
  sprint?: number;
}

export function boardHref(projectId: number, link: BoardLink = {}) {
  const q = new URLSearchParams();
  // A filter by phase lives on the "all tasks" board; a sprint on the sprint board.
  const view = link.view ?? (link.sprint ? "sprint" : link.phase !== undefined ? "all" : undefined);
  if (view) q.set("view", view);
  if (link.show) q.set("show", link.show);
  if (link.assignee) q.set("assignee", String(link.assignee));
  if (link.phase !== undefined) q.set("phase", String(link.phase));
  if (link.sprint) q.set("sprint", String(link.sprint));
  const s = q.toString();
  return `/projects/${projectId}${s ? `?${s}` : ""}`;
}
