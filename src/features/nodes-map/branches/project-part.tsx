"use client";

import { FolderOpen, MessagesSquare, Pencil } from "lucide-react";
import { useMemo } from "react";
import { authApi } from "@/features/auth";
import { bugsApi, useBugsOn } from "@/features/bugs";
import { canManageProject, projectsApi, type ProjectSummary } from "@/features/projects";
import { canAddTasks, canManageEpics, EpicForm, LIMITS, NO_EPIC, ProjectTaskList, TaskForm, tasksApi, tasksOf } from "@/features/tasks";
import { ApiError } from "@/shared/api";
import { canTakePart } from "@/shared/lib/access";
import { useFmt } from "@/shared/lib/i18n";
import { useUser } from "@/shared/lib/session";
import { featureOn, useSiteLive } from "@/shared/lib/site";
import { useLoad } from "@/shared/lib/use-load";
import { today as todayIso } from "@/shared/lib/utils";
import { MapWindow, NearNode, type MapLevel, type MapNode } from "@/shared/ui";
import { nameOf } from "../faces";
import { orFailed, orNothing } from "../failed";
import { FindDialog } from "../find-dialog";
import { useAsked, useLevels, useMap } from "../map-context";
import { withQuery } from "../place";
import { bugsNode, mayChangeSeveral, severalNode, toolOf } from "../project-things";
import { filterOf, findable, findNode, MANY, projectHref, showNodes, taskHref, taskNodes, trackHref, trackNode } from "../work";
import { ProjectBugs } from "./project-bugs";
import { ProjectTools } from "./project-tools";
import { TaskPart } from "./task-part";

/**
 * One open project: its tracks (or its tasks, when it has none), a track's tasks, a task's steps, and beside them its
 * bugs, its conversation and one node for its other things. Everything is loaded once with the project, so opening a
 * track or a task inside it is instant; what is written (a task, a track, a step) is written in a small window beside
 * the node it is for. Only a project with many tasks also has a search and its late, blocked and waiting tasks apart.
 */
