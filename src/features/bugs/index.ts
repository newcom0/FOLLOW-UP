// The bug tracker's front door: other parts of the app import only from here.
import { byDesign } from "@/shared/lib/design";
import { QuickActionsPage as QuickActionsPageBoard } from "./pages/quick-actions-page";
export { bugsApi, type BugsApi } from "./api";
export { bugLateDays, isOpen } from "./rules";
export { BugPage } from "./pages/bug-page";
export { BugsPage } from "./pages/bugs-page";
export { ProjectBugsPage } from "./pages/project-bugs-page";
export { ProjectBugsButton } from "./components/project-bugs-button";
export { TaskBugs } from "./components/task-bugs";
export const QuickActionsPage = /*#__PURE__*/ byDesign(QuickActionsPageBoard, () => import("./planets/quick-actions-page").then((m) => m.QuickActionsPage));
export type * from "./types";
