// The performance feature's front door: other parts of the app import only from here.
import { byDesign } from "@/shared/lib/design";
import { PerformancePage as PerformancePageBoard } from "./pages/performance-page";
export { performanceApi, type PerformanceApi } from "./api";
export { doneAt, personPerf, presetPeriods } from "./metrics";
export { PeriodPicker } from "./components/period-picker";
export { CriteriaPage } from "./pages/criteria-page";
export const PerformancePage = /*#__PURE__*/ byDesign(PerformancePageBoard, () => import("./planets/performance-page").then((m) => m.PerformancePage), { nodes: "planets" });
export { PersonPage } from "./pages/person-page";
export type * from "./types";
