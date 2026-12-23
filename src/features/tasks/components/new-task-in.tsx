import { useEffect } from "react";
import { authApi } from "@/features/auth";
import { projectsApi } from "@/features/projects";
import { useFmt } from "@/shared/lib/i18n";
import { useLoad } from "@/shared/lib/use-load";
import { errorText, useToast } from "@/shared/ui";
import { tasksApi } from "../api";
import type { Task } from "../types";
import { TaskForm } from "./task-form";

/** The form of a new task in one project, from a place that has not loaded the project ("My tasks" on the Nodes map). */
export function NewTaskIn({ projectId, assigneeId, onClose, onSaved }: { projectId: number; assigneeId?: number; onClose: () => void; onSaved: (task: Task) => void }) {
  const { tr } = useFmt();
  const toast = useToast();
  const load = useLoad(
    () => Promise.all([projectsApi.project(projectId), authApi.users(), projectsApi.sprints(projectId), tasksApi.epics(projectId).catch(() => undefined)]),
    [projectId],
  );
  const failed = load.state.status === "error" ? load.state.error : null;
  useEffect(() => {
    if (!failed) return;
    toast(errorText(failed, tr), "danger");
    onClose();
  }, [failed, toast, tr, onClose]);
  if (!load.data) return null;
  const [project, users, sprints, epics] = load.data;
  return <TaskForm open onClose={onClose} onSaved={onSaved} project={project} members={users} sprints={sprints} epics={epics} assigneeId={assigneeId} />;
}
