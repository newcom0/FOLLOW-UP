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

/** Only PDF files go in the archive. */
export const isPdf = (file: { name: string; type?: string }) => file.type === "application/pdf" || /\.pdf$/i.test(file.name);

/** What is wrong with an archived report's date, if anything: missing, not a real day, or after today. */
export function reportDateProblem(day: string, today: string): "missing" | "invalid" | "future" | null {
  if (!day) return "missing";
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day) || Number.isNaN(Date.parse(`${day}T00:00:00Z`))) return "invalid";
  return day > today ? "future" : null;
}
