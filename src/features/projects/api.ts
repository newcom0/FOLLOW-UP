// Projects and their setup. Pages call `projectsApi`; the .env switch decides if it is the real server
// (`projectsHttp`) or the demo backend (./mock.ts). Both follow `ProjectsApi`, so switching changes no page.
import { http, lazyApi } from "@/shared/api";
import { fromServer } from "./from-server";
import { remembering } from "./seen";
import type {
  PhaseInput,
  Project,
  ProjectEvent,
  ProjectInput,
  ProjectNote,
  ProjectPatch,
  ProjectSummary,
  ProjectVideo,
  StatusInput,
} from "./types";

export interface ProjectsApi {
  /** The projects this person may see, with their task counts. */
  projects(): Promise<ProjectSummary[]>;
  project(id: number): Promise<Project>;
  /** Overwatch on (`PUT /projects/:id/watch`) or off (`DELETE`) for me: anyone who may see the project. The project. */
  watch(id: number, on: boolean): Promise<Project>;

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
  /** The project's history: who changed its setup, what and when. */
  history(projectId: number): Promise<ProjectEvent[]>;
  /** Sets or replaces the project's one video (`PUT /projects/:id/video`, multipart: file + duration). The video. */
  setVideo(projectId: number, file: File, duration: number, onProgress?: (ratio: number) => void): Promise<ProjectVideo>;
  /** Removes the project's video (`DELETE /projects/:id/video`). */
  removeVideo(projectId: number): Promise<void>;
}

const data = <T>(p: Promise<{ data: T }>) => p.then((r) => r.data);
const one = (p: Promise<{ data: Project }>) => data(p).then(fromServer);

export const projectsHttp: ProjectsApi = {
  projects: () => data(http.get<ProjectSummary[]>("/projects")).then((list) => list.map(fromServer)),
  project: (id) => one(http.get<Project>(`/projects/${id}`)),
  watch: (id, on) => one(on ? http.put<Project>(`/projects/${id}/watch`) : http.delete<Project>(`/projects/${id}/watch`)),

  createProject: async (input) => {
    const made = await one(http.post<Project>("/projects", input));
    // One that starts later is made "planned" by the server: it is made active at once. Whoever may not change it (the
    // monitoring officer) still has the project, and reads it as active.
    return made.still_planned ? one(http.patch<Project>(`/projects/${made.id}`, { state: "active" })).catch(() => made) : made;
  },
  updateProject: (id, patch) => one(http.patch<Project>(`/projects/${id}`, patch)),
  endProject: (id, note) => one(http.post<Project>(`/projects/${id}/end`, { note })),
  reopenProject: (id, note) => one(http.post<Project>(`/projects/${id}/reopen`, { note })),
  notes: (projectId) => data(http.get<ProjectNote[]>(`/projects/${projectId}/notes`)),
  addNote: (projectId, body) => data(http.post<ProjectNote>(`/projects/${projectId}/notes`, { body })),
  deleteNote: (noteId) => data(http.delete<void>(`/project-notes/${noteId}`)),
  saveStatuses: (id, statuses) => one(http.put<Project>(`/projects/${id}/statuses`, { statuses })),
  savePhases: (id, phases) => one(http.put<Project>(`/projects/${id}/phases`, { phases })),
  history: (projectId) => data(http.get<ProjectEvent[]>(`/projects/${projectId}/history`)),
  setVideo: (projectId, file, duration, onProgress) => {
    const form = new FormData();
    form.append("file", file);
    form.append("duration", String(duration));
    return data(http.put<ProjectVideo>(`/projects/${projectId}/video`, form, { onUploadProgress: (e) => onProgress?.(e.total ? e.loaded / e.total : 0) }));
  },
  removeVideo: (projectId) => data(http.delete<void>(`/projects/${projectId}/video`)),
};

// Written out in full on purpose (see shared/api/demo.ts): the real build drops the demo backend.
export const projectsApi: ProjectsApi =
  process.env.NEXT_PUBLIC_USE_MOCK === "true" ? lazyApi(() => import("./mock").then((m) => remembering(m.projectsMock))) : remembering(projectsHttp);
