// Teams, performance and ratings on the Nodes map: who is a node, in what order, what is red, and the chosen period.
import { describe, expect, it } from "vitest";
import { byTeam, groupNode, inPeriod, lastRated, leaderFirst, longestFirst, memberNode, NO_TEAM, openTaskNodes, periodKeyOf, periodOf, periodQuery, rateNode, stars, teamKeyOf, teamNode, troubledFirst, waits, workerNode } from "@/features/nodes-map/people";
import { hereOf } from "@/features/nodes-map/place";
import type { PersonPerf, TeamPerf } from "@/features/performance";
import type { Project } from "@/features/projects";
import type { RatingSummary, TeamListRow } from "@/features/ratings";
import type { Task } from "@/features/tasks";
import type { Team, User } from "@/shared/api/types";
import { makeFmt } from "@/shared/lib/format";

const en = makeFmt("en");
const ar = makeFmt("ar");
const TODAY = "2026-07-20";
const NOW = new Date("2026-07-20T09:00:00");
const daysAgo = (n: number) => new Date(NOW.getTime() - n * 86_400_000).toISOString();

const user = (id: number, more: Partial<User> = {}): User => ({ id, name: `شخص ${id}`, name_en: `Person ${id}`, email: "", role: "employee", title: "", active: true, team_id: 1, ...more }) as User;
const team = { id: 1, name: "فريق", name_en: "Team", lead_id: 2 } as Team;
const perf = (id: number, more: Partial<PersonPerf> = {}) => ({ user_id: id, assigned: 0, done: 0, completion: 0, on_time: null, late: 0, blocked: 0, ...more }) as PersonPerf;
const teamPerf = (more: Partial<TeamPerf> = {}) => ({ team_id: 1, assigned: 10, done: 5, left: 5, completion: 0.5, planned: 0.6, late: 0, blocked: 0, ...more }) as TeamPerf;
const rated = (average: number | null, last?: string) => ({ average, count: average === null ? 0 : 1, last: last ? { created_at: last } : null }) as unknown as RatingSummary;

describe("teams", () => {
  const row = (more: Partial<TeamListRow> = {}) => ({ team, member_count: 4, ratings: rated(4.25), can_rate: true, ...more }) as TeamListRow;

  it("shows its people and its average, and goes to the team", () => {
    const n = teamNode(row(), teamPerf(), en);
    expect(n).toMatchObject({ key: "t1", label: "Team", href: "/teams/1", note: "4 people", face: "★4.3", alert: false });
  });
  it("is red only for work that is late or stopped now", () => {
    expect(teamNode(row(), teamPerf({ late: 1 }), en).alert).toBe(true);
    expect(teamNode(row(), teamPerf({ blocked: 1 }), en).alert).toBe(true);
    expect(teamNode(row(), undefined, en).alert).toBe(false);
  });
  it("says in words the average in the circle, and what the red point means", () => {
    expect(teamNode(row(), teamPerf({ late: 1 }), en).hint).toMatch(/4\.3.*late/);
    expect(teamNode(row(), teamPerf(), en).hint).not.toMatch(/late|blocked/);
  });
  it("has no average before the first rating", () => {
    expect(stars(rated(null))).toBeUndefined();
    expect(typeof teamNode(row({ ratings: null }), undefined, en).face).toBe("object");
  });
  it("puts the leader first and biggest", () => {
    const list = leaderFirst([user(1), user(3), user(2)], 2);
    expect(list.map((u) => u.id)).toEqual([2, 1, 3]);
    const [lead, other] = list.map((u) => memberNode(u, team, undefined, undefined, "", en));
    expect(lead.note).toBe("Team leader");
    expect(lead.weight).toBeGreaterThan(other.weight!);
  });
});

