"use client";

import { useMemo, useState } from "react";
import { TaskBugs } from "@/features/bugs";
import type { Project } from "@/features/projects";
import { canEditSubtasks, LIMITS, StepForm, stepsClosed, stepsOf, TaskDetails, tasksApi, type Subtask, type Task } from "@/features/tasks";
import type { User } from "@/shared/api/types";
import { useFmt } from "@/shared/lib/i18n";
import { useUser } from "@/shared/lib/session";
import { today as todayIso } from "@/shared/lib/utils";
import { errorText, MapWindow, NearNode, useToast, type MapLevel } from "@/shared/ui";
import { useLevels } from "../map-context";
import { stepNode, taskNode } from "../work";

/**
 * One open task, wherever it hangs (its project's track, or "My tasks"): its sub-tasks are nodes to tick, with a "+" to
 * write the next one, and beside it is the window to read it, move it and comment. Closing the window leaves the node
 * with its steps; pressing the node brings it back. `steps` null: the server keeps no sub-tasks yet.
 */
export function TaskPart({ depth, task, project, users, steps, href }: { depth: number; task: Task; project: Project; users: User[]; steps: Subtask[] | null; /** Its address here. */ href: string }) {
  const f = useFmt();
  const { tr } = f;
  const user = useUser();
  const toast = useToast();
  const today = todayIso();
  const [flip, setFlip] = useState<Record<number, boolean>>({});
  const [adding, setAdding] = useState(false);
  const [shut, setShut] = useState(false);

  const levels = useMemo<MapLevel[]>(() => {
    const people = new Map(users.map((u) => [u.id, u]));
    const mine = canEditSubtasks(user, project, task) && !stepsClosed(project, task);
    // The tick shows at once, and goes back if the server refuses.
    const tick = async (s: Subtask, done: boolean) => {
      setFlip((o) => ({ ...o, [s.id]: done }));
      try {
        await tasksApi.updateSubtask(s.id, { done });
      } catch (e) {
        toast(errorText(e, tr), "danger");
      } finally {
        setFlip((o) => Object.fromEntries(Object.entries(o).filter(([k]) => Number(k) !== s.id)));
      }
    };
    const nodes = stepsOf(task.id, steps ?? []).map((s) => {
      const done = flip[s.id] ?? s.done;
      return stepNode(s, done, people, f, mine ? () => tick(s, !done) : undefined);
    });
    if (mine && steps && nodes.length < LIMITS.subtasks) nodes.push({ key: "new-step", label: tr("مهمة فرعية", "Sub-task"), weight: 0.15, look: "add", keep: true, press: () => setAdding(true) });
    return [{ node: { ...taskNode(project, task, people, f, today), href }, nodes, state: "ready", empty: tr("لا مهام فرعية بعد.", "No sub-tasks yet."), again: () => setShut(false) }];
  }, [users, user, project, task, steps, flip, f, tr, toast, today, href]);
  useLevels(depth, levels);

  return (
    <>
      <NearNode node="new-step">
        <StepForm open={adding} onClose={() => setAdding(false)} task={task} project={project} users={users} />
      </NearNode>
      {!shut && !adding && (
        <MapWindow title={task.title} onClose={() => setShut(true)}>
          <TaskDetails id={task.id} inWindow bugs={(o) => <TaskBugs {...o} />} />
        </MapWindow>
      )}
    </>
  );
}
