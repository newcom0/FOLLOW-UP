// The right-click menu's part for tracks and tasks (Yasser, 29 December 2026: "right click on a track and change its name,
// right click on a task and change its track"), the picture of who leads a track on its circle, and a track's colour.
import { describe, expect, it, vi } from "vitest";
import { trackNode } from "@/features/nodes-map/work";
import type { Project } from "@/features/projects";
import { epicColor } from "@/features/tasks/epics";
import { remembering, seenTask, seenTrack } from "@/features/tasks/seen";
import { taskIn, trackIn } from "@/features/tasks/track-of-link";
import type { TasksApi } from "@/features/tasks/api";
import type { Epic } from "@/features/tasks/types";
import type { User } from "@/shared/api/types";
import type { Fmt } from "@/shared/lib/i18n";
import { addMenuItems, menuItemsFor } from "@/shared/lib/menu-items";

const url = (path: string) => new URL(path, "https://site.example");

describe("what an address opens", () => {
  it("a track of a project, and never 'no track'", () => {
    expect(trackIn(url("/projects/1?track=3"))).toBe(3);
    expect(trackIn(url("/projects/1?track=3&done=1"))).toBe(3);
    for (const other of ["/projects/1?track=0", "/projects/1", "/projects/1?track=x", "/projects/1/files?track=3", "/tasks/3"]) expect(trackIn(url(other))).toBeNull();
    expect(trackIn(null)).toBeNull();
  });
  it("a task", () => {
    expect(taskIn(url("/tasks/4"))).toBe(4);
    for (const other of ["/tasks", "/tasks/4/files", "/projects/4"]) expect(taskIn(url(other))).toBeNull();
    expect(taskIn(null)).toBeNull();
  });
});

describe("the menu asks the features", () => {
  it("in turn, and no longer after one is taken away", () => {
    const item = (key: string) => ({ key, label: key, icon: () => null, run: () => {} });
    const press = { el: {} as Element, at: null, project: null };
    const first = addMenuItems(() => [item("a")]);
    const second = addMenuItems(({ at }) => (at ? [] : [item("b")]));
    expect(menuItemsFor(press).map((i) => i.key)).toEqual(["a", "b"]);
    first();
    expect(menuItemsFor(press).map((i) => i.key)).toEqual(["b"]);
    second();
    expect(menuItemsFor(press)).toEqual([]);
  });
});

describe("what was loaded is remembered for the menu", () => {
  it("the newest of each, and the calls bring what they brought", async () => {
    const epics = vi.fn(async () => [{ id: 7, title: "Old" }] as Epic[]);
    const api = remembering({ epics, updateEpic: async (id: number, patch: object) => ({ id, ...patch }), tasks: async () => [{ id: 4, epic_id: 7 }], deleteEpic: "kept" } as unknown as TasksApi);
    expect(seenTrack(7)).toBeUndefined();
    expect(await api.epics(1)).toEqual([{ id: 7, title: "Old" }]);
    expect(epics).toHaveBeenCalledWith(1);
    expect(seenTrack(7)?.title).toBe("Old");
    await api.updateEpic(7, { title: "New" });
    expect(seenTrack(7)?.title).toBe("New");
    await api.tasks(1);
    expect(seenTask(4)?.epic_id).toBe(7);
    expect(api.deleteEpic).toBe("kept");
  });
});

describe("a track's circle", () => {
  const f = { lang: "en", tr: (_: string, en: string) => en, day: (d: string) => d } as unknown as Fmt;
  const project = { id: 1, statuses: [] } as unknown as Project;
  const people = new Map([[5, { id: 5, name: "سارة علي", name_en: "Sara Ali" } as User]]);
  const track = { id: 3, project_id: 1, code: "TRK-3", title: "Backend", description: "", tone: 4, owner_id: 5 } as Epic;

  it("has the picture of who leads it, says their name, and has its own colour", () => {
    const node = trackNode(project, track, [], f, "2026-12-29", people);
    expect(node.leads).toHaveLength(1);
    expect(node.hint).toContain("led by Sara Ali");
    expect(node.tone).toBe(4);
  });
  it("has both pictures of two who lead it, and says both names", () => {
    const two = new Map([...people, [4, { id: 4, name: "مصطفى جواد", name_en: "Mustafa Jawad" } as User]]);
    const node = trackNode(project, { ...track, co_owner_id: 4 }, [], f, "2026-12-29", two);
    expect(node.leads).toHaveLength(2);
    expect(node.hint).toContain("led by Sara Ali and Mustafa Jawad");
    expect(node.more).toContainEqual({ label: "Leads", value: "Sara Ali, Mustafa Jawad" });
  });
  it("has none without a lead, or outside every track", () => {
    expect(trackNode(project, { ...track, owner_id: undefined }, [], f, "2026-12-29", people).leads).toEqual([]);
    const none = trackNode(project, null, [], f, "2026-12-29", people);
    expect(none.leads).toEqual([]);
    expect(none.tone).toBeUndefined();
  });
});

it("a track's colour is one of the theme's six, and a shade where there is no theme", () => {
  expect(epicColor(2)).toMatch(/^var\(--t2, color-mix\(/);
  expect(epicColor(8)).toBe(epicColor(2));
  expect(epicColor(-1)).toBe(epicColor(5));
});
