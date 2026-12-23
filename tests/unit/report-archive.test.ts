// The reports archive (TSK-1178): its rules, and the demo backend as different people (the rules the real server keeps).
import { beforeEach, describe, expect, it } from "vitest";
import { DELETED_REPORT_DAYS, canAddArchivedReport, canRemoveArchivedReport, canRestoreArchivedReport, daysLeft, isPdf, purgeAt, reportDateProblem } from "@/features/reports/rules";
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

  it("a deleted report waits 30 days; the days left round up, and whoever may delete it may restore it", () => {
    expect(DELETED_REPORT_DAYS).toBe(30);
    expect(purgeAt("2026-12-01T10:00:00.000Z")).toBe("2026-12-31T10:00:00.000Z");
    expect(daysLeft("2026-12-01T10:00:00Z", "2026-12-01T10:00:00Z")).toBe(30);
    expect(daysLeft("2026-12-01T10:00:00Z", "2026-12-30T22:00:00Z")).toBe(1);
    expect(daysLeft("2026-12-01T10:00:00Z", "2027-01-05T00:00:00Z")).toBe(0);
    expect(canRestoreArchivedReport({ id: 3, role: "monitor" }, { uploaded_by: 3 })).toBe(true);
    expect(canRestoreArchivedReport({ id: 2, role: "pm" }, { uploaded_by: 3 })).toBe(false);
    expect(canRestoreArchivedReport({ id: 1, role: "ceo" }, { uploaded_by: 3 })).toBe(true);
  });
});

describe("the archive on the demo backend", () => {
  it("lists the newest report date first; an employee or the admin gets 403", async () => {
    as(4);
    const list = await api.archive();
    expect(list.length).toBe(3); // the two deleted ones aren't in it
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

  it("a report the monitoring officer adds is in the archive for her and for the CEO", async () => {
    as(3);
    const added = await api.addToArchive({ title: "تقرير المتابعة", report_date: today(), file: pdf() });
    expect((await api.archive()).some((r) => r.id === added.id)).toBe(true);
    as(1);
    expect((await api.archive()).find((r) => r.id === added.id)).toMatchObject({ uploaded_by: 3, title: "تقرير المتابعة" });
  });

  it("adding, deleting and restoring a report each write a line in the audit log", async () => {
    as(3);
    const { id } = await api.addToArchive({ title: "تقرير المتابعة", report_date: today(), file: pdf() });
    await api.removeFromArchive(id);
    await api.restoreReport(id);
    const lines = getDb().audit.slice(-3);
    expect(lines.map((e) => e.action)).toEqual(["report_archived", "report_archive_deleted", "report_archive_restored"]);
    for (const e of lines) expect(e).toMatchObject({ actor_id: 3, target: { type: "report_archive", id, label: "تقرير المتابعة" } });
  });

  it("only whoever added a report, or the CEO, deletes it; a missing one is 404", async () => {
    // Report 2 was added by the PM (2).
    as(3);
    expect((await fails(api.removeFromArchive(2)))?.status).toBe(403);
    as(2);
    await api.removeFromArchive(2);
    expect((await api.archive()).some((r) => r.id === 2)).toBe(false);
    as(1);
    await api.removeFromArchive(1); // the monitoring officer's, deleted by the CEO
    expect((await fails(api.removeFromArchive(99)))?.status).toBe(404);
    expect((await fails(api.removeFromArchive(1)))?.status).toBe(404); // already deleted
  });

  it("a deleted report goes to the deleted reports: hers to see and restore, and the CEO's; not the others'", async () => {
    as(3);
    await api.removeFromArchive(3);
    const bin = await api.deletedReports();
    // Hers: the one just deleted first, then the seeded one from 26 days ago; the one past 30 days is gone for good.
    expect(bin.map((r) => r.id)).toEqual([3, 4]);
    expect(bin[0]).toMatchObject({ deleted_by: 3 });
    expect(daysLeft(bin[0].deleted_at!)).toBe(30);
    expect(daysLeft(bin[1].deleted_at!)).toBeGreaterThanOrEqual(4);
    expect(daysLeft(bin[1].deleted_at!)).toBeLessThanOrEqual(5);
    expect(getDb().report_archive!.some((r) => r.id === 5)).toBe(false);

    // The PM sees none of hers; the CEO sees them all, and the PM can't restore hers.
    as(2);
    expect(await api.deletedReports()).toEqual([]);
    expect((await fails(api.restoreReport(3)))?.status).toBe(403);
    as(1);
    expect((await api.deletedReports()).map((r) => r.id)).toEqual([3, 4]);

    // She restores it: back in the archive, out of the deleted reports. Restoring it again is 404.
    as(3);
    const back = await api.restoreReport(3);
    expect(back).toMatchObject({ id: 3, deleted_at: null, deleted_by: null });
    expect((await api.archive()).some((r) => r.id === 3)).toBe(true);
    expect((await api.deletedReports()).map((r) => r.id)).toEqual([4]);
    expect((await fails(api.restoreReport(3)))?.status).toBe(404);
  });

  it("30 days after it was deleted, a report is deleted for good", async () => {
    as(3);
    const r = getDb().report_archive!.find((x) => x.id === 4)!;
    r.deleted_at = new Date(Date.now() - (DELETED_REPORT_DAYS * 24 + 1) * 60 * 60 * 1000).toISOString();
    expect(await api.deletedReports()).toEqual([]);
    expect(getDb().report_archive!.some((x) => x.id === 4)).toBe(false);
    expect((await fails(api.restoreReport(4)))?.status).toBe(404);
  });

  it("an employee or the admin can't see or restore deleted reports", async () => {
    for (const id of [5, 8]) {
      as(id);
      expect((await fails(api.deletedReports()))?.status).toBe(403);
      expect((await fails(api.restoreReport(4)))?.status).toBe(403);
    }
  });
});
