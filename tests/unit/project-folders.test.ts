// A person's folders of projects, kept in their account (docs/backend.md section 33): against the demo backend, which has
// the server's rules, and with a copy in each browser.
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ApiError } from "@/shared/api/errors";

let store = new Map<string, string>();
globalThis.localStorage = {
  getItem: (k: string) => store.get(k) ?? null,
  setItem: (k: string, v: string) => void store.set(k, v),
  removeItem: (k: string) => void store.delete(k),
  clear: () => store.clear(),
  key: () => null,
  length: 0,
} as Storage;

vi.stubEnv("NEXT_PUBLIC_USE_MOCK", "true");
const { bringFolders, foldersNow, foldersOf, nameTaken, parseFolders, putInFolder, removeFolder, saveFolder, setFolders } = await import("@/features/projects/folders");
const { keptApi } = await import("@/features/projects/kept-api");
const { setDbForTests, getDb } = await import("@/mock/db");
const { seed } = await import("@/mock/seed");

const homes = (project: number) => foldersOf(foldersNow(), project).map((f) => f.name);
const inside = () => Object.fromEntries(foldersNow().map((f) => [f.name, [...f.projects].sort()]));
const account = () => (getDb().project_folders ?? []).map((f) => [f.user_id, f.name, [...f.project_ids].sort()]);
const as = (id: number) => store.set("p3.session", JSON.stringify({ token: `demo-${id}`, user: getDb().users.find((u) => u.id === id)! }));
/** The same account on another device: nothing in its browser yet. */
function onAnotherDevice(id: number, has: Record<string, string> = {}) {
  store = new Map(Object.entries(has));
  as(id);
}
const fails = (p: Promise<unknown>) => p.then(() => null, (e: ApiError) => e);
/** What browsers had before 31 December 2026. */
const old = (list: { id: number; name: string; projects: number[] }[]) => JSON.stringify(list);

// The demo's 1 is the CEO, who sees every project; 5 is an employee.
beforeEach(() => {
  store = new Map();
  setDbForTests(seed());
  as(1);
});