export function ProjectPart({ id, summary, taskId, finding }: { id: number; summary?: ProjectSummary; taskId: number | null; /** Whether the task is one of this project's is not known yet. */ finding?: boolean }) {
  const { here, go } = useMap();
  const f = useFmt();
  const { tr, lang } = f;
  const user = useUser();
  const today = todayIso();
  const bugsOn = useBugsOn(user);
  const live = useSiteLive();
  const load = useLoad(async () => {
    const [project, users, tasks, sprints, tracks, steps, bugs] = await Promise.all([
      projectsApi.project(id),
      authApi.users(),
      tasksApi.tasks(id),
      projectsApi.sprints(id),
      // A server without tracks or steps yet: the project still opens, with its tasks.
      orNothing(tasksApi.epics(id), null),
      orNothing(tasksApi.projectSubtasks(id), null),
      // No bugs for this person (or switched off): no node. They could not be loaded: the node says so.
      bugsOn ? orFailed(bugsApi.bugs({ project_id: id }), null) : { data: null, failed: false },
    ]);
    return { project, users, tasks, sprints, tracks: tracks ?? [], hasTracks: tracks !== null, steps: steps ?? [], hasSteps: steps !== null, bugs };
  }, [id, bugsOn]);
  const data = load.data;
  const people = useMemo(() => new Map((data?.users ?? []).map((u) => [u.id, u])), [data?.users]);
  const task = taskId ? data?.tasks.find((t) => t.id === taskId) : undefined;
  const asked = here.query.get("track");
  const filter = useMemo(() => (data && !taskId ? filterOf(here, data.project, people, f, today) : null), [here, data, people, f, today, taskId]);
  // Several of a track's tasks at once hang under the track; the whole project's are one of its tools.
  const several = !taskId && asked !== null && here.query.get("open") === "tasks";
  const tool = taskId || several ? null : toolOf(here);
  const about = useMemo<MapNode>(() => {
    const inside = [
      tr("الملفات", "Files"),
      tr("الأعضاء", "members"),
      !!data?.tasks.length && tr("الجدول الزمني", "timeline"),
      data?.project.uses_sprints && tr("الدورات", "sprints"),
      data && canManageProject(user, data.project) && tr("الإعدادات", "settings"),
    ];
    return { key: "about", label: tr("أدوات المشروع", "Project tools"), href: `${projectHref(id)}?open=about`, note: inside.filter(Boolean).join(tr("، ", ", ")), weight: 0.35, face: <FolderOpen />, keep: true };
  }, [id, tr, data, user]);
  const bugs = useMemo(() => (data && (data.bugs.data || data.bugs.failed) ? bugsNode(id, data.bugs.data, f, today) : null), [data, id, f, today]);

  // What is being written (or searched), and beside which node.
  const [writing, setWriting] = useAsked<"task" | "track" | "edit-track" | "find">();

  const levels = useMemo<MapLevel[]>(() => {
    const self: MapNode = {
      key: `p${id}`,
      label: data ? nameOf(data.project, lang) : summary ? nameOf(summary, lang) : tr("مشروع", "Project"),
      href: projectHref(id),
      weight: 0.7,
      ...(summary?.tasks_total ? { ring: summary.tasks_done / summary.tasks_total, face: f.pct(summary.tasks_done / summary.tasks_total) } : {}),
    };
    if (!data) {
      // Refused or gone: trying again gives the same answer.
      const gone = load.state.status === "error" && load.state.error instanceof ApiError && [403, 404].includes(load.state.error.status);
      return [{ node: self, nodes: [], state: gone ? "ready" : load.state.status === "error" ? "error" : "loading", retry: load.reload, empty: tr("هذا المشروع غير موجود، أو لست من أعضائه.", "This project doesn't exist, or you are not in it.") }];
    }
    const { project, tasks, tracks } = data;
    const mayTask = canAddTasks(user, project) && project.state !== "done";
    const mayTrack = data.hasTracks && canManageEpics(user, project) && project.state !== "done";
    const plusTask: MapNode = { key: "new-task", label: tr("مهمة جديدة", "New task"), weight: 0.3, look: "add", keep: true, press: () => setWriting("task") };
    const loose = tasksOf(NO_EPIC, tasks, tracks);
    const find = findNode(f, () => setWriting("find"));

    const nodes: MapNode[] = [];
    if (tracks.length) {
      for (const t of tracks) nodes.push(trackNode(project, t, tasksOf(t.id, tasks, tracks), f, today));
      if (loose.length) nodes.push(trackNode(project, null, loose, f, today));
    } else nodes.push(...taskNodes(project, tasks, people, f, today));
    nodes.push(...showNodes(project, tasks, f, today));
    if (tasks.length > MANY) nodes.push(find);
    if (bugs) nodes.push(bugs);
    if (canTakePart(user, project) && featureOn(live, "chat", user.role)) nodes.push({ key: "chat", label: tr("محادثة المشروع", "Project chat"), href: `/chat/p-${id}`, weight: 0.35, face: <MessagesSquare />, keep: true });
    nodes.push(about);
    if (mayTrack && tracks.length < LIMITS.epics) nodes.push({ key: "new-track", label: tr("محور جديد", "New track"), weight: 0.3, look: "add", keep: true, press: () => setWriting("track") });
    if (mayTask) nodes.push(plusTask);
    const all: MapLevel[] = [
      {
        node: self,
        nodes,
        state: "ready",
        empty:
          project.state === "done"
            ? tr("انتهى هذا المشروع. ملفاته وملاحظات إغلاقه في «أدوات المشروع».", "This project has ended. Its files and closing notes are under “Project tools”.")
            : mayTask
              ? tr("لا مهام بعد. أضف أول مهمة.", "No tasks yet. Add the first one.")
              : tr("لا مهام في هذا المشروع بعد.", "No tasks in this project yet."),
      },
    ];

    if (tool) return [...all, { node: tool === "bugs" ? (bugs ?? { key: "bugs", label: tr("الأخطاء", "Bugs"), weight: 0.4 }) : about, nodes: [], state: "loading" }];
    if (filter) {
      const found = taskNodes(project, tasks.filter(filter.keep), people, f, today);
      return [...all, { node: { key: filter.key, label: filter.label, href: withQuery(here, {}), weight: 0.6, face: String(found.length) }, nodes: found.length > MANY ? [...found, find] : found, state: "ready", empty: tr("لا مهام هنا.", "No tasks here.") }];
    }

    const trackId = task ? (tracks.some((t) => t.id === task.epic_id) ? task.epic_id! : NO_EPIC) : asked !== null ? Number(asked) : null;
    const track = trackId ? tracks.find((t) => t.id === trackId) : undefined;
    if (trackId !== null && tracks.length && (track || trackId === NO_EPIC)) {
      const inside = tasksOf(trackId, tasks, tracks);
      const own = taskNodes(project, inside, people, f, today);
      if (inside.length > MANY) own.push(find);
      const change = severalNode(`${trackHref(id, trackId)}&open=tasks`, f);
      if (mayChangeSeveral(user, project, inside)) own.push(change);
      if (mayTrack && track) own.push({ key: "edit-track", label: tr("تعديل المحور", "Edit the track"), weight: 0.2, face: <Pencil />, keep: true, press: () => setWriting("edit-track") });
      if (mayTask) own.push(plusTask);
      all.push({ node: trackNode(project, track ?? null, inside, f, today), nodes: own, state: "ready", empty: tr("لا مهام في هذا المحور بعد.", "No tasks in this track yet.") });
      if (several && own.includes(change)) all.push({ node: change, nodes: [], state: "ready" });
    }

    if (taskId && !task) all.push({ node: { key: `k${taskId}`, label: tr("مهمة", "Task"), weight: 0.6 }, nodes: [], state: finding ? "loading" : "ready", empty: tr("هذه المهمة لم تعد في المشروع.", "This task is no longer in the project.") });
    return all;
  }, [id, data, summary, load.state, load.reload, lang, tr, f, user, live, people, today, tool, filter, here, asked, several, taskId, task, about, bugs, finding, setWriting]);
  useLevels(2, levels);

  if (!data) return null;
  const { project, users, sprints, tracks } = data;
  const track = tracks.find((t) => t.id === (task ? task.epic_id : Number(asked)));
  const close = () => setWriting(null);
  const open = levels[levels.length - 1];
  return (
    <>
      {tool === "bugs" && <ProjectBugs node={bugs} project={project} users={users} tasks={data.tasks} bugs={data.bugs.data} failed={data.bugs.failed} retry={load.reload} />}
      {tool && tool !== "bugs" && <ProjectTools node={about} tool={tool} project={project} users={users} sprints={sprints} tasks={data.tasks} keep={filter?.keep} />}
      {several && open.node.key === "several" && (
        <MapWindow title={tr(`غيّر عدة مهام: ${track?.title ?? tr("بلا محور", "No track")}`, `Change several: ${track?.title ?? "No track"}`)} size="page" onClose={() => go(trackHref(id, Number(asked)))}>
          <ProjectTaskList project={project} tasks={tasksOf(Number(asked), data.tasks, tracks)} allTasks={data.tasks} users={users} />
        </MapWindow>
      )}
      <NearNode node="find">
        {writing === "find" && (
          <FindDialog
            // On the project itself every task of it is searched, whatever track it is in.
            list={findable(levels.length === 1 ? taskNodes(project, data.tasks, people, f, today) : open.nodes)}
            label={tr("ابحث في المهام", "Search the tasks")}
            placeholder={tr("اسم المهمة أو رقمها أو صاحبها", "A task's name, number or person")}
            onClose={close}
          />
        )}
      </NearNode>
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
