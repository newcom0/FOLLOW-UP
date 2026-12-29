// The projects that this tab has loaded: who runs them, who is in them and whether they are at work. For what has to be
// known at once, before anything can be loaded (the right-click menu, tasks/components/track-menu.tsx).
import type { ProjectsApi } from "./api";
import type { Project, ProjectSummary } from "./types";

type Seen = Pick<Project, "id" | "name" | "name_en" | "pm_id" | "member_ids" | "state" | "still_planned" | "statuses">;
const projects = new Map<number, Seen>();
export const seenProject = (id: number) => projects.get(id);

const keep = <T extends Project | ProjectSummary>(p: T) => (projects.set(p.id, p), p);

/** The same calls, which also keep what they bring. */
export function remembering(api: ProjectsApi): ProjectsApi {
  return {
    ...api,
    projects: () => api.projects().then((list) => list.map(keep)),
    project: (id) => api.project(id).then(keep),
    updateProject: (id, patch) => api.updateProject(id, patch).then(keep),
  };
}
