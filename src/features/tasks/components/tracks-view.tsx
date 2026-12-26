import { useState } from "react";
import type { Project, Sprint } from "@/features/projects";
import type { User } from "@/shared/api/types";
import { useLoad } from "@/shared/lib/use-load";
import { tasksApi } from "../api";
import { NO_EPIC } from "../epics";
import { canAddTasks, canManageEpics } from "../rules";
import type { Epic, Task } from "../types";
import { EpicForm } from "./epic-form";
import { EpicSky } from "./epic-sky";
import { EpicStage } from "./epic-stage";
import { TaskForm } from "./task-form";

/**
 * The project page's "Tracks" view: the project in the middle and its tracks round it; pressing one shows its tasks
 * and their sub-tasks, with the chosen task beside them (its status, its track, its steps).
 */
export function TracksView({
  project,
  tasks,
  users,
  sprints,
  epics,
  user,
  today,
  track,
  onTrack,
  onAdd,
  onMove,
  onShowStatus,
  reload,
}: {
  project: Project;
  tasks: Task[];
  users: User[];
  sprints: Sprint[];
  epics: Epic[];
  user: User;
  today: string;
  /** The open track, from the address (?track=3; 0 = the tasks in none; "" = the project with all of them). */
  track: string;
  onTrack: (track: string) => void;
  /** Opens the new-task window, for a track or for none. */
  onAdd: (epicId?: number) => void;
  onMove: (task: Task, to: string) => void;
  /** The same task among the others of its status. */
  onShowStatus: (task: Task) => void;
  reload: () => void;
}) {
  // A server that doesn't keep sub-tasks yet gives null: only their counts show then.
  const steps = useLoad(() => tasksApi.projectSubtasks(project.id).catch(() => null), [project.id]);
  const [form, setForm] = useState<{ epic?: Epic } | null>(null);
  // The task opened whole in the edit window.
  const [editing, setEditing] = useState<Task | null>(null);
  const mayEdit = canManageEpics(user, project);
  const mayAdd = canAddTasks(user, project);
  const open = track === String(NO_EPIC) || epics.some((e) => String(e.id) === track);
  const changed = () => {
    steps.reload();
    reload();
  };

  return (
    <>
      {open ? (
        <EpicStage
          key={track}
          epicKey={Number(track)}
          epics={epics}
          project={project}
          tasks={tasks}
          subtasks={steps.state.status === "ready" ? steps.state.data : null}
          users={users}
          user={user}
          today={today}
          onBack={() => onTrack("")}
          onEdit={mayEdit ? (epic) => setForm({ epic }) : undefined}
          onAddTask={mayAdd ? (key) => onAdd(key === NO_EPIC ? undefined : key) : undefined}
          onEditTask={setEditing}
          onMove={onMove}
          onShowStatus={onShowStatus}
          onChanged={changed}
        />
      ) : (
        <EpicSky project={project} epics={epics} tasks={tasks} users={users} today={today} onOpen={(key) => onTrack(String(key))} onAdd={mayEdit ? () => setForm({}) : undefined} />
      )}
      {form && (
        <EpicForm
          key={`form-${form.epic?.id ?? "new"}`}
          open
          onClose={() => setForm(null)}
          onSaved={(saved) => {
            setForm(null);
            if (!saved) onTrack("");
            reload();
          }}
          project={project}
          users={users}
          epic={form.epic}
          count={epics.length}
        />
      )}
      {editing && (
        <TaskForm
          key={`edit-${editing.id}`}
          open
          onClose={() => setEditing(null)}
          onSaved={() => {
            setEditing(null);
            changed();
          }}
          project={project}
          members={users}
          sprints={sprints}
          task={editing}
          epics={epics}
        />
      )}
    </>
  );
}