describe("performance", () => {
  it("draws the finished work of the period as the ring, and red for what is late now", () => {
    const period = perf(1, { assigned: 12, done: 8, completion: 0.67, late: 3 });
    const calm = workerNode(user(1), period, perf(1), undefined, "/performance/1", en);
    expect(calm).toMatchObject({ key: "u1", href: "/performance/1", ring: 0.67, note: "8 of 12 done", alert: false });
    const late = workerNode(user(1), period, perf(1, { late: 1 }), undefined, "", ar);
    expect(late).toMatchObject({ alert: true, note: "مهمة متأخرة", hint: "الإنجاز 67%" });
    expect(calm.hint).toBeUndefined(); // its line says what is done already
  });
  it("has no ring for who had no tasks", () => {
    expect(workerNode(user(1), perf(1), undefined, undefined, "", en)).toMatchObject({ ring: undefined, note: "No tasks", alert: false });
  });
  it("puts late work first, then whoever carries the most", () => {
    const people = [perf(1, { assigned: 2 }), perf(2, { assigned: 9 }), perf(3, { assigned: 1 })];
    expect(troubledFirst(people, new Map([[3, perf(3, { late: 1 })]])).map((p) => p.user_id)).toEqual([3, 2, 1]);
  });
  it("groups people by team: the biggest first, no team last", () => {
    const people = [user(1, { team_id: undefined }), user(2, { team_id: undefined }), user(3, { team_id: undefined }), user(4, { team_id: 5 }), user(5, { team_id: 6 }), user(6, { team_id: 6 })];
    expect(byTeam(people, teamKeyOf).map((g) => [g.key, g.rows.length])).toEqual([["6", 2], ["5", 1], [NO_TEAM, 3]]);
    expect(groupNode(null, 3, undefined, undefined, "", en)).toMatchObject({ key: "gnone", label: "No team", note: "3 people", ring: undefined });
    expect(groupNode(team, 4, teamPerf(), teamPerf({ late: 2 }), "", ar)).toMatchObject({ key: "g1", ring: 0.5, alert: true, note: "مهمتان متأخرتان" });
  });
  it("lists someone's open tasks, the late one first, with no picture of them again", () => {
    const project = { id: 1, phases: [], statuses: [{ key: "new", name: "جديدة", name_en: "New", tone: "todo" }] } as unknown as Project;
    const task = (id: number, due: string) => ({ id, project_id: 1, title: `T${id}`, status: "new", code: `T-${id}`, priority: "medium", due, assignee_ids: [1], subtasks_total: id === 1 ? 4 : 0, subtasks_done: id === 1 ? 1 : 0 }) as unknown as Task;
    const nodes = openTaskNodes([{ project, task: task(1, "2026-08-20") }, { project, task: task(2, "2026-07-01") }], user(1), en, TODAY);
    expect(nodes.map((n) => n.label)).toEqual(["T2", "T1"]);
    expect(nodes[0].alert).toBe(true);
    expect(nodes[1]).toMatchObject({ face: "1/4", photo: false });
  });
});

describe("ratings", () => {
  it("knows who waits: nobody rated them, or a month ago", () => {
    expect(waits(undefined, NOW)).toBe(true);
    expect(waits(daysAgo(31), NOW)).toBe(true);
    expect(waits(daysAgo(29), NOW)).toBe(false);
    expect(longestFirst([{ last: daysAgo(2) }, { last: daysAgo(40) }, {}]).map((r) => r.last)).toEqual([undefined, daysAgo(40), daysAgo(2)]);
  });
  it("says when in words", () => {
    expect([undefined, daysAgo(0), daysAgo(1), daysAgo(2), daysAgo(40)].map((d) => lastRated(d, NOW, ar))).toEqual(["لم يُقيَّم بعد", "قُيِّم اليوم", "قُيِّم أمس", "قُيِّم قبل يومين", "قُيِّم قبل 40 يوماً"]);
  });
  it("makes the one who waits bigger, and a press rates them", () => {
    let pressed = 0;
    const waiting = rateNode({ user: user(1) }, null, NOW, () => pressed++, en);
    const done = rateNode({ team }, rated(4, daysAgo(3)), NOW, () => {}, en);
    expect(waiting.weight).toBeGreaterThan(done.weight!);
    expect([waiting.key, done.key]).toEqual(["u1", "t1"]);
    expect(waiting.href).toBeUndefined();
    waiting.press?.();
    expect(pressed).toBe(1);
  });
});

describe("the period in the address", () => {
  const read = (address: string) => periodOf(hereOf(address), TODAY);

  it("is 90 days until another is chosen", () => {
    expect(periodKeyOf(read("/performance"), TODAY)).toBe("d90");
    expect(periodKeyOf(read("/performance?period=d30"), TODAY)).toBe("d30");
    expect(periodKeyOf(read("/performance?period=nonsense"), TODAY)).toBe("d90");
    expect(read("/performance?from=2026-02-01&to=2026-02-28")).toEqual({ from: "2026-02-01", to: "2026-02-28" });
    // Two days the wrong way round are not a period.
    expect(periodKeyOf(read("/performance?from=2026-03-01&to=2026-02-01"), TODAY)).toBe("d90");
  });
  it("is written the way it is read", () => {
    for (const address of ["/performance", "/performance?period=year", "/performance?from=2026-02-01&to=2026-02-28"]) {
      const p = read(address);
      const q = new URLSearchParams(Object.entries(periodQuery(p, TODAY)).flatMap(([k, v]) => (v ? [[k, v]] : [])));
      expect(read(`/performance?${q}`)).toEqual(p);
    }
  });
  it("goes along to another address of the performance", () => {
    expect(inPeriod(hereOf("/performance?period=d30&sky=teams"), "/performance/5")).toBe("/performance/5?period=d30");
    expect(inPeriod(hereOf("/performance"), "/performance", { team: "none" })).toBe("/performance?team=none");
  });
});
