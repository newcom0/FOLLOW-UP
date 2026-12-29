// The overview (Yasser, 27 December 2026): who may open it, what is counted, and its circles on the Nodes map.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { overviewMock } from "@/features/overview/mock";
import { byPerson, canSeeOverview, countsOf, doingNow, firstDay, inProject, presentFirst, within } from "@/features/overview/rules";
import type { Happening, Overview } from "@/features/overview/types";
import { didNodes, offlineNodes, onlineNodes, onNodes, overviewHref, overviewParts, peopleOn, UNSAID, updateNodes, workNodes } from "@/features/nodes-map/overview";
import { getDb, resetDb } from "@/mock/db";
import type { Role, User } from "@/shared/api/types";
import { makeFmt } from "@/shared/lib/format";
import type { Presence, PresenceNow } from "@/shared/lib/presence";

const kept = new Map<string, string>();
globalThis.localStorage = { getItem: (k: string) => kept.get(k) ?? null, setItem: (k: string, v: string) => void kept.set(k, v), removeItem: (k: string) => void kept.delete(k), clear: () => kept.clear() } as Storage;

const en = makeFmt("en");
const hoursAgo = (h: number, now = new Date()) => new Date(now.getTime() - h * 3_600_000).toISOString();
const NOON = new Date(2026, 11, 27, 12);
const did = (actor_id: number, project_id: number, at: string): Happening => ({ on: "project", at, actor_id, project_id, item: { id: project_id, title: "م" }, event: { id: 1, project_id, actor_id, kind: "created", at } }) as Happening;
const user = (id: number, role: Role = "employee"): User => ({ id, name: `شخص ${id}`, name_en: `Person ${id}`, email: "", role, title: "", active: true });
const here = (user_id: number, status: Presence["status"], projects: number[] = [], since?: string): Presence => ({ user_id, status, since, projects: projects.map((id) => ({ id, name: `م${id}`, name_en: `P${id}` })) });
const presence = (...people: Presence[]): PresenceNow => ({ people, me: { choice: "online", project_ids: null } }) as PresenceNow;

describe("who may open it", () => {
  it("is for the CEO, the monitor and the system admin", () => {
    expect((["ceo", "monitor", "admin", "pm", "lead", "employee", "viewer"] as Role[]).filter((role) => canSeeOverview({ role }))).toEqual(["ceo", "monitor", "admin"]);
  });
});

describe("what is counted", () => {
  const list = [did(5, 1, hoursAgo(1, NOON)), did(6, 1, hoursAgo(3, NOON)), did(5, 2, hoursAgo(20, NOON)), did(5, 1, hoursAgo(24 * 5, NOON)), did(5, 1, hoursAgo(24 * 9, NOON))];
  it("cuts today, yesterday and the last seven days out of one answer", () => {
    expect((["today", "yesterday", "week"] as const).map((p) => within(list, p, NOON).length)).toEqual([2, 1, 4]);
    expect(firstDay(NOON)).toBe("2026-12-21");
    // Just after midnight, last night's work is yesterday's.
    const night = new Date(2026, 11, 27, 0, 5);
    expect(within([did(5, 1, hoursAgo(0.5, night))], "today", night)).toEqual([]);
  });
  it("by person and by project", () => {
    expect([byPerson(list, 5).length, inProject(list, 1).length]).toEqual([4, 4]);
  });
  it("the four numbers; one that isn't known yet is left out, not shown as nothing", () => {
    const now = presence(here(1, "online"), here(5, "idle", [1]), here(6, "dnd", [1, 2]), here(7, "offline", [2]));
    expect(countsOf(list, now, NOON)).toEqual({ online: 3, working: 3, done: 2, updated: 1 });
    expect(countsOf(undefined, null)).toEqual({ online: undefined, working: undefined, done: undefined, updated: undefined });
  });
  it("puts the ones who are here first, then the ones who were here last", () => {
    const now = presence(here(2, "idle"), here(3, "offline", [], "2026-12-26T08:00:00Z"), here(4, "offline", [], "2026-12-27T08:00:00Z"), here(5, "online"), here(6, "dnd"));
    expect(presentFirst([2, 3, 4, 5, 6, 7].map((id) => user(id)), now).map((u) => u.id)).toEqual([5, 6, 2, 4, 3, 7]);
  });
  it("someone's tasks now are the ones they lead or take part in", () => {
    const doing = [{ id: 1, assignee_id: 5 }, { id: 2, assignee_id: 6, helper_ids: [5] }, { id: 3, assignee_id: 6 }] as Overview["doing"];
    expect(doingNow({ doing }, 5).map((t) => t.id)).toEqual([1, 2]);
  });
});

