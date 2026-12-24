// The reports feature's front door (the dashboard and the reports): other parts of the app import only from here.
import { byDesign } from "@/shared/lib/design";
import { DashboardPage as DashboardPageBoard } from "./pages/dashboard-page";
export { reportsApi, type ReportsApi } from "./api";
export const DashboardPage = /*#__PURE__*/ byDesign(DashboardPageBoard, () => import("./planets/dashboard-page").then((m) => m.DashboardPage));
export { ReportsPage } from "./pages/reports-page";
export type * from "./types";
export { PeopleReport, ProjectsReport, SprintsReport } from "./components/report-views";
export { ArchivedReportView } from "./components/archived-report";
export { AddReport } from "./components/report-archive";
export { archiveTable } from "./archive-table";
export { canAddArchivedReport, canSeeReports, daysLeft, formatLabel, reportFormat } from "./rules";
export { totals } from "./compute";
