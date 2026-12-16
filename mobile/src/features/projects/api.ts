// Projects. Screens call `projectsApi`; EXPO_PUBLIC_USE_MOCK decides if it is the real Go server or the demo backend.
// The shapes are the web app's own (src/features/projects/types.ts), and the endpoints are the same as the web's.
import type { User } from "@/shared/api/types";
import type { Project, ProjectSummary } from "@/features/projects/types";
import { http } from "~/shared/api";

export interface ProjectsApi {
  /** The projects this person may see, with their task counts. */
  projects(): Promise<ProjectSummary[]>;
  project(id: number): Promise<Project>;
  /** The people (to show who runs each project). */
  users(): Promise<User[]>;
}

export const projectsHttp: ProjectsApi = {
  projects: () => http.get<ProjectSummary[]>("/projects"),
  project: (id) => http.get<Project>(`/projects/${id}`),
  users: () => http.get<User[]>("/users"),
};

// Written out in full on purpose: in a real build the condition is `"false" === "true"`, so the bundler drops the demo.
export const projectsApi: ProjectsApi =
  process.env.EXPO_PUBLIC_USE_MOCK === "true" ? require("./mock").projectsMock : projectsHttp;
