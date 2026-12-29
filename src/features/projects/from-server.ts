import type { ProjectState } from "./types";

/**
 * A project as the site reads it. The server used to start a project whose first day is ahead as "planned", and still has
 * some; here every one of them is active (Yasser, 29 December 2026: "remove the planned… all old and new projects should be
 * active"). Every call that brings projects passes them through this.
 */
export function fromServer<T extends { state: ProjectState }>(project: T): T {
  return (project.state as string) === "planned" ? { ...project, state: "active", still_planned: true } : project;
}
