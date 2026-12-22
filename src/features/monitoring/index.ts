// The monitoring feature's front door (the monitoring officer's notes and the CEO's inbox): others import only from here.
import { RequestsPage as RequestsPageBoard } from "./pages/requests-page";
import { MonitoringPage as MonitoringPageBoard } from "./pages/monitoring-page";
import { byDesign } from "@/shared/lib/design";
import { CeoInboxPage as CeoInboxPageBoard } from "./pages/ceo-inbox-page";
export { monitoringApi, type MonitoringApi } from "./api";
export const CeoInboxPage = /*#__PURE__*/ byDesign(CeoInboxPageBoard, () => import("./planets/ceo-inbox-page").then((m) => m.CeoInboxPage));
export const MonitoringPage = /*#__PURE__*/ byDesign(MonitoringPageBoard, () => import("./planets/monitoring-page").then((m) => m.MonitoringPage));
export { RequestTrackingPage } from "./pages/request-tracking-page";
export { ReportBuilderPage } from "./pages/report-builder-page";
export const RequestsPage = /*#__PURE__*/ byDesign(RequestsPageBoard, () => import("./planets/requests-page").then((m) => m.RequestsPage));
export type * from "./types";
