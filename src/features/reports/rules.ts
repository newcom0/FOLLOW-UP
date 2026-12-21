// Who sees the dashboard and the reports (the brief: CEO, PM, M&E, team leaders). Employees see their own tasks
// ("My tasks"); the admin runs accounts, not projects. The same jobs as the menu items in shared/lib/access.ts.
import type { User } from "@/shared/api/types";
import { isCeo } from "@/shared/lib/access";

export const REPORT_ROLES: User["role"][] = ["ceo", "pm", "monitor", "lead"];
export const canSeeReports = (user: Pick<User, "role">) => isCeo(user) || REPORT_ROLES.includes(user.role);

/** The reports archive: who sees the reports sees it and may add a report to it. */
export const canAddArchivedReport = (user: Pick<User, "role">) => canSeeReports(user);

/** A report in the archive is removed by whoever added it, or by the CEO. */
export const canRemoveArchivedReport = (user: Pick<User, "id" | "role">, report: { uploaded_by: number }) => isCeo(user) || report.uploaded_by === user.id;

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
