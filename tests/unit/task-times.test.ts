// A task's start day, when it was made and last moved, and its log (the client, 14 December 2026), on the rules and
// on the demo backend (the same behaviour the real backend must keep, see docs/backend.md).
import { beforeEach, describe, expect, it } from "vitest";
import { defaultStart, hasMoved, movedAt, movedAtFrom } from "@/features/tasks/rules";
import { ApiError } from "@/shared/api/errors";
import { today } from "@/shared/lib/utils";

// The demo backend reads the session from localStorage: a small in-memory one for Node.
const store = new Map<string, string>();
globalThis.localStorage = {
  getItem: (k: string) => store.get(k) ?? null,
  setItem: (k: string, v: string) => void store.set(k, v),
  removeItem: (k: string) => void store.delete(k),
  clear: () => store.clear(),
  key: () => null,
  length: 0,
} as Storage;

const { tasksMock: api } = await import("@/features/tasks/mock");
const { setDbForTests, getDb } = await import("@/mock/db");
const { seed } = await import("@/mock/seed");

const as = (id: number) => {
  const user = getDb().users.find((u) => u.id === id)!;
  store.set("p3.session", JSON.stringify({ token: `demo-${id}`, user }));
};
const idOf = (code: string) => getDb().tasks.find((t) => t.code === code)!.id;
const fails = (p: Promise<unknown>) => p.then(() => null, (e: ApiError) => e);

beforeEach(() => {
  store.clear();
  setDbForTests(seed());
});

describe("the rules", () => {
  const noon = new Date(2026, 11, 14, 12, 0);

  it("a new task starts the day it is made, in local time", () => {
    expect(defaultStart(undefined, noon)).toBe("2026-12-14");
    expect(defaultStart("2026-12-20", noon)).toBe("2026-12-14");
    // Just before midnight is still the same day (local, not UTC).
    expect(defaultStart(undefined, new Date(2026, 11, 14, 23, 59))).toBe("2026-12-14");
  });

  it("a due day already past moves the start back to it, so start ≤ due", () => {
    expect(defaultStart("2026-12-10", noon)).toBe("2026-12-10");
  });

  it("'moved' falls back to 'made', and only counts once the task really moved", () => {
    expect(movedAt({ created_at: "2026-12-01T09:00:00Z" })).toBe("2026-12-01T09:00:00Z");
    expect(hasMoved({ created_at: "2026-12-01T09:00:00Z" })).toBe(false);
    expect(hasMoved({ created_at: "2026-12-01T09:00:00Z", moved_at: "2026-12-01T09:00:00Z" })).toBe(false);
    expect(hasMoved({ created_at: "2026-12-01T09:00:00Z", moved_at: "2026-12-02T10:00:00Z" })).toBe(true);
  });

  it("moved_at from a history: the latest status line, not comments or approval requests", () => {
    const t = { created_at: "2026-12-01T09:00:00Z" };
    expect(movedAtFrom(t, [{ kind: "created", at: "2026-12-01T09:00:00Z" }, { kind: "comment", at: "2026-12-05T09:00:00Z" }])).toBe(t.created_at);
    expect(
      movedAtFrom(t, [
        { kind: "rejected", at: "2026-12-04T09:00:00Z" },
        { kind: "status", at: "2026-12-02T09:00:00Z" },
        { kind: "approval_requested", at: "2026-12-06T09:00:00Z" },
      ]),
    ).toBe("2026-12-04T09:00:00Z");
  });
});

describe("making a task", () => {
  it("gets today as its start day when none is chosen, and the log keeps it", async () => {
    as(2);
    const t = await api.createTask(1, { title: "مهمة جديدة", priority: "low" });
    expect(t.start).toBe(today());
    expect(t.moved_at).toBe(t.created_at);
    const [created] = await api.history(t.id);
    expect(created).toMatchObject({ kind: "created", actor_id: 2, to: today(), at: t.created_at });
  });

  it("keeps a start day that was chosen", async () => {
    as(2);
    const t = await api.createTask(1, { title: "مهمة جديدة", priority: "low", start: "2027-01-03", due: "2027-01-10" });
    expect(t.start).toBe("2027-01-03");
  });
});

describe("moving a task", () => {
  it("sets moved_at on every status change", async () => {
    as(2);
    const id = idOf("TSK-118");
    const before = getDb().tasks.find((t) => t.id === id)!.moved_at;
    const { task } = await api.moveTask(id, { status: "in_progress" });
    expect(task.moved_at).not.toBe(before);
    const last = (await api.history(id)).at(-1)!;
    expect(last).toMatchObject({ kind: "status", from: "new", to: "in_progress", actor_id: 2 });
    expect(task.moved_at! >= last.at).toBe(true);
  });

  it("an approval request doesn't move it; approving and sending back do", async () => {
    // A participant (not the person it is given to) still asks for approval (15 December 2026).
    Object.assign(getDb().tasks.find((t) => t.code === "TSK-109")!, { assignee_id: 6, helper_ids: [5] });
    as(5); // Sara asks to mark her task done: it stays where it is
    const id = idOf("TSK-109");
    const before = getDb().tasks.find((t) => t.id === id)!.moved_at;
    const asked = await api.moveTask(id, { status: "completed" });
    expect(asked.outcome).toBe("approval_requested");
    expect(asked.task.moved_at).toBe(before);

    as(2); // the PM sends it back
    const back = await api.decideCompletion(id, { approve: false, note: "أكمل الاختبار" });
    expect(back.moved_at).not.toBe(before);
  });

  it("the seed's moved_at is each task's latest status line, else when it was made", () => {
    const db = getDb();
    const moved = db.tasks.find((t) => t.code === "TSK-097")!;
    const lines = db.events.filter((e) => e.task_id === moved.id && (e.kind === "status" || e.kind === "blocked")).map((e) => e.at).sort();
    expect(moved.moved_at).toBe(lines.at(-1));
    const still = db.tasks.find((t) => t.code === "TSK-118")!;
    expect(still.moved_at).toBe(still.created_at);
    expect(db.events.find((e) => e.task_id === still.id && e.kind === "created")?.to).toBe(still.start);
  });
});

describe("changing the start day", () => {
  it("goes into the log with the old and new days", async () => {
    as(2);
    const id = idOf("TSK-118");
    const old = getDb().tasks.find((t) => t.id === id)!.start;
    await api.updateTask(id, { start: today() });
    expect((await api.history(id)).at(-1)).toMatchObject({ kind: "start", from: old, to: today() });
  });

  it("can't be emptied once the task has one", async () => {
    as(2);
    const e = await fails(api.updateTask(idOf("TSK-118"), { start: "" }));
    expect(e?.status).toBe(422);
    expect(e?.errors?.start).toBeTruthy();
  });
});
