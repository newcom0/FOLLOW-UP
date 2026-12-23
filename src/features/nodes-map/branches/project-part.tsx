"use client";

import { FolderOpen, Pencil } from "lucide-react";
import { useMemo, useState } from "react";
import { authApi } from "@/features/auth";
import { projectsApi, type ProjectSummary } from "@/features/projects";
import { canAddTasks, canManageEpics, EpicForm, LIMITS, NO_EPIC, TaskForm, tasksApi, tasksOf } from "@/features/tasks";
import { useFmt } from "@/shared/lib/i18n";
import { useUser } from "@/shared/lib/session";
import { useLoad } from "@/shared/lib/use-load";
import { today as todayIso } from "@/shared/lib/utils";
import { NearNode, type MapLevel, type MapNode } from "@/shared/ui";
import { nameOf } from "../faces";
import { useLevels, useMap } from "../map-context";
import { withQuery } from "../place";
import { filterOf, projectHref, taskHref, taskNodes, trackNode } from "../work";
import { ProjectTools, toolOf } from "./project-tools";
import { TaskPart } from "./task-part";

/**
 * One open project: its tracks (or its tasks, when it has none), a track's tasks, a task's steps. Everything is loaded
 * once with the project, so opening a track or a task inside it is instant; what is written (a task, a track, a step) is
 * written in a small window beside the node it is for.
 */
