// Tasks on a trial team (the client, 7 December 2026: "a simple task manager in the trial teams; the monitor can assign
// tasks for them"): for one person on the team or the whole team, with a due day, moved on with one tap. Hers alone,
// like the rest of the trial team (docs/backend.md section 24).
import { beforeEach, describe, expect, it } from "vitest";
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

const { trialsMock } = await import("@/features/trials/mock");
const { isTaskLate, nextTaskStatus, sortTrialTasks } = await import("@/features/trials/rules");
const { trialReport } = await import("@/features/trials/report");
const { setDbForTests, getDb } = await import("@/mock/db");
const { seed } = await import("@/mock/seed");

// The demo people: 1 the CEO, 3 Huda (monitor), 5 Sara (employee).
const as = (id: number) => {
  const user = getDb().users.find((u) => u.id === id)!;
  store.set("p3.session", JSON.stringify({ token: `demo-${id}`, user }));
};
const fails = (p: Promise<unknown>) => p.then(() => null, (e: ApiError) => e);
const day = (offset: number) => new Date(Date.now() + offset * 86_400_000).toISOString().slice(0, 10);

beforeEach(() => {
  store.clear();
  setDbForTests(seed());
});

describe("the rules", () => {
  it("one tap moves a task on, and back to the start after done", () => {
    expect(nextTaskStatus("todo")).toBe("doing");
    expect(nextTaskStatus("doing")).toBe("done");
    expect(nextTaskStatus("done")).toBe("todo");
  });

  it("late: not done and the due day has passed", () => {
    expect(isTaskLate({ status: "todo", due: "2026-01-01" }, "2026-01-02")).toBe(true);
    expect(isTaskLate({ status: "done", due: "2026-01-01" }, "2026-01-02")).toBe(false);
    expect(isTaskLate({ status: "doing", due: "2026-01-02" }, "2026-01-02")).toBe(false);
    expect(isTaskLate({ status: "todo" }, "2026-01-02")).toBe(false);
  });

  it("the list: in progress, then not started, then done; by due day, none last", () => {
    const t = (status: "todo" | "doing" | "done", due?: string, created_at = "2026-01-01") => ({ status, due, created_at });
    const sorted = sortTrialTasks([t("done", "2026-01-01"), t("todo"), t("todo", "2026-02-01"), t("doing", "2026-03-01")]);
    expect(sorted.map((x) => `${x.status}:${x.due ?? "-"}`)).toEqual(["doing:2026-03-01", "todo:2026-02-01", "todo:-", "done:2026-01-01"]);
  });
});

