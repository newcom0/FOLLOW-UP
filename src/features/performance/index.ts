// The performance feature's front door: other parts of the app import only from here.
import { byDesign } from "@/shared/lib/design";
import { PerformancePage as PerformancePageBoard } from "./pages/performance-page";
export { performanceApi, type PerformanceApi } from "./api";
export { doneAt, personPerf, presetPeriods } from "./metrics";
export { PeriodPicker } from "./components/period-picker";
export { CriteriaPage } from "./pages/criteria-page";
export const PerformancePage = /*#__PURE__*/ byDesign(PerformancePageBoard, () => import("./planets/performance-page").then((m) => m.PerformancePage));
export { PersonPage } from "./pages/person-page";
export type * from "./types";
export { canSeePeoplePerf } from "./rules";
export { stepPeriod } from "./person-health";
export { PersonSummary, type TroubledTask } from "./components/person-summary";
export { ReviewDialog } from "./components/review-dialog";
export { ReviewsPanel } from "./components/reviews-panel";
export { CriteriaDetails } from "./pages/criteria-page";
