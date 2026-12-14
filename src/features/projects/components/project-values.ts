import type { Priority } from "@/shared/api/types";
import type { Project, ProjectState } from "../types";

/** What the project form holds while someone types (everything as text, like the inputs). */
export interface ProjectValues {
  name: string;
  name_en: string;
  description: string;
  pm_id: string;
  start: string;
  /** The tick box next to the expected end (14 December 2026): off = the project has no deadline. */
  has_end: boolean;
  end: string;
  priority: Priority;
  uses_sprints: boolean;
  state: ProjectState;
  /** The «تجريبي» tick box (the monitor and the CEO only). */
  trial: boolean;
}

/** The deadline as it is saved: none ("") while the box is unticked. */
export const endOf = (v: Pick<ProjectValues, "has_end" | "end">) => (v.has_end ? v.end : "");

export const valuesOf = (p?: Project, pmId?: number): ProjectValues => ({
  name: p?.name ?? "",
  name_en: p?.name_en ?? "",
  description: p?.description ?? "",
  pm_id: String(p?.pm_id ?? pmId ?? ""),
  start: p?.start ?? "",
  has_end: !!p?.end,
  end: p?.end ?? "",
  priority: p?.priority ?? "medium",
  uses_sprints: p?.uses_sprints ?? false,
  state: p?.state ?? "planned",
  trial: !!p?.trial,
});
