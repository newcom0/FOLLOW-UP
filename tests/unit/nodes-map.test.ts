// The Nodes design's one map: which part an address is on, projects and tasks as nodes, and where its windows stand.
import { describe, expect, it } from "vitest";
import { completedNode, filterOf, findable, findNode, MANY, projectNode, showNodes, stepNode, taskHref, taskNode, taskNodes, toolsNode, trackNode, wantsDone } from "@/features/nodes-map/work";
import { hereOf, HOME_HREF, sectionOf, withQuery } from "@/features/nodes-map/place";
import { fits, type Project, type ProjectSummary } from "@/features/projects";
import type { Epic, Task } from "@/features/tasks";
import type { User } from "@/shared/api/types";
import { makeFmt } from "@/shared/lib/format";
import { placeBeside } from "@/shared/ui/dialog-anchor";

const en = makeFmt("en");
const at = (address: string) => sectionOf(hereOf(address));

describe("the part of the map an address is on", () => {
  it.each([
    [HOME_HREF, null],
    ["/chat/g-1?at=home", null],
    ["/", "projects"],
    ["/projects/3?track=2", "projects"],
    ["/projects/3/settings", "projects"],
    ["/templates", "projects"],
    ["/tasks/12", "projects"],
    ["/tasks/12?in=my-tasks", "my-tasks"],
    ["/bugs/4", "projects"],
    ["/my-tasks", "my-tasks"],
    ["/dashboard", "dashboard"],
    ["/chat/g-1", "chat"],
    ["/teams/1", "teams"],
    ["/monitoring", "monitoring"],
    ["/monitoring/requests", "monitoring"],
    ["/quick-actions", "monitoring"],
    ["/notifications", "notifications"],
    ["/?at=manage", "manage"],
    ["/admin/security", "manage"],
    ["/users", "manage"],
    ["/audit", "manage"],
    ["/advanced", "manage"],
    ["/permissions", "manage"],
  ])("%s", (address, section) => expect(at(address)).toBe(section));

  it("changes one part of the query and keeps the rest", () => {
    const here = hereOf("/teams?person=3&month=5#x");
    expect(here.path).toBe("/teams");
    expect(withQuery(here, { person: null })).toBe("/teams?month=5");
    expect(withQuery(here, { person: 4 })).toBe("/teams?person=4&month=5");
    expect(withQuery(hereOf("/teams?person=3"), { person: null })).toBe("/teams");
  });
});

const project = {
  id: 1,
  phases: [{ id: 7, name: "Build" }],
  statuses: [
    { key: "new", name: "جديدة", name_en: "New", tone: "todo" },
    { key: "stop", name: "متوقفة", name_en: "Blocked", tone: "blocked" },
    { key: "rev", name: "مراجعة", name_en: "Review", tone: "review" },
    { key: "ok", name: "مكتملة", name_en: "Done", tone: "done" },
  ],
} as unknown as Project;
const task = (id: number, more: Partial<Task> = {}): Task =>
  ({ id, code: `TSK-${id}`, project_id: 1, title: `Task ${id}`, description: "", priority: "medium", status: "new", subtasks_done: 0, subtasks_total: 0, updated_at: "2026-12-01", ...more }) as Task;
const today = "2026-12-23";
const people = new Map<number, User>([[5, { id: 5, name: "سارة علي", name_en: "Sara Ali" } as User]]);

