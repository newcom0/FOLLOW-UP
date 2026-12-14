// Projects, their setup and their sprints. Pages call `projectsApi`; the .env switch decides if it is the real server
// (`projectsHttp`) or the demo backend (./mock.ts). Both follow `ProjectsApi`, so switching changes no page.
import { http, lazyApi } from "@/shared/api";
import type {
  PhaseInput,
  Project,
  ProjectEvent,
  ProjectInput,
  ProjectNote,
  ProjectPatch,
  ProjectSummary,
  Sprint,
  ProjectTemplate,
  SprintClose,
  SprintInput,
  StatusInput,
} from "./types";

export interface ProjectsApi {
  /** The projects this person may see, with their task counts. */
  projects(): Promise<ProjectSummary[]>;
  project(id: number): Promise<Project>;
  /** Overwatch on (`PUT /projects/:id/watch`) or off (`DELETE`) for me: anyone who may see the project. The project. */
  watch(id: number, on: boolean): Promise<Project>;
  sprints(projectId: number): Promise<Sprint[]>;

  createProject(input: ProjectInput): Promise<Project>;
  updateProject(id: number, patch: ProjectPatch): Promise<Project>;
  /** End the project (state "done"), with an optional reason: the CEO, the monitoring officer, or who runs it. */
  endProject(id: number, note?: string): Promise<Project>;
  reopenProject(id: number, note?: string): Promise<Project>;
  /** The notes on a completed project, oldest first (everyone who may see the project). */
  notes(projectId: number): Promise<ProjectNote[]>;
  /** Adds a note to a completed project: the monitoring officer and the CEO. */
  addNote(projectId: number, body: string): Promise<ProjectNote>;
  /** Removes a note: its writer, or the CEO. */
  deleteNote(noteId: number): Promise<void>;
  /** Replace the project's status list (the base statuses always stay). */
  saveStatuses(id: number, statuses: StatusInput[]): Promise<Project>;
  /** Replace the project's phase list. */
  savePhases(id: number, phases: PhaseInput[]): Promise<Project>;
  createSprint(projectId: number, input: SprintInput): Promise<Sprint>;
  updateSprint(id: number, input: SprintInput): Promise<Sprint>;
  deleteSprint(id: number): Promise<void>;
  /** Ends a sprint: its unfinished tasks move to another open sprint or back to the backlog. */
  closeSprint(id: number, input: SprintClose): Promise<Sprint>;
  templates(): Promise<ProjectTemplate[]>;
  /** Saves the project's statuses, phases, sprint setting and tasks as a template. */
  saveTemplate(projectId: number, input: { name: string; description?: string }): Promise<ProjectTemplate>;
  deleteTemplate(id: number): Promise<void>;
  /** The project's history: who changed its setup, what and when. */
  history(projectId: number): Promise<ProjectEvent[]>;
}

const data = <T>(p: Promise<{ data: T }>) => p.then((r) => r.data);

export const projectsHttp: ProjectsApi = {
  projects: () => data(http.get<ProjectSummary[]>("/projects")),
  project: (id) => data(http.get<Project>(`/projects/${id}`)),
  watch: (id, on) => data(on ? http.put<Project>(`/projects/${id}/watch`) : http.delete<Project>(`/projects/${id}/watch`)),
  sprints: (projectId) => data(http.get<Sprint[]>(`/projects/${projectId}/sprints`)),

  createProject: (input) => data(http.post<Project>("/projects", input)),
  updateProject: (id, patch) => data(http.patch<Project>(`/projects/${id}`, patch)),
  endProject: (id, note) => data(http.post<Project>(`/projects/${id}/end`, { note })),
  reopenProject: (id, note) => data(http.post<Project>(`/projects/${id}/reopen`, { note })),
  notes: (projectId) => data(http.get<ProjectNote[]>(`/projects/${projectId}/notes`)),
  addNote: (projectId, body) => data(http.post<ProjectNote>(`/projects/${projectId}/notes`, { body })),
  deleteNote: (noteId) => data(http.delete<void>(`/project-notes/${noteId}`)),
  saveStatuses: (id, statuses) => data(http.put<Project>(`/projects/${id}/statuses`, { statuses })),
  savePhases: (id, phases) => data(http.put<Project>(`/projects/${id}/phases`, { phases })),
  createSprint: (projectId, input) => data(http.post<Sprint>(`/projects/${projectId}/sprints`, input)),
  updateSprint: (id, input) => data(http.patch<Sprint>(`/sprints/${id}`, input)),
  deleteSprint: (id) => data(http.delete<void>(`/sprints/${id}`)),
  closeSprint: (id, input) => data(http.post<Sprint>(`/sprints/${id}/close`, input)),
  templates: () => data(http.get<ProjectTemplate[]>("/templates")),
  saveTemplate: (projectId, input) => data(http.post<ProjectTemplate>(`/projects/${projectId}/template`, input)),
  deleteTemplate: (id) => data(http.delete<void>(`/templates/${id}`)),
  history: (projectId) => data(http.get<ProjectEvent[]>(`/projects/${projectId}/history`)),
};

// Written out in full on purpose (see shared/api/demo.ts): the real build drops the demo backend.
export const projectsApi: ProjectsApi =
  process.env.NEXT_PUBLIC_USE_MOCK === "true" ? lazyApi(() => import("./mock").then((m) => m.projectsMock)) : projectsHttp;
