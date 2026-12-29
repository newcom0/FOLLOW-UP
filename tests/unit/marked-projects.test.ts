import { beforeEach, describe, expect, it, vi } from "vitest";

const store = new Map<string, string>();
let refuses = false;
vi.stubGlobal("localStorage", {
  getItem: (k: string) => store.get(k) ?? null,
  setItem: (k: string, v: string) => {
    if (refuses) throw new Error("full");
    store.set(k, v);
  },
  removeItem: (k: string) => void store.delete(k),
});
let user: { id: number } | null = { id: 3 };
vi.mock("@/shared/lib/session", () => ({ getSessionUser: () => user, useSession: () => (user ? { user } : null) }));

const { flipMark, isMarked, markedFirst, parseMarks } = await import("@/shared/lib/marked-projects");

beforeEach(() => {
  store.clear();
  refuses = false;
  user = { id: 3 };
});

describe("the projects a person highlighted", () => {
  it("highlights a project, and takes it off again", () => {
    expect(isMarked(8)).toBe(false);
    flipMark(8);
    expect(isMarked(8)).toBe(true);
    flipMark(8);
    expect(isMarked(8)).toBe(false);
  });

  it("keeps each person's own, and nobody's while nobody is signed in", () => {
    flipMark(8);
    user = { id: 4 };
    expect(isMarked(8)).toBe(false);
    user = null;
    flipMark(9);
    expect(isMarked(9)).toBe(false);
    user = { id: 3 };
    expect(isMarked(8)).toBe(true);
  });

  it("still highlights in a browser that refuses to save", () => {
    refuses = true;
    flipMark(8);
    expect(isMarked(8)).toBe(true);
  });

  it("reads only numbers of projects from what was saved", () => {
    expect(parseMarks(null)).toEqual([]);
    expect(parseMarks("not json")).toEqual([]);
    expect(parseMarks('{"a":1}')).toEqual([]);
    expect(parseMarks('[8, 8, "9", -1, 2.5, null, 4]')).toEqual([8, 4]);
  });

  it("puts them first, and both groups keep their order", () => {
    const list = [1, 2, 3, 4].map((id) => ({ id }));
    expect(markedFirst(list, [4, 2]).map((p) => p.id)).toEqual([2, 4, 1, 3]);
    expect(markedFirst(list, [])).toBe(list);
  });
});
