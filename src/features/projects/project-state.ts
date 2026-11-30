import type { StatusTone } from "@/shared/api/types";
import type { ProjectState } from "./types";

/**
 * How each project state is named and coloured (it borrows a task-status colour family). Completed is green, like a
 * completed task (the client, 30 November 2026: "anything that is مكتمل, put a colour on it so people can tell it's
 * done"); an active project is "in progress".
 */
export const PROJECT_STATE: Record<ProjectState, { ar: string; en: string; tone: StatusTone }> = {
  planned: { ar: "مخطط له", en: "Planned", tone: "todo" },
  active: { ar: "نشط", en: "Active", tone: "progress" },
  paused: { ar: "متوقف", en: "Paused", tone: "blocked" },
  done: { ar: "مكتمل", en: "Done", tone: "done" },
};
