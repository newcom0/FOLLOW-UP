// The demo backend for the dashboard and the reports: the numbers come from ./compute.ts, over the projects the
// person may see (docs/backend.md, section 12). Only the demo build loads it.
import { audit } from "@/mock/audit";
import { commit, getDb } from "@/mock/db";
import { currentUser, fail, invalid, nowIso, toDataUrl, wait } from "@/mock/helpers";
import { canSeeProject } from "@/shared/lib/access";
import { today } from "@/shared/lib/utils";
import type { ReportsApi } from "./api";
import { overview } from "./compute";
import { ARCHIVE_TITLE_MAX, canAddArchivedReport, canRemoveArchivedReport, canRestoreArchivedReport, canSeeReports, extensionOf, purgeAt, reportDateProblem, reportFormat, reportMime } from "./rules";
import type { ArchivedReport } from "./types";

/** The demo's largest PDF (it keeps files in the browser's storage); the real server takes up to 50 MB. */
const DEMO_MAX_BYTES = 1024 * 1024;

const notForYou = () => fail(403, "FORBIDDEN", "أرشيف التقارير للإدارة ومديري الأقسام والمتابعة وقادة الفرق.", "The reports archive is for management, department managers, M&E and team leaders.");

/** Newest report date first; the same day: the one added last first. */
const newestFirst = (a: ArchivedReport, b: ArchivedReport) => b.report_date.localeCompare(a.report_date) || b.id - a.id;

export const reportsMock: ReportsApi = {
  async overview() {
    const user = currentUser();
    if (!canSeeReports(user)) {
      return fail(403, "FORBIDDEN", "التقارير للإدارة ومديري الأقسام والمتابعة وقادة الفرق.", "Reports are for management, department managers, M&E and team leaders.");
    }
    const db = getDb();
    return wait(
      overview({
        projects: db.projects.filter((p) => canSeeProject(user, p)),
        tasks: db.tasks,
        users: db.users,
        teams: db.teams,
        bugs: db.bugs,
        sprints: db.sprints,
        today: today(),
      }),
    );
  },

  async archive() {
    if (!canSeeReports(currentUser())) return notForYou();
    return wait(live().filter((r) => !r.deleted_at).sort(newestFirst));
  },

  async addToArchive({ title, report_date, file }) {
    const user = currentUser();
    if (!canAddArchivedReport(user)) return notForYou();
    const name = title.trim();
    if (!name) return invalid("title", "اكتب عنوان التقرير.", "Write the report's title.");
    if (name.length > ARCHIVE_TITLE_MAX) return invalid("title", `العنوان أطول من ${ARCHIVE_TITLE_MAX} حرف.`, `The title is longer than ${ARCHIVE_TITLE_MAX} letters.`);
    const p = reportDateProblem(report_date, today());
    if (p) return invalid("report_date", p === "future" ? "تاريخ التقرير بعد اليوم." : "اختر تاريخ التقرير.", p === "future" ? "The report's date is after today." : "Choose the report's date.");
    if (!reportFormat(file)) return invalid("file", "التقارير بصيغة PDF أو Excel أو Word.", "Reports are PDF, Excel or Word files.");
    if (!file.size) return invalid("file", "الملف فارغ.", "The file is empty.");
    if (file.size > DEMO_MAX_BYTES) return invalid("file", "في النسخة التجريبية: 1 م.ب على الأكثر.", "In the demo: at most 1 MB.");
    const db = getDb();
    const list = (db.report_archive ??= []);
    const report: ArchivedReport = {
      id: Math.max(0, ...list.map((r) => r.id)) + 1,
      title: name,
      report_date,
      file: { name: file.name, size: file.size, url: await toDataUrl(file, reportMime(file.name)) },
      uploaded_by: user.id,
      created_at: nowIso(),
    };
    list.push(report);
    audit(user.id, "report_archived", { type: "report_archive", id: report.id, label: report.title }, [{ field: "format", to: extensionOf(file.name) }]);
    commit();
    return wait(report);
  },

  async removeFromArchive(id) {
    const user = currentUser();
    if (!canSeeReports(user)) return notForYou();
    const report = live().find((r) => r.id === id && !r.deleted_at);
    if (!report) return notFound();
    if (!canRemoveArchivedReport(user, report)) return fail(403, "FORBIDDEN", "يحذف التقرير من رفعه أو المدير التنفيذي.", "Only whoever added it, or the CEO, removes a report.");
    // Not gone yet: it waits 30 days in the deleted reports.
    report.deleted_at = nowIso();
    report.deleted_by = user.id;
    audit(user.id, "report_archive_deleted", { type: "report_archive", id: report.id, label: report.title });
    commit();
    return wait(undefined);
  },

  async deletedReports() {
    const user = currentUser();
    if (!canSeeReports(user)) return notForYou();
    const mine = live().filter((r) => r.deleted_at && canRestoreArchivedReport(user, r));
    return wait(mine.sort((a, b) => b.deleted_at!.localeCompare(a.deleted_at!) || b.id - a.id));
  },

  async restoreReport(id) {
    const user = currentUser();
    if (!canSeeReports(user)) return notForYou();
    const report = live().find((r) => r.id === id && r.deleted_at);
    if (!report) return notFound();
    if (!canRestoreArchivedReport(user, report)) return fail(403, "FORBIDDEN", "يعيد التقرير من رفعه أو المدير التنفيذي.", "Only whoever added it, or the CEO, restores a report.");
    report.deleted_at = null;
    report.deleted_by = null;
    audit(user.id, "report_archive_restored", { type: "report_archive", id: report.id, label: report.title });
    commit();
    return wait(report);
  },
};

const notFound = () => fail(404, "NOT_FOUND", "لم يُعثر على التقرير.", "Report not found.");

/**
 * The archive after the 30-day clean-up: a report deleted 30 days ago or more is deleted for good. The real server
 * does this on a schedule (docs/backend.md, section 12.1); the demo does it whenever the archive is read.
 */
function live() {
  const db = getDb();
  const now = Date.now();
  db.report_archive = (db.report_archive ?? []).filter((r) => !r.deleted_at || Date.parse(purgeAt(r.deleted_at)) > now);
  return db.report_archive;
}
