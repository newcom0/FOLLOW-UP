// What a person keeps for themself about the projects: their folders and their priorities. On the server, so they are the
// same wherever the person signs in (docs/backend.md section 33). Nobody else sees them. Who asks, and when: ./kept-sync.ts.
import { http, lazyApi } from "@/shared/api";

export interface FolderAnswer {
  id: number;
  name: string;
  /** Only the ones this person may see. */
  project_ids: number[];
}
export type FolderInput = Pick<FolderAnswer, "name" | "project_ids">;

export interface KeptApi {
  /** My folders, in the order they were made. */
  folders(): Promise<FolderAnswer[]>;
  createFolder(input: FolderInput): Promise<FolderAnswer>;
  updateFolder(id: number, patch: Partial<FolderInput>): Promise<FolderAnswer>;
  /** Its projects stay as they are. */
  deleteFolder(id: number): Promise<void>;
  /** The project in exactly these folders of mine. */
  setFolders(projectId: number, folderIds: number[]): Promise<void>;

  /** The projects I made a priority of mine. The real server answers 404 until it has this call (section 33.1). */
  priorities(): Promise<number[]>;
  savePriorities(projectIds: number[]): Promise<void>;
}

const data = <T>(p: Promise<{ data: T }>) => p.then((r) => r.data);

export const keptHttp: KeptApi = {
  folders: () => data(http.get<FolderAnswer[]>("/project-folders")),
  createFolder: (input) => data(http.post<FolderAnswer>("/project-folders", input)),
  updateFolder: (id, patch) => data(http.patch<FolderAnswer>(`/project-folders/${id}`, patch)),
  deleteFolder: (id) => data(http.delete<void>(`/project-folders/${id}`)),
  setFolders: (projectId, folder_ids) => data(http.put<void>(`/projects/${projectId}/folders`, { folder_ids })),
  priorities: () => data(http.get<{ project_ids: number[] }>("/me/priority-projects")).then((r) => r.project_ids),
  savePriorities: (project_ids) => data(http.put<void>("/me/priority-projects", { project_ids })),
};

// Written out in full on purpose (see shared/api/demo.ts): the real build drops the demo backend.
export const keptApi: KeptApi = process.env.NEXT_PUBLIC_USE_MOCK === "true" ? lazyApi(() => import("./kept-mock").then((m) => m.keptMock)) : keptHttp;
