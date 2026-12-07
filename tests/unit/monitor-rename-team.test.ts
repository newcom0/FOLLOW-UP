// The monitor changes a team's name (the client, 7 December 2026), and only its name: the leader, making teams and
// everything else about teams stay the admin's (docs/backend.md section 14).
import { beforeEach, describe, expect, it } from "vitest";
import { canRenameTeams } from "@/features/admin/rules";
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
const { seed } = await import("@/mock/seed");

// The demo people: 1 CEO, 2 PM, 3 monitor, 4 team leader, 5 employee, 8 admin. Team 1 is led by 4.
const as = (id: number) => {
  const user = getDb().users.find((u) => u.id === id)!;
  store.set("p3.session", JSON.stringify({ token: `demo-${id}`, user }));
};
const fails = (p: Promise<unknown>) => p.then(() => null, (e: ApiError) => e);
const team1 = () => getDb().teams.find((t) => t.id === 1)!;

beforeEach(() => {
  store.clear();
  setDbForTests(seed());
});

describe("renaming a team", () => {
  it("who: the admin, the CEO and the monitor", () => {
    for (const role of ["admin", "ceo", "monitor"] as const) expect(canRenameTeams({ role })).toBe(true);
    for (const role of ["pm", "lead", "employee"] as const) expect(canRenameTeams({ role })).toBe(false);
  });

  it("the monitor renames it: the leader stays, the audit log names her", async () => {
    as(3);
    const lead = team1().lead_id;
    expect(lead).toBeDefined();
    const old = team1().name;
    await api.updateTeam(1, { name: "  فريق المنصة ", name_en: "Platform team" });
    expect(team1()).toMatchObject({ name: "فريق المنصة", name_en: "Platform team", lead_id: lead });
    expect(getDb().audit.at(-1)).toMatchObject({ action: "team_changed", actor_id: 3, changes: [{ field: "name", from: old, to: "فريق المنصة" }] });
  });

  it("the same checks as the admin's: an empty name or one another team has (422)", async () => {
    as(3);
    const other = getDb().teams.find((t) => t.id !== 1)?.name;
    expect(Object.keys((await fails(api.updateTeam(1, { name: " " })))?.errors ?? {})).toEqual(["name"]);
    if (other) expect(Object.keys((await fails(api.updateTeam(1, { name: other })))?.errors ?? {})).toEqual(["name"]);
  });

  it("the monitor can't change the leader or make a team (403); other jobs can't rename (403)", async () => {
    as(3);
    expect((await fails(api.updateTeam(1, { name: "x", lead_id: null })))?.status).toBe(403);
    expect((await fails(api.createTeam({ name: "فريق جديد" })))?.status).toBe(403);
    expect(team1().lead_id).toBeDefined();
    for (const id of [2, 4, 5]) {
      as(id);
      expect((await fails(api.updateTeam(1, { name: "x" })))?.status).toBe(403);
    }
  });

  it("the admin still changes the leader; a name-only body keeps it", async () => {
    as(8);
    const lead = team1().lead_id;
    await api.updateTeam(1, { name: "فريق أ" });
    expect(team1().lead_id).toBe(lead);
    await api.updateTeam(1, { name: "فريق أ", lead_id: null });
    expect(team1().lead_id).toBeUndefined();
  });
});
