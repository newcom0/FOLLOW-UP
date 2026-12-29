// A link to a project's page already showing what was pressed (the client, 29 November 2026: "press anything and it
// takes me where it needs"): "2 late" on a project card opens that project's late tasks, a phase opens the board on
// that phase. Here (not in the tasks feature) because projects, reports, bugs and others build these links too, and
// features may not import each other in a loop. The board reads the same names (tasks/pages/board-page.tsx). Tested in tests/unit/board-filter.test.ts.
import type { StatusTone } from "../api/types";

/**
 * Which tasks are shown: every task (""), the open ones, the late ones, or one family of statuses (Ali, 29 December
 * 2026: "filter them: open, new, late, in progress…"). In the order the choices are listed.
 */
export type BoardShow = "" | "open" | "late" | StatusTone;
export const BOARD_SHOWS: BoardShow[] = ["", "open", "late", "new", "todo", "progress", "review", "testing", "blocked", "done", "cancelled"];

export type BoardView = "all" | "timeline";

export interface BoardLink {
  view?: BoardView;
  show?: BoardShow;
  /** A person's id: only their tasks. */
  assignee?: number;
  /** A phase id, or "none" for the tasks with no phase. */
  phase?: number | "none";
}

export function boardHref(projectId: number, link: BoardLink = {}) {
  const q = new URLSearchParams();
  // A filter by phase lives on the task board.
  const view = link.view ?? (link.phase !== undefined ? "all" : undefined);
  if (view) q.set("view", view);
  if (link.show) q.set("show", link.show);
  if (link.assignee) q.set("assignee", String(link.assignee));
  if (link.phase !== undefined) q.set("phase", String(link.phase));
  const s = q.toString();
  return `/projects/${projectId}${s ? `?${s}` : ""}`;
}
