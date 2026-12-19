// File attachments on the demo backend, as different people: the same rules the real backend must keep.
import { beforeEach, describe, expect, it } from "vitest";
import { fileProblem, MAX_FILE_BYTES, sizeText } from "@/features/attachments/rules";
import { ApiError } from "@/shared/api/errors";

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

const { attachmentsMock: api } = await import("@/features/attachments/mock");
const { setDbForTests, getDb } = await import("@/mock/db");
const { seed } = await import("@/mock/seed");
// Loaded here, not inside a test: loading it takes seconds on a busy machine, and a test has 5 (it timed out in the
// clean copies of 17 December 2026).
const { monitoringMock: notes } = await import("@/features/monitoring/mock");

// The demo people: 1 CEO, 2 PM, 3 M&E, 4 team leader, 5–7 employees, 8 admin.
const as = (id: number) => {
  const user = getDb().users.find((u) => u.id === id)!;
  store.set("p3.session", JSON.stringify({ token: `demo-${id}`, user }));
};
const fails = (p: Promise<unknown>) => p.then(() => null, (e: ApiError) => e);
const task = (code: string) => ({ type: "task" as const, id: getDb().tasks.find((t) => t.code === code)!.id });
const file = (name: string, text = "نص تجريبي") => new File([text], name, { type: "text/plain" });

beforeEach(() => {
  store.clear();
  setDbForTests(seed());
});

describe("the file rules", () => {
  it("allows the listed types and sizes only; never SVG or HTML", () => {
    expect(fileProblem({ name: "خطة.PDF", size: 100 })).toBeNull();
    expect(fileProblem({ name: "README.md", size: 100 })).toBeNull(); // Markdown: plain text, like .txt
    expect(fileProblem({ name: "logo.svg", size: 100 })).toBe("type");
    expect(fileProblem({ name: "page.html", size: 100 })).toBe("type");
    expect(fileProblem({ name: "no-extension", size: 100 })).toBe("type");
    expect(fileProblem({ name: "a.txt", size: 0 })).toBe("empty");
    expect(fileProblem({ name: "a.zip", size: MAX_FILE_BYTES + 1 })).toBe("size");
    expect(fileProblem({ name: "session.jam", size: 100 })).toBeNull(); // the client, 8 December 2026
    expect(fileProblem({ name: "big.zip", size: 40 * 1024 * 1024 })).toBeNull(); // 50 MB now, not 10
    expect(MAX_FILE_BYTES).toBe(50 * 1024 * 1024);
  });

  it("writes sizes short", () => {
    expect(sizeText(900, "en")).toBe("900 B");
    expect(sizeText(320 * 1024, "en")).toBe("320 KB");
    expect(sizeText(1.5 * 1024 * 1024, "en")).toBe("1.5 MB");
    expect(sizeText(10 * 1024 * 1024, "en")).toBe("10 MB");
  });
});

describe("reading", () => {
  it("members see a task's files; someone who can't see the project gets 404", async () => {
    as(5);
    expect((await api.list(task("TSK-118"))).map((a) => a.name)).toEqual(["متطلبات-شاشة-الدخول.txt"]);
    expect((await fails(api.list(task("TSK-201"))))?.status).toBe(404); // project 2: Sara isn't in it
  });
});

describe("adding", () => {
  it("a member attaches a file; it is in the list and the task's history", async () => {
    as(5);
    const a = await api.upload(task("TSK-109"), file("ملاحظات.txt"));
    expect(a).toMatchObject({ name: "ملاحظات.txt", mime: "text/plain", uploaded_by: 5 });
    expect(a.url.startsWith("data:text/plain;base64,")).toBe(true);
    const last = getDb().events.at(-1)!;
    expect(last).toMatchObject({ kind: "attachment_added", to: "ملاحظات.txt", actor_id: 5 });
  });

  it("refuses a type that isn't allowed, an empty file, and a file over the demo's 1 MB (422 on file)", async () => {
    as(5);
    expect((await fails(api.upload(task("TSK-109"), file("x.svg"))))?.errors).toHaveProperty("file");
    expect((await fails(api.upload(task("TSK-109"), file("x.txt", ""))))?.errors).toHaveProperty("file");
    expect((await fails(api.upload(task("TSK-109"), file("big.txt", "x".repeat(1024 * 1024 + 1)))))?.errors).toHaveProperty("file");
  });

  it("the system admin can't attach files to project work (403)", async () => {
    as(8);
    expect((await fails(api.upload(task("TSK-109"), file("a.txt"))))?.status).toBe(403);
  });
});

