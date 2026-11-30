// Completed projects (the client, 30 November 2026): kept apart from the lists, with a closing file of PDFs and notes
// that the monitoring officer and the CEO write. The same rules the real server must keep (docs/backend.md, section 6).
import { beforeEach, describe, expect, it } from "vitest";
import { canAddClosingNotes, canDeleteClosingNote, PROJECT_STATE } from "@/features/projects";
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

const { projectsMock: api } = await import("@/features/projects/mock");
const { setDbForTests, getDb } = await import("@/mock/db");
const { seed } = await import("@/mock/seed");

const as = (id: number) => {
  const user = getDb().users.find((u) => u.id === id)!;
  store.set("p3.session", JSON.stringify({ token: `demo-${id}`, user }));
};
const fails = (p: Promise<unknown>) => p.then(() => null, (e: ApiError) => e);

beforeEach(() => {
  setDbForTests(seed(new Date(2026, 10, 30)));
});

describe("completed is green", () => {
  it("a completed project takes the done colour; an active one doesn't", () => {
    expect(PROJECT_STATE.done.tone).toBe("done");
    expect(PROJECT_STATE.active.tone).not.toBe("done");
  });
});

describe("who writes the closing notes", () => {
  it("the monitoring officer and the CEO, on a completed project only", () => {
    expect(canAddClosingNotes({ role: "monitor" }, { state: "done" })).toBe(true);
    expect(canAddClosingNotes({ role: "ceo" }, { state: "done" })).toBe(true);
    expect(canAddClosingNotes({ role: "pm" }, { state: "done" })).toBe(false);
    expect(canAddClosingNotes({ role: "monitor" }, { state: "active" })).toBe(false);
  });

  it("a note is removed by its writer or the CEO", () => {
    expect(canDeleteClosingNote({ id: 3, role: "monitor" }, { author_id: 3 })).toBe(true);
    expect(canDeleteClosingNote({ id: 1, role: "ceo" }, { author_id: 3 })).toBe(true);
    expect(canDeleteClosingNote({ id: 2, role: "pm" }, { author_id: 3 })).toBe(false);
  });
});

describe("the demo backend", () => {
  it("everyone who may see the project reads its notes", async () => {
    as(2);
    expect((await api.notes(4)).map((n) => n.author_id)).toEqual([3]);
  });

  it("the monitoring officer adds a note to a completed project", async () => {
    as(3);
    const n = await api.addNote(4, "  تقرير الإغلاق مرفوع.  ");
    expect(n).toMatchObject({ project_id: 4, author_id: 3, body: "تقرير الإغلاق مرفوع." });
    expect((await api.notes(4)).length).toBe(2);
  });

  it("not on a running project (409), not by a department manager (403), not empty (422)", async () => {
    as(3);
    expect((await fails(api.addNote(1, "ملاحظة")))?.status).toBe(409);
    expect((await fails(api.addNote(4, "   ")))?.status).toBe(422);
    as(2);
    expect((await fails(api.addNote(4, "ملاحظة")))?.status).toBe(403);
  });

  it("a note is removed by its writer; a department manager can't", async () => {
    as(2);
    expect((await fails(api.deleteNote(1)))?.status).toBe(403);
    as(3);
    await api.deleteNote(1);
    expect(await api.notes(4)).toEqual([]);
  });
});
