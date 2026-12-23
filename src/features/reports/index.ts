// The reports feature's front door (the dashboard and the reports): other parts of the app import only from here.
import { byDesign } from "@/shared/lib/design";
import { DashboardPage as DashboardPageBoard } from "./pages/dashboard-page";
export { reportsApi, type ReportsApi } from "./api";
export const DashboardPage = /*#__PURE__*/ byDesign(DashboardPageBoard, () => import("./planets/dashboard-page").then((m) => m.DashboardPage), { nodes: "planets" });
export { ReportsPage } from "./pages/reports-page";
export type * from "./types";
