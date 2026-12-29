import { beforeEach, describe, expect, it, vi } from "vitest";

const store = new Map<string, string>();
vi.stubGlobal("localStorage", { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => void store.set(k, v), removeItem: (k: string) => void store.delete(k) });
let user: { id: number } | null = { id: 3 };
vi.mock("@/shared/lib/session", () => ({ getSessionUser: () => user, useSession: () => (user ? { user } : null) }));

const { folderOf, foldersNow, nameTaken, NO_FOLDER, parseFolders, putInFolder, removeFolder, saveFolder } = await import("@/features/projects/folders");
const inside = () => Object.fromEntries(foldersNow().map((f) => [f.name, [...f.projects]]));

beforeEach(() => {
  store.clear();
  user = { id: 3 };
});

describe("a person's folders of projects", () => {
  it("makes a folder with its projects, and gives each its own number", () => {
    expect(saveFolder({ name: "  الشركة ", projects: [4, 7] })).toBe(1);
    expect(saveFolder({ name: "العملاء", projects: [] })).toBe(2);
    expect(inside()).toEqual({ الشركة: [4, 7], العملاء: [] });
    removeFolder(1);
    expect(saveFolder({ name: "جديد", projects: [] })).toBe(3);
  });

  it("a project is in one folder at a time, however it was put there", () => {
    saveFolder({ name: "a", projects: [1, 2] });
    saveFolder({ name: "b", projects: [2, 3] });
    expect(inside()).toEqual({ a: [1], b: [2, 3] });
    putInFolder(3, 1);
    expect(inside()).toEqual({ a: [1, 3], b: [2] });
    putInFolder(3, 1);
    expect(inside()).toEqual({ a: [1, 3], b: [2] });
    putInFolder(3, NO_FOLDER);
    expect(inside()).toEqual({ a: [1], b: [2] });
    expect(folderOf(foldersNow(), 2)?.name).toBe("b");
    expect(folderOf(foldersNow(), 3)).toBeUndefined();
    expect(folderOf(foldersNow(), null)).toBeUndefined();
  });

  it("changes a folder in its place, and deleting it leaves its projects in none", () => {
    saveFolder({ name: "a", projects: [1] });
    saveFolder({ name: "b", projects: [2] });
    saveFolder({ id: 1, name: "first", projects: [2] });
    expect(inside()).toEqual({ first: [2], b: [] });
    expect(foldersNow().map((f) => f.id)).toEqual([1, 2]);
    removeFolder(1);
    expect(folderOf(foldersNow(), 2)).toBeUndefined();
  });

  it("knows a name that is taken, but not by the folder itself", () => {
    saveFolder({ name: "Work", projects: [] });
    expect(nameTaken(foldersNow(), " work ")).toBe(true);
    expect(nameTaken(foldersNow(), "Work", 1)).toBe(false);
  });

  it("is each person's own", () => {
    saveFolder({ name: "a", projects: [1] });
    user = { id: 4 };
    expect(foldersNow()).toEqual([]);
    user = { id: 3 };
    expect(inside()).toEqual({ a: [1] });
  });

  it("reads only what is sound from what was saved", () => {
    expect(parseFolders(null)).toEqual([]);
    expect(parseFolders("not json")).toEqual([]);
    expect(parseFolders('{"a":1}')).toEqual([]);
    expect(parseFolders(JSON.stringify([null, { id: 1, name: " a ", projects: [2, 2, "3", -1, 5] }, { id: 1, name: "again" }, { id: 2, name: " " }, { id: 3, name: "b", projects: [5, 6] }, { id: 4, name: "c" }]))).toEqual([
      { id: 1, name: "a", projects: [2, 5] },
      { id: 3, name: "b", projects: [6] },
      { id: 4, name: "c", projects: [] },
    ]);
  });
});