describe("a person's folders of projects", () => {
  it("makes a folder with its projects, and gives each its own number", async () => {
    const a = await saveFolder({ name: "  الشركة ", projects: [1, 2] }), b = await saveFolder({ name: "العملاء", projects: [] });
    expect(a).not.toBe(b);
    expect(inside()).toEqual({ الشركة: [1, 2], العملاء: [] });
    expect(account()).toEqual([[1, "الشركة", [1, 2]], [1, "العملاء", []]]);
  });

  it("a project may be in several folders: a new one never empties the others", async () => {
    const a = await saveFolder({ name: "a", projects: [1, 2] });
    await saveFolder({ name: "b", projects: [3] });
    await saveFolder({ name: "all", projects: [1, 2, 3] });
    expect(homes(2)).toEqual(["a", "all"]);
    await putInFolder(3, a);
    await putInFolder(3, a);
    expect(inside()).toEqual({ a: [1, 2, 3], b: [3], all: [1, 2, 3] });
  });

  it("puts a project in exactly the folders chosen for it", async () => {
    await saveFolder({ name: "a", projects: [1] });
    const b = await saveFolder({ name: "b", projects: [2] }), c = await saveFolder({ name: "c", projects: [1, 2] });
    await setFolders(1, [b, c]);
    expect(inside()).toEqual({ a: [], b: [1, 2], c: [1, 2] });
    await setFolders(1, []);
    expect(inside()).toEqual({ a: [], b: [2], c: [2] });
    expect(account().map((f) => f[2])).toEqual([[], [2], [2]]);
  });

  it("changes a folder in its place, and deleting it leaves its projects in none", async () => {
    const a = await saveFolder({ name: "a", projects: [1] }), b = await saveFolder({ name: "b", projects: [2] });
    await saveFolder({ id: a, name: "first", projects: [2] });
    expect(foldersNow().map((f) => [f.id, f.name, f.projects])).toEqual([[a, "first", [2]], [b, "b", [2]]]);
    await removeFolder(a);
    expect(homes(2)).toEqual(["b"]);
    expect(account()).toHaveLength(1);
  });

  it("knows a name that is taken, but not by the folder itself", async () => {
    const id = await saveFolder({ name: "Work", projects: [] });
    expect(nameTaken(foldersNow(), " work ")).toBe(true);
    expect(nameTaken(foldersNow(), "Work", id)).toBe(false);
  });

  it("is each person's own: nobody sees or changes another's", async () => {
    const id = await saveFolder({ name: "a", projects: [1] });
    as(5);
    await bringFolders();
    expect(foldersNow()).toEqual([]);
    expect((await fails(saveFolder({ id, name: "mine", projects: [] })))?.status).toBe(404);
    as(1);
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

describe("the same folders wherever the person signs in", () => {
  it("are there on another device, and a change there is here the next time", async () => {
    const id = await saveFolder({ name: "a", projects: [1, 2] }), first = store;
    onAnotherDevice(1);
    expect(foldersNow()).toEqual([]);
    await bringFolders();
    expect(inside()).toEqual({ a: [1, 2] });
    await saveFolder({ id, name: "renamed", projects: [2] });
    store = first;
    await bringFolders();
    expect(inside()).toEqual({ renamed: [2] });
  });

  it("the ones that were only in a browser go up once, and nothing is lost", async () => {
    await saveFolder({ name: "Clients", projects: [1] });
    // Another computer has folders from before: one with the same name, one of its own, and a project that is gone.
    onAnotherDevice(1, { "p3.project-folders.1": old([{ id: 1, name: "clients", projects: [2] }, { id: 2, name: "الشركة", projects: [3, 99999] }]) });
    await bringFolders();
    expect(inside()).toEqual({ Clients: [1, 2], الشركة: [3] });
    expect(account()).toEqual([[1, "Clients", [1, 2]], [1, "الشركة", [3]]]);
    // Only once: one deleted on the first computer does not come back from the second.
    await keptApi.deleteFolder(getDb().project_folders!.find((f) => f.name === "الشركة")!.id);
    await bringFolders();
    expect(inside()).toEqual({ Clients: [1, 2] });
  });

  it("a change made before they went up finds the right folder there", async () => {
    getDb().project_folders = [{ id: 1, user_id: 1, name: "other", project_ids: [] }];
    onAnotherDevice(1, { "p3.project-folders.1": old([{ id: 1, name: "a", projects: [1] }]) });
    await putInFolder(2, 1);
    expect(inside()).toEqual({ other: [], a: [1, 2] });
  });

  it("without a net the browser keeps its folders, and they go up later", async () => {
    onAnotherDevice(1, { "p3.project-folders.1": old([{ id: 1, name: "a", projects: [1] }]) });
    const { keptMock } = await import("@/features/projects/kept-mock"), create = keptMock.createFolder;
    keptMock.createFolder = () => Promise.reject(new ApiError(0, "", undefined, "NETWORK"));
    expect((await fails(bringFolders()))?.status).toBe(0);
    expect(inside()).toEqual({ a: [1] });
    keptMock.createFolder = create;
    await bringFolders();
    expect(account()).toEqual([[1, "a", [1]]]);
  });

  it("a project pulled onto a folder goes back when the server says no", async () => {
    const a = await saveFolder({ name: "a", projects: [1] });
    expect((await fails(putInFolder(99999, a)))?.status).toBe(404);
    expect(inside()).toEqual({ a: [1] });
  });

  it("the view-only employee has folders too, and a project hidden from someone stays in the folder on the server", async () => {
    as(9);
    await saveFolder({ name: "v", projects: [] });
    expect(account()).toEqual([[9, "v", []]]);
    as(5);
    const theirs = getDb().projects.find((p) => p.member_ids.includes(5))!.id, hidden = getDb().projects.find((p) => !p.member_ids.includes(5) && p.pm_id !== 5)!.id;
    getDb().project_folders!.push({ id: 50, user_id: 5, name: "e", project_ids: [theirs, hidden] });
    await bringFolders();
    expect(inside()).toEqual({ e: [theirs] });
    await saveFolder({ id: 50, name: "new name", projects: [theirs] });
    expect(getDb().project_folders!.find((f) => f.id === 50)!.project_ids).toEqual([theirs, hidden]);
  });
});
