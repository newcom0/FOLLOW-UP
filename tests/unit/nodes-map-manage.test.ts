import { describe, expect, it } from "vitest";
import { structureOf, type AdminUser, type DataHealth, type SecuritySummary } from "@/features/admin";
import { DEFAULT_RULES, PART_KEYS, type CustomRole } from "@/features/advanced";
import { hashPart } from "@/features/nodes-map/hash";
import { accountNodes, accountsPlace, fixNode, healthNodes, placeNode, placeOf, placesFor, problemsIn, roleNode, securityNodes, SETTINGS, settingsNodes, settingsPart, splits, teamOf } from "@/features/nodes-map/manage";
import { hereOf } from "@/features/nodes-map/place";
import type { Team } from "@/shared/api/types";
import { makeFmt } from "@/shared/lib/format";

const f = makeFmt("en");
const now = new Date("2026-08-20T10:00:00");
const iso = now.toISOString();
const later = new Date(now.getTime() + 600_000).toISOString();
const user = (id: number, role: string, more: Partial<AdminUser> = {}) => ({ id, name: `شخص ${id}`, name_en: `Person ${id}`, email: `${id}@demo.test`, role, active: true, created_at: "2026-08-01T00:00:00Z", last_login_at: "2026-08-19T00:00:00Z", ...more }) as AdminUser;
const team = (id: number, lead_id?: number) => ({ id, name: `فريق ${id}`, name_en: `Team ${id}`, lead_id }) as Team;
const health = (more: Partial<DataHealth> = {}) => ({ tasks: 16, storage: [], storage_quota_bytes: 1000, backup: { status: "ok", at: "2026-08-20T00:00:00Z" }, ...more }) as unknown as DataHealth;
const q = (s: string) => new URLSearchParams(s);

const people = [user(1, "ceo"), user(2, "lead", { team_id: 1 }), user(3, "employee", { team_id: 1 }), user(4, "employee", { team_id: 1 }), user(5, "viewer", { active: false })];
const teams = [team(1, 2)];

describe("what the management node holds", () => {
  it("gives each person the tools of their own pages", () => {
    expect(placesFor(["admin", "audit", "permissions", "advanced"])).toEqual(["accounts", "structure", "security", "audit", "permissions", "advanced", "health", "import", "rules"]);
    expect(placesFor(["users"])).toEqual(["accounts"]);
    expect(placesFor([])).toEqual([]);
  });
  it("opens the tool of every old address", () => {
    const at = (a: string) => placeOf(hereOf(a));
    expect(at("/?at=manage")).toBeNull();
    expect(at("/admin")).toBe("accounts");
    expect(at("/users")).toBe("accounts");
    expect(at("/admin?tab=teams")).toBe("structure");
    expect(at("/admin?tab=settings")).toBe("rules");
    expect(at("/admin/security?open=locked")).toBe("security");
    expect(at("/admin/health")).toBe("health");
    expect(at("/admin/import")).toBe("import");
    expect(at("/audit")).toBe("audit");
    expect(at("/permissions?role=x")).toBe("permissions");
    expect(at("/advanced?s=work")).toBe("advanced");
  });
  it("turns an older link to a part of a page into its node", () => {
    const to = (a: string) => {
      const url = new URL(a, "http://x");
      return [hashPart(url), url.pathname + url.search + url.hash];
    };
    expect(to("/admin/security#locked")).toEqual([true, "/admin/security?open=locked"]);
    expect(to("/admin/structure#no-team")).toEqual([true, "/admin/structure?fix=no-team"]);
    expect(to("/admin/security#other")).toEqual([false, "/admin/security#other"]);
    expect(to("/performance/3#ratings")).toEqual([true, "/performance/3?open=ratings"]);
    expect(to("/dashboard#birthdays-title")).toEqual([true, "/dashboard?show=birthdays"]);
    expect(to("/dashboard#toString")).toEqual([false, "/dashboard#toString"]);
  });
  it("says on each tool what needs a look, in red only when it does", () => {
    const data = { users: people, teams, health: health() };
    expect(placeNode("accounts", data, 0, now, f)).toMatchObject({ note: "4 accounts", href: "/admin" });
    expect(placeNode("accounts", data, 0, now, f, false).href).toBe("/users");
    expect(placeNode("security", data, 0, now, f).alert).toBe(false);
    const locked = { ...data, users: [...people, user(6, "employee", { locked_until: later })] };
    expect(placeNode("security", locked, 0, now, f)).toMatchObject({ note: "1 locked", alert: true });
    expect(placeNode("structure", data, 3, now, f).note).toBe("3 to fix");
    expect(placeNode("health", { ...data, health: health({ backup: { status: "failed", at: iso } } as Partial<DataHealth>) }, 0, now, f)).toMatchObject({ note: "Check the backup", alert: true });
    // Before the data comes: only the name.
    expect(placeNode("accounts", null, 0, now, f).note).toBeUndefined();
  });
});

