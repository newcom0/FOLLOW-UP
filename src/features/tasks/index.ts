// The tasks feature's front door: other parts of the app import only from here.
import { byDesign } from "@/shared/lib/design";
import { MyTasksPage as MyTasksPageBoard } from "./pages/my-tasks-page";
export { tasksApi, type TasksApi } from "./api";
export { BoardPage } from "./pages/board-page";
export { ProjectOrbitStage } from "./components/project-orbit-stage";
export const MyTasksPage = /*#__PURE__*/ byDesign(MyTasksPageBoard, () => import("./planets/my-tasks-page").then((m) => m.MyTasksPage));
export { TaskDetails, TaskPage } from "./pages/task-page";
export { EpicForm } from "./components/epic-form";
export { TaskForm } from "./components/task-form";
export { StepForm } from "./components/step-form";
export { epicStats, NO_EPIC, stepsOf, tasksOf } from "./epics";
export { canAddTasks, canApprove, canCancelTask, canComment, canEditSubtasks, canEditTask, canManageEpics, canManageTasks, canMoveTask, latestFirst, LIMITS, planMove, statusOf, stepsClosed, urgentFirst, type MovePlan } from "./rules";
export type * from "./types";
export { EndSprintDialog } from "./components/end-sprint-dialog";
export { PlanBacklogDialog } from "./components/plan-backlog-dialog";
export { ProjectTimeline } from "./components/project-timeline";
export { ProjectTaskList } from "./components/project-task-list";
export { NewTaskIn } from "./components/new-task-in";
