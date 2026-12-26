// Who sees the dashboard and the reports (the brief: CEO, PM, M&E, team leaders). Employees see their own tasks
// ("My tasks"); the admin runs accounts, not projects. The same jobs as the menu items in shared/lib/access.ts.
import type { User } from "@/shared/api/types";
import { isCeo, isViewer } from "@/shared/lib/access";

export const REPORT_ROLES: User["role"][] = ["ceo", "pm", "monitor", "lead", "viewer"];
export const canSeeReports = (user: Pick<User, "role">) => isCeo(user) || REPORT_ROLES.includes(user.role);

/** The reports archive: who sees the reports sees it and may add a report to it. */
export const canAddArchivedReport = (user: Pick<User, "role">) => canSeeReports(user) && !isViewer(user);

/** A report in the archive is removed by whoever added it, or by the CEO. */
export const canRemoveArchivedReport = (user: Pick<User, "id" | "role">, report: { uploaded_by: number }) => isCeo(user) || report.uploaded_by === user.id;

/**
 * The deleted reports (21 December 2026): a deleted report waits here this many days, and can be restored, before the
 * server deletes it for good. Whoever may delete a report sees it there and may restore it.
 */
export const DELETED_REPORT_DAYS = 30;
export const canRestoreArchivedReport = canRemoveArchivedReport;

const DAY_MS = 24 * 60 * 60 * 1000;

/** When a deleted report is deleted for good: 30 days after it was deleted. */
export const purgeAt = (deletedAt: string) => new Date(Date.parse(deletedAt) + DELETED_REPORT_DAYS * DAY_MS).toISOString();

/** Whole days left before a deleted report is gone for good (rounded up: a few hours left is still "1 day"); 0 when gone. */
export const daysLeft = (deletedAt: string, now: Date | string = new Date()) =>
  Math.max(0, Math.ceil((Date.parse(purgeAt(deletedAt)) - new Date(now).getTime()) / DAY_MS));

/** The longest title of an archived report. */
export const ARCHIVE_TITLE_MAX = 200;

/**
 * The files the archive keeps: PDF, and since 23 December 2026 Excel and Word too (Yasser: "in the monitor archive I
 * want Excel, PDF and Word"). Each kind with its name, its file extensions and the type the demo stores for each. The
 * real server takes the same extensions. Not the ones with macros (.xlsm, .docm): they can run code on whoever opens them.
 */
export const REPORT_FORMATS = {
  pdf: { label: "PDF", types: { pdf: "application/pdf" } },
  excel: { label: "Excel", types: { xlsx: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", xls: "application/vnd.ms-excel" } },
  word: { label: "Word", types: { docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document", doc: "application/msword" } },
} as const;
export type ReportFormat = keyof typeof REPORT_FORMATS;

const FORMAT_OF_EXTENSION = new Map<string, { format: ReportFormat; mime: string }>(
  (Object.keys(REPORT_FORMATS) as ReportFormat[]).flatMap((format) => Object.entries(REPORT_FORMATS[format].types).map(([ext, mime]) => [ext, { format, mime }] as const)),
);

/** A file name's ending, in small letters, without the dot ("report.PDF" → "pdf"); "" when it has none. */
export const extensionOf = (name: string) => /\.([a-z0-9]+)$/i.exec(name)?.[1].toLowerCase() ?? "";

/** What kind of report a file is, by its name's ending (as the server decides it), or null when the archive doesn't keep it. */
export const reportFormat = (file: { name: string }): ReportFormat | null => FORMAT_OF_EXTENSION.get(extensionOf(file.name))?.format ?? null;

/** The kind's name as people read it: "PDF", "Excel", "Word"; another file's ending in capitals ("CSV"). */
export function formatLabel(file: { name: string }) {
  const format = reportFormat(file);
  return format ? REPORT_FORMATS[format].label : extensionOf(file.name).toUpperCase() || "-";
}

/** The type stored for a report's file. */
export const reportMime = (name: string) => FORMAT_OF_EXTENSION.get(extensionOf(name))?.mime ?? "application/octet-stream";

/** The accept list for the file picker: ".pdf,.xlsx,.xls,.docx,.doc". */
export const REPORT_ACCEPT = [...FORMAT_OF_EXTENSION.keys()].map((ext) => `.${ext}`).join(",");

/** A browser can show a PDF (it opens in a window of the site); an Excel or Word file it can only download. */
export const opensInBrowser = (file: { name: string }) => !["excel", "word"].includes(reportFormat(file) ?? "");

/**
 * The address that always downloads a report. The server shows a PDF in the browser unless the address ends with
 * `download=1` (internal/reports/archive.go), so without it "Download" would leave the site for the PDF. The demo's
 * "data:" links are downloaded by the link itself.
 */
export function downloadHref(url: string) {
  if (!/^https?:/i.test(url)) return url;
  const to = new URL(url);
  to.searchParams.set("download", "1");
  return to.toString();
}

/** What is wrong with an archived report's date, if anything: missing, not a real day, or after today. */
export function reportDateProblem(day: string, today: string): "missing" | "invalid" | "future" | null {
  if (!day) return "missing";
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day) || Number.isNaN(Date.parse(`${day}T00:00:00Z`))) return "invalid";
  return day > today ? "future" : null;
}