describe("tasks on a trial team", () => {
  it("the monitor gives one to a person and one to the whole team, moves them on, and the team shows them", async () => {
    as(3);
    const team = await trialsMock.createTeam({ name: "فريق", started_on: day(-5) });
    const noor = await trialsMock.addMember(team.id, { name: "نور سالم", specialty: "مصممة" });
    const one = await trialsMock.addTask(team.id, { title: "  صمّم شاشة الدخول ", note: "نسختان", member_id: noor.id, due: day(3) });
    const all = await trialsMock.addTask(team.id, { title: "اقرأوا دليل الشركة", member_id: null });
    expect(one).toMatchObject({ title: "صمّم شاشة الدخول", note: "نسختان", member_id: noor.id, due: day(3), status: "todo", created_by: 3 });
    expect(all.member_id).toBeUndefined();

    expect(await trialsMock.updateTask(one.id, { status: "done" })).toMatchObject({ status: "done", done_at: expect.any(String) });
    expect((await trialsMock.updateTask(one.id, { status: "doing" })).done_at).toBeUndefined();
    await trialsMock.updateTask(all.id, { member_id: noor.id, due: day(1), note: "" });
    expect(getDb().trials!.tasks!.find((t) => t.id === all.id)).toMatchObject({ member_id: noor.id, due: day(1) });
    expect(getDb().trials!.tasks!.find((t) => t.id === all.id)?.note).toBeUndefined();

    const detail = await trialsMock.team(team.id);
    expect(detail.tasks?.map((t) => t.id)).toEqual([one.id, all.id]);
    expect((await trialsMock.teams())[0].open_tasks).toBe(2);
    await trialsMock.removeTask(all.id);
    expect((await trialsMock.team(team.id)).tasks).toHaveLength(1);
  });

  it("refuses an empty title, someone from another team, a bad day, and an unknown state", async () => {
    as(3);
    const team = await trialsMock.createTeam({ name: "أ", started_on: day(0) });
    const other = await trialsMock.createTeam({ name: "ب", started_on: day(0) });
    const stranger = await trialsMock.addMember(other.id, { name: "غريب", specialty: "x" });
    const field = async (p: Promise<unknown>) => Object.keys((await fails(p))?.errors ?? {});
    expect(await field(trialsMock.addTask(team.id, { title: "  " }))).toEqual(["title"]);
    expect(await field(trialsMock.addTask(team.id, { title: "x", member_id: stranger.id }))).toEqual(["member_id"]);
    expect(await field(trialsMock.addTask(team.id, { title: "x", due: "2026-02-30" }))).toEqual(["due"]);
    const task = await trialsMock.addTask(team.id, { title: "x" });
    expect(await field(trialsMock.updateTask(task.id, { status: "late" as never }))).toEqual(["status"]);
  });

  it("hers and the CEO's: an employee gets 403, another monitoring officer 404", async () => {
    as(3);
    const team = await trialsMock.createTeam({ name: "فريق", started_on: day(0) });
    const task = await trialsMock.addTask(team.id, { title: "x" });
    as(1); // the CEO, since 8 December 2026
    expect((await trialsMock.updateTask(task.id, { status: "done" })).status).toBe("done");
    for (const id of [5]) {
      as(id);
      expect((await fails(trialsMock.addTask(team.id, { title: "y" })))?.status).toBe(403);
      expect((await fails(trialsMock.updateTask(task.id, { status: "done" })))?.status).toBe(403);
    }
    getDb().users.push({ id: 99, name: "متابِعة ثانية", email: "m2@demo.test", role: "monitor", title: "", active: true });
    as(99);
    expect((await fails(trialsMock.addTask(team.id, { title: "y" })))?.status).toBe(404);
    expect((await fails(trialsMock.updateTask(task.id, { status: "done" })))?.status).toBe(404);
    expect((await fails(trialsMock.removeTask(task.id)))?.status).toBe(404);
  });

  it("a member removed: their tasks stay, for the whole team", async () => {
    as(3);
    const team = await trialsMock.createTeam({ name: "فريق", started_on: day(0) });
    const m = await trialsMock.addMember(team.id, { name: "س", specialty: "x" });
    const task = await trialsMock.addTask(team.id, { title: "x", member_id: m.id });
    await trialsMock.removeMember(m.id);
    expect((await trialsMock.team(team.id)).tasks?.find((t) => t.id === task.id)?.member_id).toBeUndefined();
  });

  it("the report to the CEO counts them: done of all, and late", async () => {
    as(3);
    const team = await trialsMock.createTeam({ name: "فريق", started_on: day(-5) });
    const a = await trialsMock.addTask(team.id, { title: "a" });
    await trialsMock.addTask(team.id, { title: "b", due: day(-1) });
    await trialsMock.updateTask(a.id, { status: "done" });
    const { body } = trialReport(await trialsMock.team(team.id), { tr: (ar) => ar, day: (d) => d });
    expect(body).toContain("المهام: تمت 1 من 2 · متأخرة 1");
  });
});

describe("deleting a trial team (the client, 7 December 2026)", () => {
  it("removes the team with its people, their ratings and notes, and its tasks; other teams stay", async () => {
    as(3);
    const team = await trialsMock.createTeam({ name: "يُحذف", started_on: day(0) });
    const keep = await trialsMock.createTeam({ name: "يبقى", started_on: day(0) });
    const m = await trialsMock.addMember(team.id, { name: "س", specialty: "x" });
    const k = await trialsMock.addMember(keep.id, { name: "ص", specialty: "y" });
    await trialsMock.addEntry(m.id, { score: 4 });
    await trialsMock.addEntry(k.id, { score: 5 });
    await trialsMock.addTask(team.id, { title: "a", member_id: m.id });
    await trialsMock.addTask(keep.id, { title: "b" });

    await trialsMock.removeTeam(team.id);
    const s = getDb().trials!;
    expect(s.teams.map((t) => t.id)).toEqual([keep.id]);
    expect(s.members.map((x) => x.id)).toEqual([k.id]);
    expect(s.entries.map((e) => e.member_id)).toEqual([k.id]);
    expect(s.tasks!.map((t) => t.team_id)).toEqual([keep.id]);
    expect((await fails(trialsMock.team(team.id)))?.status).toBe(404);
  });

  it("only hers and the CEO's: an employee gets 403, another monitoring officer 404, and nothing is deleted", async () => {
    as(3);
    const team = await trialsMock.createTeam({ name: "فريق", started_on: day(0) });
    for (const id of [5]) {
      as(id);
      expect((await fails(trialsMock.removeTeam(team.id)))?.status).toBe(403);
    }
    getDb().users.push({ id: 99, name: "متابِعة ثانية", email: "m2@demo.test", role: "monitor", title: "", active: true });
    as(99);
    expect((await fails(trialsMock.removeTeam(team.id)))?.status).toBe(404);
    expect(getDb().trials!.teams).toHaveLength(1);
  });
});
