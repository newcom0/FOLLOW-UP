// The demo backend for the dashboard and the reports: the numbers come from ./compute.ts, over the projects the
// person may see (docs/backend.md, section 12). Only the demo build loads it.
import { getDb } from "@/mock/db";
import { currentUser, fail, invalid, nowIso, toDataUrl, wait } from "@/mock/helpers";
import { canSeeProject } from "@/shared/lib/access";
import { today } from "@/shared/lib/utils";
import type { ReportsApi } from "./api";
import { overview } from "./compute";
import { ARCHIVE_TITLE_MAX, canAddArchivedReport, canRemoveArchivedReport, canSeeReports, isPdf, reportDateProblem } from "./rules";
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
    return wait([...(getDb().report_archive ?? [])].sort(newestFirst));
  },

  async addToArchive({ title, report_date, file }) {
    const user = currentUser();
    if (!canAddArchivedReport(user)) return notForYou();
    const name = title.trim();
    if (!name) return invalid("title", "اكتب عنوان التقرير.", "Write the report's title.");
    if (name.length > ARCHIVE_TITLE_MAX) return invalid("title", `العنوان أطول من ${ARCHIVE_TITLE_MAX} حرف.`, `The title is longer than ${ARCHIVE_TITLE_MAX} letters.`);
    const p = reportDateProblem(report_date, today());
    if (p) return invalid("report_date", p === "future" ? "تاريخ التقرير بعد اليوم." : "اختر تاريخ التقرير.", p === "future" ? "The report's date is after today." : "Choose the report's date.");
    if (!isPdf(file)) return invalid("file", "التقارير بصيغة PDF فقط.", "Reports are PDF files only.");
    if (!file.size) return invalid("file", "الملف فارغ.", "The file is empty.");
    if (file.size > DEMO_MAX_BYTES) return invalid("file", "في النسخة التجريبية: 1 م.ب على الأكثر.", "In the demo: at most 1 MB.");
    const db = getDb();
    const list = (db.report_archive ??= []);
    const report: ArchivedReport = {
      id: Math.max(0, ...list.map((r) => r.id)) + 1,
      title: name,
      report_date,
      file: { name: file.name, size: file.size, url: await toDataUrl(file, "application/pdf") },
      uploaded_by: user.id,
      created_at: nowIso(),
    };
    list.push(report);
    return wait(report);
  },

  async removeFromArchive(id) {
    const user = currentUser();
    if (!canSeeReports(user)) return notForYou();
    const db = getDb();
    const report = db.report_archive?.find((r) => r.id === id);
    if (!report) return fail(404, "NOT_FOUND", "لم يُعثر على التقرير.", "Report not found.");
    if (!canRemoveArchivedReport(user, report)) return fail(403, "FORBIDDEN", "يحذف التقرير من رفعه أو المدير التنفيذي.", "Only whoever added it, or the CEO, removes a report.");
    db.report_archive = db.report_archive!.filter((r) => r.id !== id);
    return wait(undefined);
  },
};
