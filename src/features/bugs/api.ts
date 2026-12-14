// The bug tracker. Pages call `bugsApi`; the .env switch decides if it is the real server or the demo backend
// (./mock.ts). Both follow `BugsApi`.
import { http, lazyApi } from "@/shared/api";
import type { Bug, BugEvent, BugFilter, BugInput, BugPatch, BugStatus } from "./types";

export interface BugsApi {
  /** The bugs in the projects this person can see; with the filter, only one project's or one task's. */
  bugs(filter?: BugFilter): Promise<Bug[]>;
  bug(id: number): Promise<Bug>;
  report(projectId: number, input: BugInput): Promise<Bug>;
  update(id: number, patch: BugPatch): Promise<Bug>;
  /** Move to another status. `note` is required to send it back ("reopened"). */
  move(id: number, status: BugStatus, note?: string): Promise<Bug>;
  history(id: number): Promise<BugEvent[]>;
}

const data = <T>(p: Promise<{ data: T }>) => p.then((r) => r.data);

/** Is this bug in the asked project and about the asked task (each only when asked)? */
export const matchesFilter = (b: Pick<Bug, "project_id" | "task_id">, f: BugFilter = {}) =>
  (f.project_id === undefined || b.project_id === f.project_id) && (f.task_id === undefined || b.task_id === f.task_id);

export const bugsHttp: BugsApi = {
  // Filtered here too: a server that doesn't know the filters yet sends every bug, and a task's page must show its own only.
  bugs: (filter) => data(http.get<Bug[]>("/bugs", { params: filter })).then((list) => list.filter((b) => matchesFilter(b, filter))),
  bug: (id) => data(http.get<Bug>(`/bugs/${id}`)),
  report: (projectId, input) => data(http.post<Bug>(`/projects/${projectId}/bugs`, input)),
  update: (id, patch) => data(http.patch<Bug>(`/bugs/${id}`, patch)),
  move: (id, status, note) => data(http.post<Bug>(`/bugs/${id}/status`, { status, note })),
  history: (id) => data(http.get<BugEvent[]>(`/bugs/${id}/history`)),
};

// Written out in full on purpose (see shared/api/demo.ts): the real build drops the demo backend.
export const bugsApi: BugsApi = process.env.NEXT_PUBLIC_USE_MOCK === "true" ? lazyApi(() => import("./mock").then((m) => m.bugsMock)) : bugsHttp;