describe("the accounts", () => {
  it("groups people by job; one person alone in a job stands there themself; the stopped ones last", () => {
    const nodes = accountNodes("/admin", { users: people, teams }, now, f);
    expect(nodes.map((n) => n.key)).toEqual(["u1", "u2", "g-employee", "g-stopped"]);
    expect(nodes[2]).toMatchObject({ note: "2 accounts", href: "/admin?role=employee" });
    expect(nodes[3].href).toBe("/admin?status=stopped");
  });
  it("puts the locked ones first, in red", () => {
    const nodes = accountNodes("/admin", { users: [...people, user(6, "employee", { locked_until: later })], teams }, now, f);
    expect(nodes[0]).toMatchObject({ key: "g-locked", alert: true });
    expect(nodes.find((n) => n.key === "g-employee")?.alert).toBe(true);
  });
  it("splits a job with many people by team", () => {
    const many = Array.from({ length: 13 }, (_, i) => user(20 + i, "employee", { team_id: (i % 2) + 1 }));
    expect(splits(many)).toBe(true);
    expect(splits(many.map((u) => ({ ...u, team_id: 1 })))).toBe(false);
    expect(accountsPlace(q("person=20"), many, iso)).toEqual({ find: false, group: "employee", team: "1", person: 20 });
  });
  it("finds a person where they stand today, and the search by its old address", () => {
    expect(accountsPlace(q("person=3"), people, iso)).toMatchObject({ group: "employee", person: 3 });
    expect(accountsPlace(q("person=1"), people, iso)).toEqual({ find: false, person: 1 });
    expect(accountsPlace(q("person=5&role=employee"), people, iso)).toMatchObject({ group: "stopped" });
    expect(accountsPlace(q("person=99"), people, iso)).toEqual({ find: false, person: 99 });
    expect(accountsPlace(q("q=ali"), people, iso).find).toBe(true);
    expect(accountsPlace(q("nobirth=1"), people, iso).find).toBe(true);
    expect(accountsPlace(q("status=stopped"), people, iso).group).toBe("stopped");
    expect(accountsPlace(q("role=nothing"), people, iso).group).toBeUndefined();
  });
});

describe("the teams", () => {
  it("counts what is wrong and knows where each person stands", () => {
    const s = structureOf([...people, user(7, "employee")], [...teams, team(2)]);
    expect(problemsIn(s)).toBe(s.noTeam.length + s.noLeader.length + s.idleLeads.length + s.leaderAlone.length);
    expect(s.noTeam.map((u) => u.id)).toEqual([7]);
    expect(teamOf(s, people, 3)).toBe("1");
    expect(teamOf(s, people, 1)).toBe("none");
    expect(fixNode("no-team", 1, f)).toMatchObject({ face: "1", href: "/admin/structure?fix=no-team" });
  });
});

describe("security and health", () => {
  const summary = (more: Partial<SecuritySummary> = {}) => ({ days: 7, lock_after: 5, lock_minutes: 15, failed_total: 0, by_account: [], by_ip: [], locked: [], never_signed_in: [], ...more }) as SecuritySummary;
  it("is red for locked accounts and for as many wrong passwords as lock one", () => {
    expect(securityNodes([], summary(), f).some((n) => n.alert)).toBe(false);
    const bad = securityNodes([], summary({ failed_total: 6, by_account: [{ label: "x", count: 5 }] as unknown as SecuritySummary["by_account"], locked: [{}] as unknown as SecuritySummary["locked"] }), f);
    expect(bad.filter((n) => n.alert).map((n) => n.key)).toEqual(["failed", "locked"]);
  });
  it("shows what needs a look first, each going where it is put right", () => {
    const nodes = healthNodes(health(), { users: [...people, user(8, "employee", { locked_until: later, team_id: 1 })], teams }, now, f);
    expect(nodes[0]).toMatchObject({ key: "look-locked", href: "/admin/security?open=locked", face: "1", alert: true });
    expect(nodes.slice(-4).map((n) => n.key)).toEqual(["storage", "backup", "data", "about"]);
  });
});

describe("roles and advanced settings", () => {
  const role = (more: Partial<CustomRole> = {}) => ({ key: "r1", name: "مدقق", name_en: "Auditor", base: "employee", pages: [], read_pages: [], actions: [], color: "todo", ...more }) as unknown as CustomRole;
  it("asks a role just made for its name, without red", () => {
    expect(roleNode(role({ name: "", name_en: "" }), 0, { changed: true, bad: true }, f)).toMatchObject({ note: "Give it a name", alert: false, label: "New role" });
    expect(roleNode(role(), 2, { changed: false, bad: true }, f)).toMatchObject({ face: "2", alert: true });
  });
  it("has a node for every part of the page but its home", () => {
    expect([...SETTINGS].sort()).toEqual(PART_KEYS.filter((k) => k !== "home").sort());
    expect(settingsPart("home")).toBeNull();
    expect(settingsPart("work")).toBe("work");
  });
  it("says how each part stands", () => {
    const at = (r: typeof DEFAULT_RULES, state = { pending: [], bad: [] } as Parameters<typeof settingsNodes>[1]) => Object.fromEntries(settingsNodes(r, state, f).map((n) => [n.key, n]));
    expect(at(DEFAULT_RULES)["s-features"].note).toBe("All on");
    const off = { ...DEFAULT_RULES, features: { ...DEFAULT_RULES.features, chat: false }, read_only: { ...DEFAULT_RULES.read_only, on: true } };
    expect(at(off)["s-features"].note).toBe("1 off");
    expect(at(off)["s-announce"]).toMatchObject({ note: "Read-only is on", alert: false }); // a choice, not a problem
    expect(at(off, { pending: ["features"], bad: ["work"] })["s-features"].note).toBe("Not saved yet");
    expect(at(off, { pending: ["work"], bad: ["work"] })["s-work"]).toMatchObject({ note: "Has a mistake", alert: true });
  });
});
