// The tasks, the tracks and the projects that this tab has loaded. The right-click menu asks here whose the thing under
// the mouse is (track-menu.tsx): it has to know at once what this person may do with it, before anything can be loaded.
// Only for that: what a screen shows always comes from the server.
import type { TasksApi } from "./api";
import type { Epic, Task } from "./types";

const tasks = new Map<number, Task>();
const tracks = new Map<number, Epic>();

export const seenTask = (id: number) => tasks.get(id);
export const seenTrack = (id: number) => tracks.get(id);

const task = (t: Task) => (tasks.set(t.id, t), t);
const track = (e: Epic) => (tracks.set(e.id, e), e);

/** The same calls, which also keep what they bring. */
export function remembering(api: TasksApi): TasksApi {
  return {
    ...api,
    tasks: (projectId) => api.tasks(projectId).then((list) => list.map(task)),
    myTasks: () => api.myTasks().then((list) => list.map(task)),
    task: (id) => api.task(id).then(task),
    updateTask: (id, patch) => api.updateTask(id, patch).then(task),
    epics: (projectId) => api.epics(projectId).then((list) => list.map(track)),
    createEpic: (projectId, input) => api.createEpic(projectId, input).then(track),
    updateEpic: (id, patch) => api.updateEpic(id, patch).then(track),
  };
}
