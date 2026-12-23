// The real server's archived report (Swagger, 21 December 2026) in the page's shape.
import { describe, expect, it } from "vitest";
import { fromServerReport } from "@/features/reports/archive-shape";

const API = "https://api.example.test/api/v1";

describe("an archived report from the server", () => {
  it("the server's period, flat file fields and author become the page's date, file and uploader", () => {
    const r = fromServerReport(
      { id: 7, title: "تقرير الشهر", period_from: "2026-11-01", period_to: "2026-11-30", file_name: "month.pdf", size_bytes: 2048, url: "https://files.example.test/s/abc", author_id: 3, created_at: "2026-12-01T09:00:00Z", deleted_at: null },
      API,
    );
    expect(r).toEqual({ id: 7, title: "تقرير الشهر", report_date: "2026-11-30", file: { name: "month.pdf", size: 2048, url: "https://files.example.test/s/abc" }, uploaded_by: 3, created_at: "2026-12-01T09:00:00Z", deleted_at: null, deleted_by: null });
  });

  it("no signed link: the download address; no period: the day it was added", () => {
    const r = fromServerReport({ id: 9, title: "ملخص", author_id: 2, created_at: "2026-12-20T10:00:00Z" }, API);
    expect(r.report_date).toBe("2026-12-20");
    expect(r.file).toEqual({ name: "ملخص.pdf", size: 0, url: `${API}/reports/archive/9/download` });
  });

  it("an Excel report without a file name takes its ending from the server's format", () => {
    expect(fromServerReport({ id: 10, title: "أرقام", format: "xlsx", author_id: 3, created_at: "2026-12-23T10:00:00Z" }, API).file.name).toBe("أرقام.xlsx");
  });

  it("a record already in the page's shape passes through", () => {
    const page = { id: 1, title: "أ", report_date: "2026-12-10", file: { name: "a.pdf", size: 5, url: "u" }, uploaded_by: 3, created_at: "2026-12-11T08:00:00Z", deleted_at: "2026-12-12T08:00:00Z", deleted_by: 3 };
    expect(fromServerReport(page, API)).toEqual(page);
  });
});