describe("removing", () => {
  it("the person who added it may remove it; another member may not; the PM may remove any", async () => {
    as(5);
    const mine = await api.upload(task("TSK-109"), file("a.txt"));
    as(6);
    expect((await fails(api.remove(mine.id)))?.status).toBe(403);
    as(5);
    await api.remove(mine.id);
    expect(getDb().events.at(-1)).toMatchObject({ kind: "attachment_removed", from: "a.txt" });
    as(2); // the PM removes a file someone else added
    const theirs = getDb().attachments[0];
    await api.remove(theirs.id);
    expect(getDb().attachments.some((a) => a.id === theirs.id)).toBe(false);
  });

  it("a project's file goes into the project's history", async () => {
    as(2);
    await api.upload({ type: "project", id: 1 }, file("محضر-اجتماع.txt"));
    expect(getDb().project_events.at(-1)).toMatchObject({ kind: "attachment_added", to: "محضر-اجتماع.txt" });
  });
});

// 14 December 2026 (Yasser): "when a monitor sends a request to the CEO she should be able to add a file with it".
describe("files on monitoring notes and requests", () => {
  it("the monitoring officer's own request carries her file to the CEO; others can't see or add", async () => {
    as(3);
    const req = await notes.create({ kind: "request", subject: "ميزانية", title: "طلب ميزانية", body: "مرفق الجدول", about: { type: "general" }, send: true });
    const owner = { type: "note" as const, id: req.id };
    await api.upload(owner, file("الجدول.csv", "a,b"));
    as(1);
    expect((await api.list(owner)).map((a) => a.name)).toEqual(["الجدول.csv"]);
    as(5);
    expect((await fails(api.list(owner)))?.status).toBe(404);
    expect((await fails(api.upload(owner, file("x.txt"))))?.status).toBe(404);
  });

  it("an employee's request: his file goes with it; what the monitoring officer adds when sending it on is for the CEO", async () => {
    as(5);
    const req = await notes.create({ kind: "request", subject: "إجازة", title: "طلب إجازة", body: "أسبوع", about: { type: "general" }, send: true });
    const owner = { type: "note" as const, id: req.id };
    await api.upload(owner, file("طبي.pdf"));
    as(3);
    await notes.forwardRequest(req.id, "أوافق");
    await api.upload(owner, file("رأيي.txt"));
    as(1);
    expect((await api.list(owner)).map((a) => a.name)).toEqual(["طبي.pdf", "رأيي.txt"]);
    as(5);
    expect((await api.list(owner)).map((a) => a.name)).toEqual(["طبي.pdf"]);
    as(1);
    expect((await fails(api.upload(owner, file("ceo.txt"))))?.status ?? 0).toBe(0); // the CEO may add to a request too
    as(6);
    expect((await fails(api.list(owner)))?.status).toBe(404);
  });
});

describe("files on task comments (19 December 2026)", () => {
  it("only the comment's writer adds them; who sees the task sees them; at most 10; deleting the comment takes them", async () => {
    const { tasksMock: tasks } = await import("@/features/tasks/mock");
    const { id: taskId } = task("TSK-109");
    as(5);
    const c = await tasks.addComment(taskId, "📎");
    const owner = { type: "comment" as const, id: c.id };
    const pic = await api.upload(owner, new File(["png"], "لقطة.png", { type: "image/png" }));
    expect(pic).toMatchObject({ owner_type: "comment", owner_id: c.id, mime: "image/png" });
    // Not in the task's history: the comment is.
    expect(getDb().events.some((e) => e.task_id === taskId && e.kind === "attachment_added" && e.to === "لقطة.png")).toBe(false);
    // Someone else on the project sees it, but can't add to another person's comment.
    as(2);
    expect(await api.list(owner)).toHaveLength(1);
    expect((await fails(api.upload(owner, file("ملاحظة.txt"))))?.status).toBe(403);
    // Someone who can't see the project: 404, like any file (project 2: Sara isn't in it).
    const other = await tasks.addComment(task("TSK-201").id, "صورة الشاشة");
    as(5);
    expect((await fails(api.list({ type: "comment", id: other.id })))?.status).toBe(404);
    // At most 10.
    as(5);
    for (let i = 2; i <= 10; i++) await api.upload(owner, file(`ملف-${i}.txt`));
    expect((await fails(api.upload(owner, file("ملف-11.txt"))))?.status).toBe(422);
    // Deleting the comment deletes its files.
    await tasks.deleteComment(c.id);
    expect(getDb().attachments.filter((a) => a.owner_type === "comment" && a.owner_id === c.id)).toHaveLength(0);
  });
});
