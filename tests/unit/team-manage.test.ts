// The monitor and the CEO make teams and change them: the name, the leader and the people (Yasser for the client,
// 14 December 2026). The admin keeps the same right. Everyone else gets 403 (docs/backend.md section 14).
import { beforeEach, describe, expect, it } from "vitest";
import { canManageTeams } from "@/features/admin/rules";
import { teamMoves } from "@/features/admin/team-members";
import { canMarkTrial } from "@/shared/lib/access";
import { ApiError } from "@/shared/api/errors";

const store = new Map<string, string>();
globalThis.localStorage = {
  getItem: (k: string) => store.get(k) ?? null,
  setItem: (k: string, v: string) => void store.set(k, v),
  removeItem: (k: string) => void store.delete(k),
  clear: () => store.clear(),
  key: () => null,
  length: 0,
} as Storage;

const { adminMock: api } = await import("@/features/admin/mock");
const { setDbForTests, getDb } = await import("@/mock/db");
const { chatMembers } = await import("@/mock/chat");
const { seed } = await import("@/mock/seed");

// The demo people: 1 CEO, 2 PM, 3 monitor, 4 team leader, 5 6 7 employees, 8 admin. Team 1 is led by 4; 4–7 are in it.
const as = (id: number) => {
  const user = getDb().users.find((u) => u.id === id)!;
  store.set("p3.session", JSON.stringify({ token: `demo-${id}`, user }));
};
const fails = (p: Promise<unknown>) => p.then(() => null, (e: ApiError) => e);
const team = (id: number) => getDb().teams.find((t) => t.id === id);
const teamOf = (userId: number) => getDb().users.find((u) => u.id === userId)?.team_id;
const lastAudit = () => getDb().audit.at(-1);

beforeEach(() => {
  store.clear();
  setDbForTests(seed());
});

describe("who makes and changes teams", () => {
  it("the admin, the CEO and the monitor; not the PM, a team leader or an employee", () => {
    for (const role of ["admin", "ceo", "monitor"] as const) expect(canManageTeams({ role })).toBe(true);
    for (const role of ["pm", "lead", "employee"] as const) expect(canManageTeams({ role })).toBe(false);
  });

  it("everyone else gets 403 on making and on changing, and nothing changes", async () => {
    for (const id of [2, 4, 5]) {
      as(id);
      expect((await fails(api.createTeam({ name: "فريق جديد", member_ids: [6] })))?.status).toBe(403);
      expect((await fails(api.updateTeam(1, { name: "x", member_ids: [4] })))?.status).toBe(403);
    }
    expect(getDb().teams).toHaveLength(1);
    expect(team(1)?.name).toBe("فريق التطوير");
    expect(teamOf(6)).toBe(1);
  });
});

describe("making a team", () => {
  it("the monitor makes one with people: they leave their old team, are told, and the audit log names her", async () => {
    as(3);
    const t = await api.createTeam({ name: "  فريق التصميم ", name_en: "Design team", member_ids: [6, 7] });
    expect(t).toMatchObject({ name: "فريق التصميم", name_en: "Design team" });
    expect([teamOf(6), teamOf(7), teamOf(5)]).toEqual([t.id, t.id, 1]);
    expect(getDb().notifications.filter((n) => n.kind === "team_joined").map((n) => n.user_id)).toEqual([6, 7]);
    expect(lastAudit()).toMatchObject({ action: "team_created", actor_id: 3, target: { id: t.id }, changes: [{ field: "members_added", to: "علي حسين، زينب فاضل" }] });
    // The old team gets its own line: who left it.
    expect(getDb().audit.find((a) => a.action === "team_changed" && a.target.id === 1)).toMatchObject({ actor_id: 3, changes: [{ field: "members_removed", to: "علي حسين، زينب فاضل" }] });
  });

  it("the CEO picks a leader who leads another team: the leader joins, the old team has no leader, the job stays", async () => {
    as(1);
    const t = await api.createTeam({ name: "فريق الجوال", lead_id: 4, member_ids: [] });
    expect(teamOf(4)).toBe(t.id);
    expect(team(t.id)?.lead_id).toBe(4);
    expect(team(1)?.lead_id).toBeUndefined();
    expect(getDb().users.find((u) => u.id === 4)?.role).toBe("lead");
    expect(lastAudit()).toMatchObject({ action: "team_created", changes: [{ field: "lead", to: "مصطفى جواد" }, { field: "members_added", to: "مصطفى جواد" }] });
  });

  it("422: no name, a name or an English name another team has, a leader without the leader job, people who can't be in a team", async () => {
    as(3);
    const field = async (p: Promise<unknown>) => Object.keys((await fails(p))?.errors ?? {});
    expect(await field(api.createTeam({ name: "  " }))).toEqual(["name"]);
    expect(await field(api.createTeam({ name: "فريق التطوير" }))).toEqual(["name"]);
    expect(await field(api.createTeam({ name: "فريق ب", name_en: " development TEAM " }))).toEqual(["name_en"]);
    expect(await field(api.createTeam({ name: "فريق ب", lead_id: 5 }))).toEqual(["lead_id"]);
    // The CEO (1), the PM (2), someone who doesn't exist (99), a stopped account.
    expect(await field(api.createTeam({ name: "فريق ب", member_ids: [5, 1] }))).toEqual(["member_ids"]);
    expect(await field(api.createTeam({ name: "فريق ب", member_ids: [2] }))).toEqual(["member_ids"]);
    expect(await field(api.createTeam({ name: "فريق ب", member_ids: [99] }))).toEqual(["member_ids"]);
    getDb().users.find((u) => u.id === 7)!.active = false;
    expect(await field(api.createTeam({ name: "فريق ب", member_ids: [7] }))).toEqual(["member_ids"]);
    expect(getDb().teams).toHaveLength(1);
  });
});

