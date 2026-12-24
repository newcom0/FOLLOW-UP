// The Nodes design's reports: the teams, the projects with sprints and the archive as nodes.
import { describe, expect, it } from "vitest";
import { archivedNode, deletedNode, newestFirst, reportTab, sprintProjectNode, sprintProjects, teamNodes, years } from "@/features/nodes-map/reports";
import type { ArchivedReport, Overview } from "@/features/reports";
import { makeFmt } from "@/shared/lib/format";

const en = makeFmt("en");
const person = (user_id: number, team_id: number | undefined, open: number, done: number, late = 0) => ({ user_id, team_id, open, done, late, blocked: 0, in_review: 0 });
const overview = {
  today: "2026-12-23",
  teams: [
    { team_id: 1, name: "One", members: 2 },
    { team_id: 2, name: "Two", members: 1 },
    { team_id: 3, name: "Empty", members: 0 },
  ],
  people: [person(1, 1, 2, 2), person(2, 2, 3, 1, 1), person(3, undefined, 1, 0)],
  projects: [{ id: 7, name: "Seven" }, { id: 8, name: "Eight" }],
  sprints: [{ project_id: 7, sprint_id: 1 }, { project_id: 7, sprint_id: 2 }],
} as unknown as Overview;

describe("the people report", () => {
  it("a team with late tasks first, no team last, and a team with nobody in it not at all", () => {
    expect(teamNodes(overview, en).map((n) => [n.label, n.note, n.href])).toEqual([
      ["Two", "1 late", "/reports?tab=people&team=2"],
      ["One", "2 open", "/reports?tab=people&team=1"],
      ["No team", "1 open", "/reports?tab=people&team=none"],
    ]);
    expect(teamNodes(overview, en)[1]).toMatchObject({ ring: 0.5, hint: "50% done" });
  });
});

it("only the projects that work in sprints", () => {
  expect(sprintProjects(overview).map((p) => p.id)).toEqual([7]);
  expect(sprintProjectNode(overview.projects[0], overview, en)).toMatchObject({ href: reportTab("sprints", "&project=7"), note: "Sprints: 2" });
});

describe("the archive", () => {
  const report = (id: number, report_date: string, deleted_at?: string) => ({ id, title: `R${id}`, report_date, deleted_at, uploaded_by: 1, created_at: "", file: { name: "r.pdf", size: 1, url: "" } }) as ArchivedReport;
  const now = new Date("2026-12-23T09:00:00Z");

  it("the newest report first, and its years from the last", () => {
    const list = [report(1, "2025-03-01"), report(2, "2026-12-01"), report(3, "2026-12-01")];
    expect(newestFirst(list).map((r) => r.id)).toEqual([3, 2, 1]);
    expect(years(list)).toEqual(["2026", "2025"]);
    expect(archivedNode(list[1], "/x", en)).toMatchObject({ key: "r2", label: "R2", href: "/x", note: en.day("2026-12-01"), hint: "PDF" });
    expect(archivedNode({ ...list[1], file: { ...list[1].file, name: "budget.xlsx" } }, "/x", en).hint).toBe("Excel");
  });

  it("a deleted one says how long it can come back, red in its last week", () => {
    expect(deletedNode(report(1, "2026-11-01", "2026-12-20T09:00:00Z"), "/x", en, now)).toMatchObject({ note: "27 days left", alert: false });
    expect(deletedNode(report(1, "2026-11-01", "2026-11-26T09:00:00Z"), "/x", en, now)).toMatchObject({ note: "3 days left", alert: true });
  });
});
