// The reports archive (TSK-1178): its rules, and the demo backend as different people (the rules the real server keeps).
import { beforeEach, describe, expect, it } from "vitest";
import { canAddArchivedReport, canRemoveArchivedReport, isPdf, reportDateProblem } from "@/features/reports/rules";
import { ApiError } from "@/shared/api/errors";
import { today } from "@/shared/lib/utils";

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

const { reportsMock: api } = await import("@/features/reports/mock");
const { setDbForTests, getDb } = await import("@/mock/db");
const { seed } = await import("@/mock/seed");

// The demo people: 1 CEO, 2 PM, 3 M&E, 4 team leader, 5–7 employees, 8 admin.
const as = (id: number) => {
  const user = getDb().users.find((u) => u.id === id)!;
  store.set("p3.session", JSON.stringify({ token: `demo-${id}`, user }));
};
const fails = (p: Promise<unknown>) => p.then(() => null, (e: ApiError) => e);
const pdf = (name = "تقرير.pdf", text = "%PDF-1.4 demo") => new File([text], name, { type: "application/pdf" });

beforeEach(() => {
  store.clear();
  setDbForTests(seed());
});

describe("the archive's rules", () => {
  it("the reports' people add; whoever added a report, or the CEO, removes it", () => {
    expect(canAddArchivedReport({ role: "monitor" })).toBe(true);
    expect(canAddArchivedReport({ role: "lead" })).toBe(true);
    expect(canAddArchivedReport({ role: "employee" })).toBe(false);
    expect(canAddArchivedReport({ role: "admin" })).toBe(false);
    expect(canRemoveArchivedReport({ id: 3, role: "monitor" }, { uploaded_by: 3 })).toBe(true);
    expect(canRemoveArchivedReport({ id: 2, role: "pm" }, { uploaded_by: 3 })).toBe(false);
    expect(canRemoveArchivedReport({ id: 1, role: "ceo" }, { uploaded_by: 3 })).toBe(true);
  });

  it("PDF only, and a real date that isn't after today", () => {
    expect(isPdf({ name: "a.PDF" })).toBe(true);
    expect(isPdf({ name: "a.bin", type: "application/pdf" })).toBe(true);
    expect(isPdf({ name: "a.docx", type: "application/vnd.openxmlformats-officedocument.wordprocessingml.document" })).toBe(false);
    expect(reportDateProblem("", "2026-12-21")).toBe("missing");
    expect(reportDateProblem("21/12/2026", "2026-12-21")).toBe("invalid");
    expect(reportDateProblem("2026-12-22", "2026-12-21")).toBe("future");
    expect(reportDateProblem("2026-12-21", "2026-12-21")).toBeNull();
  });
});

describe("the archive on the demo backend", () => {
  it("lists the newest report date first; an employee or the admin gets 403", async () => {
    as(4);
    const list = await api.archive();
    expect(list.length).toBe(3);
    expect(list.map((r) => r.report_date)).toEqual([...list.map((r) => r.report_date)].sort().reverse());
    for (const id of [5, 8]) {
      as(id);
      expect((await fails(api.archive()))?.status).toBe(403);
    }
  });

  it("the monitoring officer adds a PDF with its date; a wrong title, date or file is 422 on that field", async () => {
    as(3);
    const added = await api.addToArchive({ title: "  تقرير كانون الأول  ", report_date: today(), file: pdf() });
    expect(added).toMatchObject({ title: "تقرير كانون الأول", report_date: today(), uploaded_by: 3, file: { name: "تقرير.pdf" } });
    expect(added.file.url.startsWith("data:application/pdf;base64,")).toBe(true);
    expect((await api.archive())[0].id).toBe(added.id);

    const field = async (p: Promise<unknown>) => Object.keys((await fails(p))?.errors ?? {});
    expect(await field(api.addToArchive({ title: " ", report_date: today(), file: pdf() }))).toEqual(["title"]);
    expect(await field(api.addToArchive({ title: "x", report_date: "2999-01-01", file: pdf() }))).toEqual(["report_date"]);
    expect(await field(api.addToArchive({ title: "x", report_date: today(), file: new File(["x"], "a.docx", { type: "application/msword" }) }))).toEqual(["file"]);
    expect(await field(api.addToArchive({ title: "x", report_date: today(), file: pdf("فارغ.pdf", "") }))).toEqual(["file"]);
  });

  it("only whoever added a report, or the CEO, removes it; a missing one is 404", async () => {
    // Report 2 was added by the PM (2).
    as(3);
    expect((await fails(api.removeFromArchive(2)))?.status).toBe(403);
    as(2);
    await api.removeFromArchive(2);
    expect((await api.archive()).some((r) => r.id === 2)).toBe(false);
    as(1);
    await api.removeFromArchive(1); // the monitoring officer's, removed by the CEO
    expect((await fails(api.removeFromArchive(99)))?.status).toBe(404);
  });
});