describe("the work as nodes", () => {
  it("a project: how much is done in it, and the red point only for late or stopped work", () => {
    const base = { ...project, name: "منصة", name_en: "Platform", code: "PRJ-1", state: "active", tasks_total: 10, tasks_done: 4, tasks_late: 0, tasks_blocked: 0 } as unknown as ProjectSummary;
    const calm = projectNode(base, en, today);
    expect(calm).toMatchObject({ key: "p1", label: "Platform", href: "/projects/1", face: "40%", ring: 0.4, alert: false });
    const red = projectNode({ ...base, tasks_late: 2 }, en, today);
    expect(red.alert).toBe(true);
    expect(red.weight!).toBeGreaterThan(calm.weight!);
    expect(projectNode({ ...base, end: "2026-12-01" }, en, today)).toMatchObject({ alert: true, note: "Past its day" });
    expect(projectNode({ ...base, state: "done", tasks_late: 1 }, en, today)).toMatchObject({ look: "done", alert: false });
  });

  it("a trial project says so under its circle, once", () => {
    const trial = { ...project, name: "منصة", code: "PRJ-1", state: "active", trial: true, tasks_total: 10, tasks_done: 4, tasks_late: 2, tasks_blocked: 0 } as unknown as ProjectSummary;
    expect(projectNode(trial, en, today)).toMatchObject({ note: "Trial, 2 late", hint: "PRJ-1, 4 of 10 done" });
  });

  it("the link of another design opens the same projects", () => {
    const p = (state: string, tasks_late = 0) => ({ state, tasks_late, tasks_blocked: 0 }) as ProjectSummary;
    expect([p("active"), p("paused"), p("done", 1), p("active", 2)].map((x) => fits(x, "attention"))).toEqual([false, false, false, true]);
    expect([fits(p("done"), ""), fits(p("done"), "done"), fits(p("paused"), "paused"), fits(p("planned"), "")]).toEqual([false, true, true, true]);
  });

  it("a track: its tasks counted, grey once all are finished", () => {
    const track = { id: 3, title: "Login" } as Epic;
    expect(trackNode(project, track, [task(1), task(2, { status: "ok" })], en, today)).toMatchObject({ key: "t3", href: "/projects/1?track=3", face: "1/2", ring: 0.5, look: undefined });
    expect(trackNode(project, track, [task(2, { status: "ok" })], en, today).look).toBe("done");
    expect(trackNode(project, null, [], en, today)).toMatchObject({ key: "t0", label: "No track", href: "/projects/1?track=0", face: "0", note: "No tasks yet" });
    expect(trackNode(project, track, [task(1, { status: "stop" }), task(2)], en, today)).toMatchObject({ alert: true, note: "1 blocked", hint: "0 of 2 done" });
  });

  it("a task: late or stopped is red, a finished one never is", () => {
    expect(taskNode(project, task(1), people, en, today)).toMatchObject({ key: "k1", href: "/tasks/1?project=1", alert: false, note: "Nobody on it", hint: "TSK-1, New" });
    expect(taskNode(project, task(1, { due: "2026-12-20" }), people, en, today).alert).toBe(true);
    expect(taskNode(project, task(1, { status: "stop" }), people, en, today).alert).toBe(true);
    expect(taskNode(project, task(1, { status: "ok", due: "2026-12-01" }), people, en, today)).toMatchObject({ alert: false, look: "done" });
    expect(taskNode(project, task(1, { assignee_id: 5 }), people, en, today)).toMatchObject({ photo: true, note: "New", hint: "TSK-1, Sara Ali" });
    // Their account is not here (my own list): somebody does it all the same.
    expect(taskNode(project, task(1, { assignee_id: 9 }), people, en, today)).toMatchObject({ note: "New", face: undefined });
  });

  it("a small project stays simple; in a big one the late, blocked and waiting tasks are apart", () => {
    const few = [task(1, { due: "2026-12-01" }), task(2, { status: "stop" })];
    const many = [...few, ...Array.from({ length: MANY - 1 }, (_, i) => task(10 + i))];
    expect(showNodes(project, few, en, today)).toEqual([]);
    expect(showNodes(project, many, en, today).map((n) => [n.key, n.face, n.href, n.alert])).toEqual([
      ["show-late", "1", "/projects/1?show=late", true],
      ["show-blocked", "1", "/projects/1?show=blocked", true],
    ]);
    // The same node, so its arm stays when it is opened.
    expect(filterOf(hereOf("/projects/1?show=late"), project, people, en, today)?.key).toBe("show-late");
    expect(filterOf(hereOf("/projects/1?show=late&assignee=5"), project, people, en, today)?.key).toBe("found");
  });

  it("only the tasks of a level are searched, not what stands beside them", () => {
    const nodes = [...taskNodes(project, [task(1, { assignee_id: 5 })], people, en, today), findNode(en, () => {})];
    expect(findable(nodes).map((x) => [x.node.key, x.words])).toEqual([["k1", ["TSK-1, Sara Ali"]]]);
  });

  it("the late ones come first, the finished ones last", () => {
    const list = [task(1, { status: "ok" }), task(2), task(3, { due: "2026-12-01" })];
    expect(taskNodes(project, list, people, en, today).map((n) => n.key)).toEqual(["k3", "k2", "k1"]);
  });

  it("a step is a box to tick, and only for who may tick it", () => {
    const step = { id: 9, task_id: 1, title: "Read", done: false, position: 1, assignee_id: 5, created_by: 1, created_at: "2026-12-01" };
    const press = () => {};
    expect(stepNode(step, false, people, en, press)).toMatchObject({ look: "todo", checked: false, press, note: "Sara Ali" });
    expect(stepNode(step, true, people, en)).toMatchObject({ look: "done", checked: true, press: undefined });
  });

  it("every level has the same place for its completed ones, with how many they are", () => {
    expect(completedNode("track", 2, "/projects/1?done=1", en)).toMatchObject({ key: "done", label: "Completed tracks", href: "/projects/1?done=1", face: "2", look: "done", keep: true, hint: "2 tracks" });
    expect(completedNode("step", 0, "/tasks/1?project=1&done=1", en)).toMatchObject({ label: "Completed sub-tasks", face: "0", hint: "None yet" });
    expect(wantsDone(hereOf("/projects/1?track=2&done=1"))).toBe(true);
    expect(wantsDone(hereOf("/projects/1?track=2"))).toBe(false);
    expect(toolsNode("Project tools", "/projects/1?open=about", ["Board", false, "files"], en)).toMatchObject({ key: "about", note: "Board, files", keep: true });
  });

  it("an address with a filter opens only the tasks it asks for", () => {
    const list = [task(1, { due: "2026-12-01", assignee_id: 5 }), task(2, { status: "stop", phase_id: 7 }), task(3, { status: "ok" }), task(4, { helper_ids: [5] })];
    const ids = (q: string) => {
      const f = filterOf(hereOf(`/projects/1?${q}`), project, people, en, today);
      return f && list.filter(f.keep).map((t) => t.id);
    };
    expect(ids("track=2")).toBeNull();
    expect(ids("show=late")).toEqual([1]);
    expect(ids("show=blocked")).toEqual([2]);
    expect(ids("show=open")).toEqual([1, 2, 4]);
    expect(ids("assignee=5")).toEqual([1, 4]);
    expect(ids("show=late&assignee=5")).toEqual([1]);
    expect(ids("phase=7")).toEqual([2]);
    expect(ids("q=tsk-3")).toEqual([3]);
    expect(filterOf(hereOf("/projects/1?show=late&assignee=5"), project, people, en, today)?.label).toBe("Late, Sara Ali");
    expect(taskHref(list[0])).toBe("/tasks/1?project=1");
  });
});

