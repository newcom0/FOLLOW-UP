// The dashboard and the reports. Pages call `reportsApi`; the .env switch decides if it is the real server or the
// demo backend (./mock.ts). Both follow `ReportsApi`.
import { http, lazyApi } from "@/shared/api";
import type { ArchiveInput, ArchivedReport, Overview } from "./types";

export interface ReportsApi {
  /** Every number of the dashboard and the reports, over the projects this person may see. */
  overview(): Promise<Overview>;
  /** The reports archive, the newest report date first (`GET /reports/archive`). */
  archive(): Promise<ArchivedReport[]>;
  /** Adds a PDF to the archive (`POST /reports/archive`, multipart: title, report_date, file). */
  addToArchive(input: ArchiveInput, onProgress?: (ratio: number) => void): Promise<ArchivedReport>;
  /** Deletes one: it moves to the deleted reports for 30 days. Whoever added it, or the CEO (`DELETE /reports/archive/:id`). */
  removeFromArchive(id: number): Promise<void>;
  /** The deleted reports this person may restore (their own; the CEO: all), deleted last first (`GET /reports/archive/deleted`). */
  deletedReports(): Promise<ArchivedReport[]>;
  /** Puts a deleted report back in the archive (`POST /reports/archive/:id/restore`). */
  restoreReport(id: number): Promise<ArchivedReport>;
}

const data = <T>(p: Promise<{ data: T }>) => p.then((r) => r.data);

export const reportsHttp: ReportsApi = {
  overview: () => data(http.get<Overview>("/reports/overview")),
  archive: () => data(http.get<ArchivedReport[]>("/reports/archive")),
  addToArchive: ({ title, report_date, file }, onProgress) => {
    const form = new FormData();
    form.append("title", title);
    form.append("report_date", report_date);
    form.append("file", file);
    return data(http.post<ArchivedReport>("/reports/archive", form, { onUploadProgress: (e) => onProgress?.(e.total ? e.loaded / e.total : 0) }));
  },
  removeFromArchive: (id) => data(http.delete<void>(`/reports/archive/${id}`)),
  deletedReports: () => data(http.get<ArchivedReport[]>("/reports/archive/deleted")),
  restoreReport: (id) => data(http.post<ArchivedReport>(`/reports/archive/${id}/restore`)),
};

// Written out in full on purpose (see shared/api/demo.ts): the real build drops the demo backend.
export const reportsApi: ReportsApi =
  process.env.NEXT_PUBLIC_USE_MOCK === "true" ? lazyApi(() => import("./mock").then((m) => m.reportsMock)) : reportsHttp;