export function ProjectPart({ id, summary, taskId }: { id: number; summary?: ProjectSummary; taskId: number | null }) {
  const { here, go } = useMap();
  const f = useFmt();
  const { tr, lang } = f;
  const user = useUser();
  const today = todayIso();
  const load = useLoad(async () => {
    const [project, users, tasks, sprints, tracks, steps] = await Promise.all([
      projectsApi.project(id),
      authApi.users(),
      tasksApi.tasks(id),
      projectsApi.sprints(id),
      // A server without tracks or steps yet: the project still opens, with its tasks.
      tasksApi.epics(id).catch(() => null),
      tasksApi.projectSubtasks(id).catch(() => null),
    ]);
    return { project, users, tasks, sprints, tracks: tracks ?? [], hasTracks: tracks !== null, steps: steps ?? [], hasSteps: steps !== null };
  }, [id]);
  const data = load.data;
  const people = useMemo(() => new Map((data?.users ?? []).map((u) => [u.id, u])), [data?.users]);
  const task = taskId ? data?.tasks.find((t) => t.id === taskId) : undefined;
  const asked = here.query.get("track");
  const filter = useMemo(() => (data && !taskId ? filterOf(here, data.project, people, f, today) : null), [here, data, people, f, today, taskId]);
  const tool = taskId ? null : toolOf(here);

  // What is being written, and beside which node.
  const [writing, setWriting] = useState<"task" | "track" | "edit-track" | null>(null);

  const levels = useMemo<MapLevel[]>(() => {
    const self: MapNode = {
      key: `p${id}`,
      label: data ? nameOf(data.project, lang) : summary ? nameOf(summary, lang) : tr("مشروع", "Project"),
      href: projectHref(id),
      weight: 0.7,
      ...(summary?.tasks_total ? { ring: summary.tasks_done / summary.tasks_total, face: f.pct(summary.tasks_done / summary.tasks_total) } : {}),
    };
    if (!data) return [{ node: self, nodes: [], state: load.state.status === "error" ? "error" : "loading", retry: load.reload }];
    const { project, tasks, tracks } = data;
    const mayTask = canAddTasks(user, project) && project.state !== "done";
    const mayTrack = data.hasTracks && canManageEpics(user, project) && project.state !== "done";
    const plusTask: MapNode = { key: "new-task", label: tr("مهمة جديدة", "New task"), weight: 0.3, look: "add", keep: true, press: () => setWriting("task") };
    const loose = tasksOf(NO_EPIC, tasks, tracks);

    const nodes: MapNode[] = [];
    if (tracks.length) {
      for (const t of tracks) nodes.push(trackNode(project, t, tasksOf(t.id, tasks, tracks), f, today));
      if (loose.length) nodes.push(trackNode(project, null, loose, f, today));
    } else nodes.push(...taskNodes(project, tasks, people, f, today));
    const about: MapNode = { key: "about", label: tr("عن المشروع", "The project"), href: `${projectHref(id)}?open=about`, note: tr("الملفات والأعضاء والمزيد", "Files, people and more"), weight: 0.35, face: <FolderOpen />, keep: true };
    nodes.push(about);
    if (mayTrack && tracks.length < LIMITS.epics) nodes.push({ key: "new-track", label: tr("محور جديد", "New track"), weight: 0.3, look: "add", keep: true, press: () => setWriting("track") });
    if (mayTask) nodes.push(plusTask);
    const all: MapLevel[] = [{ node: self, nodes, state: "ready", empty: tr("لا مهام في هذا المشروع بعد.", "No tasks in this project yet.") }];

    if (tool) return [...all, { node: about, nodes: [], state: "loading" }];
    if (filter) {
      const found = tasks.filter(filter.keep);
      return [...all, { node: { key: filter.key, label: filter.label, href: withQuery(here, {}), weight: 0.6, note: String(found.length) }, nodes: taskNodes(project, found, people, f, today), state: "ready", empty: tr("لا مهام هنا.", "No tasks here.") }];
    }

    const trackId = task ? (tracks.some((t) => t.id === task.epic_id) ? task.epic_id! : NO_EPIC) : asked !== null ? Number(asked) : null;
    const track = trackId ? tracks.find((t) => t.id === trackId) : undefined;
    if (trackId !== null && tracks.length && (track || trackId === NO_EPIC)) {
      const inside = tasksOf(trackId, tasks, tracks);
      const own = taskNodes(project, inside, people, f, today);
      if (mayTrack && track) own.push({ key: "edit-track", label: tr("تعديل المحور", "Edit the track"), weight: 0.2, face: <Pencil />, keep: true, press: () => setWriting("edit-track") });
      if (mayTask) own.push(plusTask);
      all.push({ node: trackNode(project, track ?? null, inside, f, today), nodes: own, state: "ready", empty: tr("لا مهام في هذا المحور بعد.", "No tasks in this track yet.") });
    }

    if (taskId && !task) all.push({ node: { key: `k${taskId}`, label: tr("مهمة", "Task"), weight: 0.6 }, nodes: [], state: "error", retry: load.reload });
    return all;
  }, [id, data, summary, load.state.status, load.reload, lang, tr, f, user, people, today, tool, filter, here, asked, taskId, task]);
  useLevels(2, levels);

  if (!data) return null;
  const { project, users, sprints, tracks } = data;
  const track = tracks.find((t) => t.id === (task ? task.epic_id : Number(asked)));
  const close = () => setWriting(null);
  return (
    <>
      {tool && <ProjectTools key={tool} tool={tool} project={project} users={users} sprints={sprints} />}
      <NearNode node="new-task">
        <TaskForm open={writing === "task"} onClose={close} onSaved={close} project={project} members={users} sprints={sprints} epics={data.hasTracks ? tracks : undefined} epicId={track?.id} />
      </NearNode>
      <NearNode node="new-track">{writing === "track" && <EpicForm open onClose={close} onSaved={close} project={project} users={users} count={tracks.length} />}</NearNode>
      <NearNode node="edit-track">
        {writing === "edit-track" && track && (
          <EpicForm
            open
            onClose={close}
            onSaved={(saved) => {
              close();
              // Removed: its tasks are in no track now.
              if (!saved) go(projectHref(id));
            }}
            project={project}
            users={users}
            epic={track}
            count={tracks.length}
          />
        )}
      </NearNode>
      {task && <TaskPart key={task.id} depth={2 + levels.length} task={task} project={project} users={users} steps={data.hasSteps ? data.steps : null} href={taskHref(task)} />}
    </>
  );
}
