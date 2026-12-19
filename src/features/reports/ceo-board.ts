// The counting behind the CEO's dashboard (Yasser, 19 December 2026: a fintech landing page "as the CEO's new
// dashboard, made to suit our site"). Pure functions over the overview, so the page only draws.
import type { Overview, ProjectRow, SprintRow, TeamRow } from "./types";

/** Where the work is now, over everyone's tasks: open (not done), in review, blocked, done, and late among the open. */
export function workFlow(o: Overview) {
  const sum = (k: "open" | "in_review" | "blocked" | "done" | "late") => o.people.reduce((n, p) => n + p[k], 0);
  return { open: sum("open"), review: sum("in_review"), blocked: sum("blocked"), done: sum("done"), late: sum("late") };
}

/** The running projects against their plan: on plan, behind the plan, past their end day. */
export function planHealth(projects: readonly ProjectRow[]) {
  const running = projects.filter((p) => p.state === "active");
  const overdue = running.filter((p) => p.overdue).length;
  const behind = running.filter((p) => p.behind && !p.overdue).length;
  return { running: running.length, onPlan: running.length - overdue - behind, behind, overdue };
}

/** The teams, best first: by work done (share of their tasks), or by late tasks (most first). Ties keep their order. */
export function rankTeams(teams: readonly TeamRow[], by: "done" | "late"): TeamRow[] {
  return [...teams].sort((a, b) => (by === "done" ? b.ratio - a.ratio : b.late - a.late));
}

/** Three cards with the first in the middle, like a podium (on a wide screen): [2nd, 1st, 3rd]. */
export function podium<T>(top: readonly T[]): T[] {
  if (top.length < 3) return [...top];
  return [top[1], top[0], top[2]];
}

/** The last sprints by start day (oldest first, for a chart read from the start), and the tallest one's size. */
export function lastSprints(sprints: readonly SprintRow[], n = 8) {
  const list = [...sprints].sort((a, b) => a.start.localeCompare(b.start)).slice(-n);
  const tallest = Math.max(1, ...list.map((s) => s.done + s.left));
  return { list, tallest };
}