describe("its circles", () => {
  const users = [user(1, "ceo"), user(5), user(6), user(7)];
  const data = { users, people: new Map(users.map((u) => [u.id, u])), happenings: [did(6, 2, hoursAgo(0)), did(6, 2, hoursAgo(0))], projects: [{ id: 1, name: "م١", name_en: "One", state: "active" }, { id: 2, name: "م٢", name_en: "Two", state: "active" }, { id: 4, name: "م٤", name_en: "Four", state: "done" }], doing: [{ id: 9, title: "A task", project_id: 1, assignee_id: 5, status: "in_progress" }] } as never;
  const now = presence(here(1, "online"), here(5, "idle", [1]), here(6, "offline", [2], hoursAgo(2)), here(7, "online"));
  const known = { data, presence: now, f: en };

  it("the four round it carry their number, and their picture until it is known", () => {
    const parts = overviewParts({ online: 0, working: 2 }, en);
    expect(parts.map((p) => [p.key, p.href])).toEqual([["online", "/overview?see=online"], ["work", "/overview?see=work"], ["did", "/overview?see=did"], ["updates", "/overview?see=updates"]]);
    expect(parts.slice(0, 2).map((p) => p.face)).toEqual([0, 2]);
    expect(typeof parts[2].face).toBe("object");
  });
  it("who is online, and one circle for the others", () => {
    expect(onlineNodes(known).map((n) => [n.key, n.note, n.hint])).toEqual([["u1", "", "Online"], ["u7", "No project chosen", "Online"], ["u5", "1 project", "Idle"], ["offline", "1 person", undefined]]);
    // Each with the projects they chose today beside them, and one opens the project. No names there on a phone, so it is said under them.
    expect(onlineNodes(known).map((n) => n.kids?.map((k) => [k.label, k.href]))).toEqual([[], [], [["P1", "/projects/1"]], undefined]);
    expect(onlineNodes(known, false).map((n) => n.note)).toEqual(["", "No project chosen", "P1", "1 person"]);
    expect(offlineNodes(known).map((n) => [n.key, n.note])).toEqual([["u6", "Last here 2 h ago"]]);
  });
  it("who works on what: the open projects, then the ones who have not said", () => {
    expect(workNodes(known).map((n) => [n.key, n.note])).toEqual([["p1", "1 person today"], ["p2", "1 person today"], [UNSAID, "1 person"]]);
    expect(peopleOn(data, now, UNSAID).map((u) => u.id)).toEqual([7]);
    expect(onNodes(known, "1").map((n) => [n.key, n.note, n.href])).toEqual([["u5", "A task", "/overview?see=work&on=1&person=5"]]);
  });
  it("what they did today, the most first, without the ones who have no work to report", () => {
    expect(didNodes(known).map((n) => [n.key, n.note])).toEqual([["u6", "2 updates"], ["u5", "Nothing yet"], ["u7", "Nothing yet"]]);
  });
  it("the projects by their last update", () => {
    expect(updateNodes(known).map((n) => [n.key, n.face === 2, n.look])).toEqual([["p2", true, undefined], ["p1", false, "done"], ["p4", false, "done"]]);
    expect(overviewHref({ see: "updates", project: 2 })).toBe("/overview?see=updates&project=2");
  });
});

describe("the demo server", () => {
  const as = (id: number) => localStorage.setItem("p3.session", JSON.stringify({ token: `demo-${id}` }));
  afterEach(() => void vi.useRealTimers());
  beforeEach(() => {
    localStorage.clear();
    resetDb();
  });
  it("answers the three jobs only", async () => {
    for (const id of [1, 3, 8]) {
      as(id);
      expect((await overviewMock.since(firstDay())).projects).toHaveLength(4);
    }
    for (const id of [2, 4, 5, 9]) {
      as(id);
      await expect(overviewMock.since(firstDay())).rejects.toMatchObject({ status: 403 });
    }
  });
  it("tells what was done, the newest first, never something still to come, and nothing about a deleted task", async () => {
    as(1);
    // The same at any hour: early in the morning, what the demo did today at nine is not there yet.
    const noon = new Date().setHours(12, 0, 0, 0);
    vi.useFakeTimers({ toFake: ["Date"], now: new Date(noon).setHours(6) });
    const early = (await overviewMock.since(firstDay())).happenings;
    expect(early.every((h) => h.at <= new Date().toISOString())).toBe(true);
    vi.setSystemTime(noon);
    const { happenings, doing } = await overviewMock.since(firstDay());
    expect(happenings.map((h) => h.at)).toEqual(happenings.map((h) => h.at).sort().reverse());
    expect(happenings.every((h) => h.at <= new Date().toISOString())).toBe(true);
    expect(new Set(happenings.map((h) => h.on))).toEqual(new Set(["task", "project", "bug"]));
    expect(within(happenings, "today").length).toBeGreaterThan(0);
    expect(doing.every((t) => t.project_id !== 4)).toBe(true);
    const gone = happenings.find((h) => h.on === "task")!.item.id;
    getDb().tasks = getDb().tasks.filter((t) => t.id !== gone);
    expect((await overviewMock.since(firstDay())).happenings.some((h) => h.on === "task" && h.item.id === gone)).toBe(false);
  });
});
