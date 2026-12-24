import type { ArchivedReport } from "./types";

/**
 * One archived report as the real server sends it (followapi Swagger, 21 December 2026): the date as a period, the file
 * as flat fields, and the writer as `author_id`. The page keeps its own shape (types.ts), so this turns one into the
 * other; a server that already sends the page's shape passes through unchanged.
 */
export interface ServerArchivedReport {
  id: number;
  title: string;
  report_date?: string;
  period_from?: string | null;
  period_to?: string | null;
  file?: { name: string; size: number; url: string };
  file_name?: string | null;
  /** The file's extension ("pdf", "xlsx"…). */
  format?: string | null;
  size_bytes?: number | null;
  url?: string | null;
  uploaded_by?: number;
  author_id?: number;
  created_at: string;
  deleted_at?: string | null;
  deleted_by?: number | null;
}

/** `apiUrl`: the server's address, for the download link when the record has no signed `url`. */
export function fromServerReport(r: ServerArchivedReport, apiUrl: string): ArchivedReport {
  return {
    id: r.id,
    title: r.title,
    // The day the report is about: its own date, else the end of its period, else the day it was added.
    report_date: (r.report_date ?? r.period_to ?? r.period_from ?? r.created_at).slice(0, 10),
    file: r.file ?? {
      name: r.file_name || `${r.title}.${r.format || "pdf"}`,
      size: r.size_bytes ?? 0,
      url: r.url || `${apiUrl}/reports/archive/${r.id}/download`,
    },
    uploaded_by: r.uploaded_by ?? r.author_id ?? 0,
    created_at: r.created_at,
    deleted_at: r.deleted_at ?? null,
    deleted_by: r.deleted_by ?? null,
  };
}
