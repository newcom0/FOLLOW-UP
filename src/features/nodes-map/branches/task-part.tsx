"use client";

import { MessageSquare } from "lucide-react";
import { useMemo, useState } from "react";
import { TaskBugs } from "@/features/bugs";
import type { Project } from "@/features/projects";
import { canEditSubtasks, LIMITS, StepForm, stepsClosed, stepsOf, TaskDetails, tasksApi, type Subtask, type Task } from "@/features/tasks";
import type { User } from "@/shared/api/types";
import { useFmt } from "@/shared/lib/i18n";
import { useUser } from "@/shared/lib/session";
import { useLoad } from "@/shared/lib/use-load";
import { today as todayIso } from "@/shared/lib/utils";
import { errorText, MapWindow, NearNode, useToast, type MapLevel } from "@/shared/ui";
import { orFailed } from "../failed";
import { useFinish } from "../finish-dialog";
import { useAsked, useLevels, useMap } from "../map-context";
import { completedNode, stepNode, taskNode, wantsDone } from "../work";

/**
 * One open task, wherever it hangs (its project's track, or "My tasks"): its sub-tasks are nodes to tick, the ticked ones
 * behind "Completed sub-tasks" (?done=1), with a "+" to write the next one, and beside it is the window to read it, move it and comment. Closing the window leaves the node
 * with its steps; pressing the node brings it back, and its "Comments" node brings it back at the comments
 * (?part=comments). `steps` null: the server keeps no sub-tasks yet.
 */
export function TaskPart({ depth, task, project, users, steps, href }: { depth: number; task: Task; project: Project; users: User[]; steps: Subtask[] | null; /** Its address here. */ href: string }) {
  const { here, go } = useMap();
  const f = useFmt();
  const { tr } = f;
  const user = useUser();
  const toast = useToast();
  const today = todayIso();
  const [flip, setFlip] = useState<Record<number, boolean>>({});
  const [adding, setAdding] = useAsked<"step">();
  const [shut, setShut] = useState(false);
  const { drop, dialog } = useFinish();
  const atComments = here.query.get("part") === "comments";
  const showDone = wantsDone(here);
  // Pressed again while they are open: the window goes to the comments once more.
  const [again, setAgain] = useState(1);
  const comments = useLoad(() => orFailed(tasksApi.comments(task.id), null), [task.id]);
  const said = comments.data?.data?.filter((c) => !c.deleted).length;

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
    // In a task that is over all of them show at once: there is nothing left to do beside them.
    const over = stepsClosed(project, task);
    const all = stepsOf(task.id, steps ?? []).map((s) => {
      const done = flip[s.id] ?? s.done;
      const node = stepNode(s, done, people, f, mine ? () => tick(s, !done) : undefined);
      return { done, node: done || over ? node : { ...node, finish: drop({ what: "step", project, task, step: s }) } };
    });
    const ended = all.filter((s) => s.done).map((s) => s.node);
    const nodes = all.filter((s) => over || !s.done).map((s) => s.node);
    const completed = completedNode("step", ended.length, `${href}&done=1`, f);
    if (all.length && !over) nodes.push(completed);
    const talk = `${href}&part=comments`;
    nodes.push({
      key: "comments",
      label: tr("التعليقات", "Comments"),
      href: talk,
      press: () => {
        setShut(false);
        if (atComments) setAgain((n) => n + 1);
        else go(talk);
      },
      weight: 0.3,
      face: said ? String(said) : <MessageSquare />,
      keep: true,
      hint: said === undefined ? undefined : said ? String(said) : tr("لا تعليقات بعد", "None yet"),
    });
    if (mine && steps && stepsOf(task.id, steps).length < LIMITS.subtasks) nodes.push({ key: "new-step", label: tr("مهمة فرعية", "Sub-task"), weight: 0.15, look: "add", keep: true, press: () => setAdding("step") });
    const open = () => {
      setShut(false);
      if (atComments) go(href);
    };
    const levels: MapLevel[] = [{ node: { ...taskNode(project, task, people, f, today), href }, nodes, state: "ready", empty: tr("لا مهام فرعية بعد.", "No sub-tasks yet."), again: open }];
    if (showDone && !over) levels.push({ node: completed, nodes: ended, state: "ready", empty: tr("لا مهام فرعية مكتملة بعد.", "No completed sub-tasks yet.") });
    return levels;
  }, [showDone, users, user, project, task, steps, flip, f, tr, toast, today, href, said, atComments, go, setAdding, drop]);
  useLevels(depth, levels);

  return (
    <>
      {dialog}
      <NearNode node="new-step">
        <StepForm key={task.id} open={!!adding} onClose={() => setAdding(null)} task={task} project={project} users={users} />
      </NearNode>
      {!shut && !showDone && (
        <MapWindow title={task.title} onClose={() => setShut(true)}>
          <TaskDetails id={task.id} inWindow comments={atComments ? again : 0} bugs={(o) => <TaskBugs {...o} />} />
        </MapWindow>
      )}
    </>
  );
}
