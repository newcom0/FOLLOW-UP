// Made by scripts/make-bridge.mjs from src/features/tasks/index.ts (the website): its exports without the web
// screens. Don't edit by hand: run `npm run bridge` after the website's index.ts changes.
export { tasksApi, type TasksApi } from "@/features/tasks/api";
export { canApprove, canCancelTask, canComment, canEditTask, canManageTasks, canMoveTask, LIMITS, planMove, statusOf, type MovePlan } from "@/features/tasks/rules";
export type * from "@/features/tasks/types";