describe("changing a team", () => {
  it("the monitor renames it and changes its people; the leader stays a member even when left out", async () => {
    as(3);
    await api.updateTeam(1, { name: "فريق المنصة", name_en: "Platform team", member_ids: [5, 6] });
    expect(team(1)).toMatchObject({ name: "فريق المنصة", name_en: "Platform team", lead_id: 4 });
    expect([teamOf(4), teamOf(5), teamOf(6), teamOf(7)]).toEqual([1, 1, 1, undefined]);
    expect(lastAudit()).toMatchObject({
      action: "team_changed",
      actor_id: 3,
      changes: [
        { field: "name", from: "فريق التطوير", to: "فريق المنصة" },
        { field: "name_en", from: "Development team", to: "Platform team" },
        { field: "members_removed", to: "زينب فاضل" },
      ],
    });
  });

  it("the monitor changes the leader (her old 403 for lead_id is gone); a body without lead_id or member_ids keeps both", async () => {
    as(3);
    await api.updateTeam(1, { name: "فريق التطوير", lead_id: null });
    expect(team(1)?.lead_id).toBeUndefined();
    expect(teamOf(4)).toBe(1);
    await api.updateTeam(1, { name: "فريق التطوير", lead_id: 4 });
    await api.updateTeam(1, { name: "فريق أ" });
    expect(team(1)).toMatchObject({ name: "فريق أ", name_en: "Development team", lead_id: 4 });
    expect(getDb().users.filter((u) => u.team_id === 1).map((u) => u.id)).toEqual([4, 5, 6, 7]);
  });

  it("the team chat follows the people at once: who moves leaves the old team's chat", async () => {
    as(1);
    const t = await api.createTeam({ name: "فريق الجودة", member_ids: [7] });
    expect(chatMembers(`t-${t.id}`)).toContain(7);
    expect(chatMembers("t-1")).not.toContain(7);
    // The CEO and the monitor follow every team chat.
    expect(chatMembers(`t-${t.id}`)).toEqual(expect.arrayContaining([1, 3]));
  });

  it("404 for a team that doesn't exist; the admin keeps the same right", async () => {
    as(3);
    expect((await fails(api.updateTeam(42, { name: "x" })))?.status).toBe(404);
    as(8);
    await api.updateTeam(1, { name: "فريق التطوير", member_ids: [4, 5] });
    expect(teamOf(6)).toBeUndefined();
  });
});

describe("the trial mark («تجريبي»)", () => {
  it("the monitor and the CEO set it; not the admin, the PM, a team leader or an employee", () => {
    for (const role of ["ceo", "monitor"] as const) expect(canMarkTrial({ role })).toBe(true);
    for (const role of ["admin", "pm", "lead", "employee"] as const) expect(canMarkTrial({ role })).toBe(false);
  });

  it("the monitor makes a trial team and the CEO takes the mark off; both are in the audit log", async () => {
    as(3);
    const t = await api.createTeam({ name: "فريق التجربة", trial: true });
    expect(team(t.id)?.trial).toBe(true);
    expect(lastAudit()).toMatchObject({ action: "team_created", changes: [{ field: "trial", to: "yes" }] });
    as(1);
    await api.updateTeam(t.id, { name: "فريق التجربة", trial: false });
    expect(team(t.id)?.trial).toBeUndefined();
    expect(lastAudit()).toMatchObject({ action: "team_changed", actor_id: 1, changes: [{ field: "trial", from: "yes", to: "no" }] });
  });

  it("403 for anyone else who sends it, the admin too; a change without it keeps the mark", async () => {
    as(3);
    const t = await api.createTeam({ name: "فريق التجربة", trial: true });
    as(8);
    expect((await fails(api.createTeam({ name: "فريق ب", trial: true })))?.status).toBe(403);
    expect((await fails(api.updateTeam(t.id, { name: "فريق التجربة", trial: false })))?.status).toBe(403);
    await api.updateTeam(t.id, { name: "فريق التجربة ٢" });
    expect(team(t.id)).toMatchObject({ name: "فريق التجربة ٢", trial: true });
    for (const id of [2, 4, 5]) {
      as(id);
      expect((await fails(api.updateTeam(t.id, { name: "x", trial: false })))?.status).toBe(403);
    }
  });
});

describe("teamMoves (the window shows it before saving)", () => {
  const teams = [
    { id: 1, lead_id: 4 },
    { id: 2, lead_id: undefined },
  ];
  const people = [
    { id: 4, active: true, team_id: 1 },
    { id: 5, active: true, team_id: 1 },
    { id: 6, active: true, team_id: 2 },
    { id: 7, active: false, team_id: 2 },
  ];

  it("who comes (and from where), who leaves, and which team loses its leader", () => {
    expect(teamMoves({ id: 2, lead_id: 4 }, teams, people, [5])).toEqual({
      joining: [
        { id: 4, from: 1 },
        { id: 5, from: 1 },
      ],
      leaving: [6],
      leaderless: [1],
    });
  });

  it("a stopped account is never taken out; with no list only the leader joins", () => {
    expect(teamMoves({ id: 2 }, teams, people, []).leaving).toEqual([6]);
    expect(teamMoves({ id: 2, lead_id: 5 }, teams, people)).toEqual({ joining: [{ id: 5, from: 1 }], leaving: [], leaderless: [] });
  });
});
