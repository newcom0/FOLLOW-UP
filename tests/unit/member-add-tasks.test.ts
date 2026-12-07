// Anyone working in a project adds tasks (the client, 7 December 2026: "any employee in a project can create a task and
// add people who are with them in the project"). An employee gives the task, and its participants, only to people
// already in the project; the managers may still bring someone in (docs/backend.md section 4).
import { beforeEach, describe, expect, it } from "vitest";
import { canAddTasks, canBringIntoProject } from "@/features/tasks/rules";
import { ApiError } from "@/shared/api/errors";
import type { User } from "@/shared/api/types";
import { DEFAULT_STATUSES } from "@/shared/lib/statuses";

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

// The demo people: 1 CEO, 2 PM, 3 monitor, 4 team leader, 5 Sara, 6 Ali, 7 Zainab, 8 admin.
// Project 1: PM 2, members 2, 4, 5, 6, 7. Project 2: PM 2, members 2, 4, 6 (not Sara).
const as = (id: number) => {
  const user = getDb().users.find((u) => u.id === id)!;
  store.set("p3.session", JSON.stringify({ token: `demo-${id}`, user }));
};
const fails = (p: Promise<unknown>) => p.then(() => null, (e: ApiError) => e);
const project1 = () => getDb().projects.find((p) => p.id === 1)!;
const told = (userId: number, taskId: number) => getDb().notifications.some((n) => n.user_id === userId && n.kind === "task_assigned" && n.task_id === taskId);

beforeEach(() => {
  store.clear();
  setDbForTests(seed());
});

describe("the rules", () => {
  const p = { pm_id: 2, member_ids: [2, 5], statuses: DEFAULT_STATUSES };
  const u = (id: number, role: User["role"]): User => ({ id, role, name: "", email: "", title: "", active: true });
  it("adding: the managers, and every member of the project; not someone outside it, not the system admin", () => {
    expect(canAddTasks(u(5, "employee"), p)).toBe(true);
    expect(canAddTasks(u(6, "employee"), p)).toBe(false);
    expect(canAddTasks(u(2, "pm"), p)).toBe(true);
    expect(canAddTasks(u(3, "monitor"), p)).toBe(true);
    expect(canAddTasks(u(8, "admin"), { ...p, member_ids: [2, 5, 8] })).toBe(false);
  });
  it("bringing someone into the project through a task: the managers only", () => {
    expect(canBringIntoProject(u(5, "employee"), p)).toBe(false);
    expect(canBringIntoProject(u(2, "pm"), p)).toBe(true);
    expect(canBringIntoProject(u(1, "ceo"), p)).toBe(true);
  });
});

describe("an employee adds a task", () => {
  it("Sara gives one to Ali with Zainab: both are told, and the task is hers as the maker", async () => {
    as(5);
    const t = await api.createTask(1, { title: "مراجعة نصوص صفحة الدفع", priority: "medium", assignee_id: 6, helper_ids: [7] });
    expect(t).toMatchObject({ created_by: 5, assignee_id: 6, helper_ids: [7] });
    expect(told(6, t.id) && told(7, t.id)).toBe(true);
  });

  it("only people already in the project: someone outside, as the main person or a participant, is refused (422)", async () => {
    as(5);
    const before = [...project1().member_ids];
    const field = async (p: Promise<unknown>) => Object.keys((await fails(p))?.errors ?? {});
    expect(await field(api.createTask(1, { title: "x", priority: "low", assignee_id: 3 }))).toEqual(["assignee_id"]);
    expect(await field(api.createTask(1, { title: "x", priority: "low", assignee_id: 6, helper_ids: [3] }))).toEqual(["helper_ids"]);
    expect(project1().member_ids).toEqual(before);
  });

  it("not in a project they don't work in; the system admin never", async () => {
    as(5);
    expect([403, 404]).toContain((await fails(api.createTask(2, { title: "x", priority: "low" })))?.status);
    as(8);
    expect([403, 404]).toContain((await fails(api.createTask(1, { title: "x", priority: "low" })))?.status);
  });

  it("the PM still brings someone new in through a task", async () => {
    as(2);
    await api.createTask(1, { title: "x", priority: "low", assignee_id: 3 });
    expect(project1().member_ids).toContain(3);
  });
});