describe("a small window beside its node", () => {
  const screen = { w: 1440, h: 900 };
  const node = (x: number, y: number, r = 30) => ({ left: x - r, right: x + r, top: y - r, bottom: y + r });
  const box = { w: 500, h: 400 };
  it("stands on the side with more room, level with the node", () => {
    expect(placeBeside(node(400, 450), box, screen)).toEqual({ x: 474, y: 250 });
    expect(placeBeside(node(1000, 450), box, screen)).toEqual({ x: 426, y: 250 });
  });
  it("is never cut by the screen", () => {
    for (const x of [30, 400, 720, 1400])
      for (const y of [30, 450, 880])
        for (const over of [false, true])
          for (const size of [box, { w: 700, h: 860 }]) {
            const p = placeBeside(node(x, y), size, screen, over);
            expect(p.x).toBeGreaterThanOrEqual(10);
            expect(p.y).toBeGreaterThanOrEqual(10);
            expect(p.x + size.w).toBeLessThanOrEqual(1430);
            expect(p.y + size.h).toBeLessThanOrEqual(890);
          }
  });
  it("opened from another window it stands over the middle of it", () => {
    expect(placeBeside({ left: 100, right: 600, top: 100, bottom: 800 }, box, screen, true)).toEqual({ x: 100, y: 250 });
  });
});
