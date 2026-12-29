// The dashboard and the reports. Pages call `reportsApi`; the .env switch decides if it is the real server or the
// demo backend (./mock.ts). Both follow `ReportsApi`.
import { projectFromServer } from "@/features/projects";
import { http, lazyApi } from "@/shared/api";
import { API_URL } from "@/shared/lib/config";
import { fromServerReport, type ServerArchivedReport } from "./archive-shape";
import { extensionOf } from "./rules";
import type { ArchiveInput, ArchivedReport, Overview } from "./types";

export interface ReportsApi {
  /** Every number of the dashboard and the reports, over the projects this person may see. */
  overview(): Promise<Overview>;
  /** The reports archive, the newest report date first (`GET /reports/archive`). */
  archive(): Promise<ArchivedReport[]>;
  /** Adds a report's file (PDF, Excel or Word) to the archive (`POST /reports/archive`, multipart: title, report_date, file). */
  addToArchive(input: ArchiveInput, onProgress?: (ratio: number) => void): Promise<ArchivedReport>;
  /** Deletes one: it moves to the deleted reports for 30 days. Whoever added it, or the CEO (`DELETE /reports/archive/:id`). */
  removeFromArchive(id: number): Promise<void>;
  /** The deleted reports this person may restore (their own; the CEO: all), deleted last first (`GET /reports/archive/deleted`). */
  deletedReports(): Promise<ArchivedReport[]>;
  /** Puts a deleted report back in the archive (`POST /reports/archive/:id/restore`). */
  restoreReport(id: number): Promise<ArchivedReport>;
}

const data = <T>(p: Promise<{ data: T }>) => p.then((r) => r.data);
// The server's report records, in the page's shape (archive-shape.ts).
const one = (p: Promise<{ data: ServerArchivedReport }>) => data(p).then((r) => fromServerReport(r, API_URL));
const many = (p: Promise<{ data: ServerArchivedReport[] }>) => data(p).then((list) => list.map((r) => fromServerReport(r, API_URL)));

export const reportsHttp: ReportsApi = {
  overview: () => data(http.get<Overview>("/reports/overview")).then((o) => ({ ...o, projects: o.projects.map(projectFromServer) })),
  archive: () => many(http.get<ServerArchivedReport[]>("/reports/archive")),
  addToArchive: ({ title, report_date, file }, onProgress) => {
    const form = new FormData();
    form.append("title", title);
    form.append("report_date", report_date);
    // The server keeps a period: a one-day report is a period of that day.
    form.append("period_from", report_date);
    form.append("period_to", report_date);
    form.append("format", extensionOf(file.name));
    form.append("file", file);
    return one(http.post<ServerArchivedReport>("/reports/archive", form, { onUploadProgress: (e) => onProgress?.(e.total ? e.loaded / e.total : 0) }));
  },
  removeFromArchive: (id) => data(http.delete<void>(`/reports/archive/${id}`)),
  deletedReports: () => many(http.get<ServerArchivedReport[]>("/reports/archive/deleted")),
  restoreReport: (id) => one(http.post<ServerArchivedReport>(`/reports/archive/${id}/restore`)),
};

// Written out in full on purpose (see shared/api/demo.ts): the real build drops the demo backend.
export const reportsApi: ReportsApi =
  process.env.NEXT_PUBLIC_USE_MOCK === "true" ? lazyApi(() => import("./mock").then((m) => m.reportsMock)) : reportsHttp;
