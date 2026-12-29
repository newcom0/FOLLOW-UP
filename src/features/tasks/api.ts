// Tasks: the board's list, one task, changes, the status flow, comments and history. Pages call `tasksApi`; the .env
// switch decides if it is the real server (`tasksHttp`) or the demo backend (./mock.ts). Both follow `TasksApi`.
import { http, lazyApi } from "@/shared/api";
import { remembering } from "./seen";
import type { Epic, EpicInput, EpicPatch, MoveResult, Subtask, SubtaskInput, SubtaskPatch, Task, TaskComment, TaskEvent, TaskInput, TaskMove, TaskPatch } from "./types";

export interface TasksApi {
  /** Every task of a project (the board). */
  tasks(projectId: number): Promise<Task[]>;
  /** The tasks assigned to the signed-in person, in every project they can see. */
  myTasks(): Promise<Task[]>;
  task(id: number): Promise<Task>;
  createTask(projectId: number, input: TaskInput): Promise<Task>;
  updateTask(id: number, patch: TaskPatch): Promise<Task>;
  /** The tasks this one waits for (replaces the list). */
  setDependencies(id: number, dependsOn: number[]): Promise<Task>;
  /** Change the status. A done status from someone who may not approve becomes an approval request. */
  moveTask(id: number, move: TaskMove): Promise<MoveResult>;
  /** Approve a completion request, or send it back with a note (`note` required to send back). */
  decideCompletion(id: number, decision: { approve: boolean; note?: string }): Promise<Task>;
  comments(taskId: number): Promise<TaskComment[]>;
  /** A comment; `mentions`: the people called with @ in it (the server keeps only people who can see the task). */
  /** `parentId`: a reply to that comment. */
  addComment(taskId: number, body: string, mentions?: number[], parentId?: number): Promise<TaskComment>;
  /** My own comment, within an hour of writing it (`PATCH /comments/:id`). 403 after the hour or for someone else's. */
  editComment(commentId: number, body: string, mentions?: number[]): Promise<TaskComment>;
  /** My own comment, within the hour (`DELETE /comments/:id`). It goes, or stays as "deleted" when it has replies. */
  deleteComment(commentId: number): Promise<void>;
  history(taskId: number): Promise<TaskEvent[]>;
  /** A project's tracks (محاور, its epics), in the order they were made. */
  epics(projectId: number): Promise<Epic[]>;
  createEpic(projectId: number, input: EpicInput): Promise<Epic>;
  updateEpic(id: number, patch: EpicPatch): Promise<Epic>;
  /** Removes a track; its tasks stay in the project, in no track. */
  deleteEpic(id: number): Promise<void>;
  /** Every sub-task of a project's tasks (one call for the whole project's orbit). */
  projectSubtasks(projectId: number): Promise<Subtask[]>;
  /** One task's sub-tasks, in their order. */
  subtasks(taskId: number): Promise<Subtask[]>;
  addSubtask(taskId: number, input: SubtaskInput): Promise<Subtask>;
  updateSubtask(id: number, patch: SubtaskPatch): Promise<Subtask>;
  deleteSubtask(id: number): Promise<void>;
}

const data = <T>(p: Promise<{ data: T }>) => p.then((r) => r.data);

export const tasksHttp: TasksApi = {
  tasks: (projectId) => data(http.get<Task[]>(`/projects/${projectId}/tasks`)),
  myTasks: () => data(http.get<Task[]>("/me/tasks")),
  task: (id) => data(http.get<Task>(`/tasks/${id}`)),
  createTask: (projectId, input) => data(http.post<Task>(`/projects/${projectId}/tasks`, input)),
  updateTask: (id, patch) => data(http.patch<Task>(`/tasks/${id}`, patch)),
  setDependencies: (id, dependsOn) => data(http.put<Task>(`/tasks/${id}/dependencies`, { depends_on: dependsOn })),
  moveTask: (id, move) => data(http.post<MoveResult>(`/tasks/${id}/status`, move)),
  decideCompletion: (id, decision) => data(http.post<Task>(`/tasks/${id}/approval`, decision)),
  comments: (taskId) => data(http.get<TaskComment[]>(`/tasks/${taskId}/comments`)),
  addComment: (taskId, body, mentions, parentId) => data(http.post<TaskComment>(`/tasks/${taskId}/comments`, { body, mentions, ...(parentId ? { parent_id: parentId } : {}) })),
  editComment: (id, body, mentions) => data(http.patch<TaskComment>(`/comments/${id}`, { body, mentions })),
  deleteComment: (id) => data(http.delete<void>(`/comments/${id}`)),
  history: (taskId) => data(http.get<TaskEvent[]>(`/tasks/${taskId}/history`)),
  epics: (projectId) => data(http.get<Epic[]>(`/projects/${projectId}/epics`)),
  createEpic: (projectId, input) => data(http.post<Epic>(`/projects/${projectId}/epics`, input)),
  updateEpic: (id, patch) => data(http.patch<Epic>(`/epics/${id}`, patch)),
  deleteEpic: (id) => data(http.delete<void>(`/epics/${id}`)),
  projectSubtasks: (projectId) => data(http.get<Subtask[]>(`/projects/${projectId}/subtasks`)),
  subtasks: (taskId) => data(http.get<Subtask[]>(`/tasks/${taskId}/subtasks`)),
  addSubtask: (taskId, input) => data(http.post<Subtask>(`/tasks/${taskId}/subtasks`, input)),
  updateSubtask: (id, patch) => data(http.patch<Subtask>(`/subtasks/${id}`, patch)),
  deleteSubtask: (id) => data(http.delete<void>(`/subtasks/${id}`)),
};

// Written out in full on purpose (see shared/api/demo.ts): the real build drops the demo backend.
export const tasksApi: TasksApi =
  process.env.NEXT_PUBLIC_USE_MOCK === "true" ? lazyApi(() => import("./mock").then((m) => remembering(m.tasksMock))) : remembering(tasksHttp);
