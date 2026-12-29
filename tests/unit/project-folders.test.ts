import { beforeEach, describe, expect, it, vi } from "vitest";

const store = new Map<string, string>();
vi.stubGlobal("localStorage", { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => void store.set(k, v), removeItem: (k: string) => void store.delete(k) });
let user: { id: number } | null = { id: 3 };
vi.mock("@/shared/lib/session", () => ({ getSessionUser: () => user, useSession: () => (user ? { user } : null) }));

const { foldersNow, foldersOf, nameTaken, parseFolders, putInFolder, removeFolder, saveFolder, setFolders } = await import("@/features/projects/folders");
const homes = (project: number) => foldersOf(foldersNow(), project).map((f) => f.name);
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

  it("a project may be in several folders: a new one never empties the others", () => {
    saveFolder({ name: "a", projects: [1, 2] });
    saveFolder({ name: "b", projects: [3] });
    saveFolder({ name: "all", projects: [1, 2, 3] });
    expect(inside()).toEqual({ a: [1, 2], b: [3], all: [1, 2, 3] });
    expect(homes(2)).toEqual(["a", "all"]);
    putInFolder(3, 1);
    putInFolder(3, 1);
    expect(inside()).toEqual({ a: [1, 2, 3], b: [3], all: [1, 2, 3] });
  });

  it("puts a project in exactly the folders chosen for it", () => {
    saveFolder({ name: "a", projects: [1] });
    saveFolder({ name: "b", projects: [2] });
    saveFolder({ name: "c", projects: [1, 2] });
    setFolders(1, [2, 3]);
    expect(inside()).toEqual({ a: [], b: [2, 1], c: [1, 2] });
    setFolders(1, []);
    expect(inside()).toEqual({ a: [], b: [2], c: [2] });
    expect(homes(1)).toEqual([]);
  });

  it("changes a folder in its place, and deleting it leaves its projects in none", () => {
    saveFolder({ name: "a", projects: [1] });
    saveFolder({ name: "b", projects: [2] });
    saveFolder({ id: 1, name: "first", projects: [2] });
    expect(inside()).toEqual({ first: [2], b: [2] });
    expect(foldersNow().map((f) => f.id)).toEqual([1, 2]);
    removeFolder(1);
    expect(homes(2)).toEqual(["b"]);
    removeFolder(2);
    expect(homes(2)).toEqual([]);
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
      { id: 3, name: "b", projects: [5, 6] },
      { id: 4, name: "c", projects: [] },
    ]);
  });
});
