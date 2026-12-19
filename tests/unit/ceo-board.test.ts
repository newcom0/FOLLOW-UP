// The CEO's dashboard counting (features/reports/ceo-board.ts).
import { describe, expect, it } from "vitest";
import { lastSprints, planHealth, podium, rankTeams, workFlow } from "@/features/reports/ceo-board";
import type { Overview, ProjectRow, SprintRow, TeamRow } from "@/features/reports/types";

const project = (id: number, x: Partial<ProjectRow> = {}): ProjectRow => ({
  id, code: `PRJ-${id}`, name: `P${id}`, state: "active", pm_id: 1, start: "2026-12-01", total: 10, done: 5, late: 0, blocked: 0,
  ratio: 0.5, planned_ratio: 0.5, overdue: false, behind: false, ...x,
});
const team = (id: number, ratio: number, late: number): TeamRow => ({ team_id: id, name: `T${id}`, members: 3, open: 4, done: 2, late, ratio });
const sprint = (id: number, start: string, done: number, left: number): SprintRow => ({
  project_id: 1, sprint_id: id, name: `S${id}`, start, end: start, closed: left === 0, planned: done + left, done, left,
});

describe("the CEO's dashboard counts", () => {
  it("adds up where everyone's work is", () => {
    const o = {
      people: [
        { user_id: 1, open: 3, done: 2, late: 1, blocked: 1, in_review: 1 },
        { user_id: 2, open: 2, done: 4, late: 0, blocked: 0, in_review: 1 },
      ],
    } as unknown as Overview;
    expect(workFlow(o)).toEqual({ open: 5, review: 2, blocked: 1, done: 6, late: 1 });
  });

  it("splits the running projects into on plan, behind and past their end (a late one counts once)", () => {
    const h = planHealth([
      project(1),
      project(2, { behind: true }),
      project(3, { behind: true, overdue: true }),
      project(4, { state: "done", overdue: true }),
    ]);
    expect(h).toEqual({ running: 3, onPlan: 1, behind: 1, overdue: 1 });
  });

  it("ranks the teams by work done or by late tasks", () => {
    const teams = [team(1, 0.2, 5), team(2, 0.8, 0), team(3, 0.5, 2)];
    expect(rankTeams(teams, "done").map((t) => t.team_id)).toEqual([2, 3, 1]);
    expect(rankTeams(teams, "late").map((t) => t.team_id)).toEqual([1, 3, 2]);
    expect(teams.map((t) => t.team_id)).toEqual([1, 2, 3]);
  });

  it("puts the first of three in the middle", () => {
    expect(podium(["a", "b", "c"])).toEqual(["b", "a", "c"]);
    expect(podium(["a", "b"])).toEqual(["a", "b"]);
  });

  it("keeps the last sprints by start day, and the tallest's size", () => {
    const { list, tallest } = lastSprints([sprint(3, "2026-12-15", 2, 6), sprint(1, "2026-11-01", 5, 0), sprint(2, "2026-11-15", 4, 1)], 2);
    expect(list.map((s) => s.sprint_id)).toEqual([2, 3]);
    expect(tallest).toBe(8);
    expect(lastSprints([]).tallest).toBe(1);
  });
});
