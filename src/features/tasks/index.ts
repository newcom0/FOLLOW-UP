// The tasks feature's front door: other parts of the app import only from here.
import { byDesign } from "@/shared/lib/design";
import { MyTasksPage as MyTasksPageBoard } from "./pages/my-tasks-page";
export { tasksApi, type TasksApi } from "./api";
export { BoardPage } from "./pages/board-page";
export { ProjectOrbitStage } from "./components/project-orbit-stage";
export const MyTasksPage = /*#__PURE__*/ byDesign(MyTasksPageBoard, () => import("./planets/my-tasks-page").then((m) => m.MyTasksPage), { nodes: "planets" });
export { TaskPage } from "./pages/task-page";
export { canApprove, canCancelTask, canComment, canEditTask, canManageTasks, canMoveTask, LIMITS, planMove, statusOf, type MovePlan } from "./rules";
export type * from "./types";
