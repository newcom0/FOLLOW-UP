// The view-only «موظف» (Yasser, 21 December 2026: "the old employee will be called dev, and a new one called employee:
// he can see everything but can't do anything, only chat; things just for the CEO or the system admin he can't see").
import { beforeEach, describe, expect, it } from "vitest";
import { canSeePeoplePerf } from "@/features/performance/rules";
import { canSeeReports, canAddArchivedReport } from "@/features/reports/rules";
import { ApiError } from "@/shared/api/errors";
import { canSeeProject, canSeeTeam, isViewer, navFor, ROLES, takesWork, viewerMay } from "@/shared/lib/access";

const store = new Map<string, string>();
globalThis.localStorage = {
  getItem: (k: string) => store.get(k) ?? null,
  setItem: (k: string, v: string) => void store.set(k, v),
  removeItem: (k: string) => void store.delete(k),
  clear: () => store.clear(),
  key: () => null,
  length: 0,
} as Storage;

const { chatMock } = await import("@/features/chat/mock");
const { tasksMock } = await import("@/features/tasks/mock");
const { projectsMock } = await import("@/features/projects/mock");
const { setDbForTests, getDb } = await import("@/mock/db");
const { seed, demoAccounts } = await import("@/mock/seed");

const as = (id: number) => {
  const user = getDb().users.find((u) => u.id === id)!;
  store.set("p3.session", JSON.stringify({ token: `demo-${id}`, user }));
};
const fails = (p: Promise<unknown>) => p.then(() => null, (e: ApiError) => e);
const noor = { id: 9, role: "viewer" as const, team_id: undefined };

beforeEach(() => {
  store.clear();
  setDbForTests(seed());
});

describe("the names", () => {
  it("the old employee is «مطوّر», the new view-only job is «موظف»; the demo has one", () => {
    expect(ROLES.employee).toEqual({ ar: "مطوّر", en: "Developer" });
    expect(ROLES.viewer).toEqual({ ar: "موظف", en: "Employee" });
    expect(demoAccounts().map((u) => u.role)).toContain("viewer");
    expect(isViewer(noor)).toBe(true);
  });
});

describe("what he sees", () => {
  it("every project and team, the people's performance and the reports", () => {
    expect(canSeeProject(noor, { pm_id: 2, member_ids: [5] })).toBe(true);
    expect(canSeeTeam(noor, { id: 1 })).toBe(true);
    expect(canSeePeoplePerf(noor)).toBe(true);
    expect(canSeeReports(noor)).toBe(true);
  });

  it("his menu: a department manager's pages, nothing only for the CEO or the system admin, nothing to do", () => {
    const keys = navFor("viewer").map((n) => n.key);
    expect(keys).toEqual(expect.arrayContaining(["dashboard", "projects", "chat", "announcements", "performance", "teams", "reports"]));
    for (const k of ["advanced", "inbox", "admin", "audit", "users", "my-tasks", "requests", "quick-actions", "monitoring"]) expect(keys).not.toContain(k);
  });
});

describe("he is never given work", () => {
  it("not a task's assignee (422), like the system admin", async () => {
    expect(takesWork(noor)).toBe(false);
    expect(takesWork({ role: "employee" })).toBe(true);
    as(2);
    const e = await fails(tasksMock.createTask(1, { title: "مهمة", assignee_id: 9 } as never));
    expect(e?.status).toBe(422);
    expect(e?.errors).toHaveProperty("assignee_id");
  });
});

describe("what he does: only chat", () => {
  it("the calls he may still make", () => {
    expect(viewerMay("/chats/d-1-9/messages")).toBe(true);
    expect(viewerMay("/messages/4/reactions")).toBe(true);
    expect(viewerMay("/notifications/read-all")).toBe(true);
    expect(viewerMay("/projects/1/tasks")).toBe(false);
    expect(viewerMay("/tasks/1/comments")).toBe(false);
    expect(viewerMay("/announcements")).toBe(false);
  });

  it("the demo refuses his changes (403 VIEW_ONLY) and keeps nothing of them; a chat message goes", async () => {
    as(9);
    const comments = getDb().comments.length;
    // Refused by the task's own rule (he is no member), and kept nothing.
    expect((await fails(tasksMock.addComment(1, "تعليق")))?.status).toBe(403);
    expect(getDb().comments.length).toBe(comments);
    expect((await fails(projectsMock.createProject({ name: "مشروع", code: "NEW" } as never)))?.status).toBe(403);
    // Where no other rule stops him, the view-only guard does: a change is refused with VIEW_ONLY and dropped.
    const { notificationsMock } = await import("@/features/notifications/mock");
    expect(await fails(notificationsMock.notifications())).toBeNull();
    const { commit } = await import("@/mock/db");
    getDb().projects[0].name = "اسم آخر";
    expect(() => commit()).toThrow(expect.objectContaining({ code: "VIEW_ONLY" }) as never);
    expect(getDb().projects[0].name).not.toBe("اسم آخر");
    const chat = await chatMock.startDirect(5);
    const m = await chatMock.send(chat.key, { body: "مرحباً سارة" } as never);
    expect(m.body).toBe("مرحباً سارة");
  });

  it("reads the reports archive, and has no form to add a report (the server refuses him)", () => {
    expect(canSeeReports({ role: "viewer" })).toBe(true);
    expect(canAddArchivedReport({ role: "viewer" })).toBe(false);
    expect(canAddArchivedReport({ role: "monitor" })).toBe(true);
    expect(canAddArchivedReport({ role: "ceo" })).toBe(true);
  });
});
