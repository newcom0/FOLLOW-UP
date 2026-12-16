// Made by scripts/make-bridge.mjs from src/features/projects/index.ts (the website): its exports without the web
// screens. Don't edit by hand: run `npm run bridge` after the website's index.ts changes.
export { projectsApi, type ProjectsApi } from "@/features/projects/api";
export { PROJECT_STATE } from "@/features/projects/project-state";
export { countTasks, counted, groupByStatus, isCancelled, isDone, isFinished, keysOfTone, lateDays, plannedRatio, type ProjectCounts } from "@/features/projects/counts";
export { canAddClosingNotes, canChangeLeader, canChangePm, canCreateProject, canDeleteClosingNote, canEndProject, canManageProject, canRenameProject, canReopenProject } from "@/features/projects/rules";
export { canCloseSprint, currentSprint, isClosed, moveTargets, sprintNumbers, type SprintNumbers } from "@/features/projects/sprints";
export type * from "@/features/projects/types";
