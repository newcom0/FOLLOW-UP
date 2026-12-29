"use client";

import { MessagesSquare, Pencil } from "lucide-react";
import { useMemo } from "react";
import { authApi } from "@/features/auth";
import { bugsApi, useBugsOn } from "@/features/bugs";
import { canManageProject, isFinished, projectsApi, type ProjectSummary } from "@/features/projects";
import { canAddTasks, canManageEpics, EpicForm, LIMITS, NO_EPIC, ProjectTaskList, TaskForm, tasksApi, tasksOf } from "@/features/tasks";
import { ApiError } from "@/shared/api";
import { canTakePart } from "@/shared/lib/access";
import { useFmt } from "@/shared/lib/i18n";
import { useMarkedProjects } from "@/shared/lib/marked-projects";
import { useUser } from "@/shared/lib/session";
import { featureOn, useSiteLive } from "@/shared/lib/site";
import { useLoad } from "@/shared/lib/use-load";
import { today as todayIso } from "@/shared/lib/utils";
import { MapWindow, NearNode, type MapLevel, type MapNode } from "@/shared/ui";
import { nameOf } from "../faces";
import { orFailed, orNothing } from "../failed";
import { FindDialog } from "../find-dialog";
import { useFinish } from "../finish-dialog";
import { useAsked, useLevels, useMap } from "../map-context";
import { withQuery } from "../place";
import { bugsNode, mayChangeSeveral, severalNode, toolOf } from "../project-things";
import { completedNode, filterOf, findable, findNode, MANY, projectHref, showNodes, starOf, taskHref, taskNodes, toolsNode, trackHref, trackNode, wantsDone } from "../work";
import { ProjectBugs } from "./project-bugs";
import { ProjectTools } from "./project-tools";
import { TaskPart } from "./task-part";

/**
 * One open project: only its tracks, a track only its tasks, a task its sub-tasks (Yasser, 27 December 2026). What is
 * completed stands behind one node on each of these levels, and everything else a project has (its board, bugs, chat,
 * files, people…) behind "Project tools". Inside something that is completed itself all of it shows at once: there is
 * nothing to sort. Everything is loaded once with the project, so opening a track or a task inside it is instant; what is
 * written (a task, a track, a step) is written in a small window beside the node it is for.
 */
export function ProjectPart({ depth, id, summary, taskId, finding }: { /** Where it stands on the map: under the projects, or under the completed ones. */ depth: number; id: number; summary?: ProjectSummary; taskId: number | null; /** Whether the task is one of this project's is not known yet. */ finding?: boolean }) {
  const { here, go } = useMap();
  const f = useFmt();
  const { tr, lang } = f;
  const user = useUser();
  const today = todayIso();
  const bugsOn = useBugsOn(user);
  const chatOn = featureOn(useSiteLive(), "chat", user.role);
  const load = useLoad(async () => {
    const [project, users, tasks, tracks, steps, bugs] = await Promise.all([
      projectsApi.project(id),
      authApi.users(),
      tasksApi.tasks(id),
      // A server without tracks or steps yet: the project still opens, with its tasks.
      orNothing(tasksApi.epics(id), null),
      orNothing(tasksApi.projectSubtasks(id), null),
      // No bugs for this person (or switched off): no node. They could not be loaded: the node says so.
      bugsOn ? orFailed(bugsApi.bugs({ project_id: id }), null) : { data: null, failed: false },
    ]);
    return { project, users, tasks, tracks: tracks ?? [], hasTracks: tracks !== null, steps: steps ?? [], hasSteps: steps !== null, bugs };
  }, [id, bugsOn]);
  const data = load.data;
  const people = useMemo(() => new Map((data?.users ?? []).map((u) => [u.id, u])), [data?.users]);
  const task = taskId ? data?.tasks.find((t) => t.id === taskId) : undefined;
  const asked = here.query.get("track");
  const filter = useMemo(() => (data && !taskId ? filterOf(here, data.project, people, f, today) : null), [here, data, people, f, today, taskId]);
  // Several of a track's tasks at once hang under the track; the whole project's are one of its tools.
  const several = !taskId && asked !== null && here.query.get("open") === "tasks";
  const ofTrack = !taskId && asked !== null && (several || here.query.get("open") === "tools");
  const tool = taskId || ofTrack ? null : toolOf(here);
  const showDone = !taskId && !tool && wantsDone(here);
  const bugs = useMemo(() => (data && (data.bugs.data || data.bugs.failed) ? bugsNode(id, data.bugs.data, f, today) : null), [data, id, f, today]);
  const about = useMemo<MapNode>(
    () => ({
      ...toolsNode(tr("أدوات المشروع", "Project tools"), `${projectHref(id)}?open=about`, [tr("اللوحة", "Board"), !!bugs && tr("الأخطاء", "bugs"), tr("الملفات", "files"), data && canManageProject(user, data.project) ? tr("الإعدادات", "settings") : tr("الأعضاء", "members")], f),
      alert: !!bugs?.alert,
    }),
    [id, tr, f, data, user, bugs],
  );

  // What is being written (or searched), and beside which node.
  const [writing, setWriting] = useAsked<"task" | "track" | "edit-track" | "find">();
  const { drop, dialog } = useFinish();
  const marks = useMarkedProjects();

  const levels = useMemo<MapLevel[]>(() => {
    const self: MapNode = {
      key: `p${id}`,
      label: data ? nameOf(data.project, lang) : summary ? nameOf(summary, lang) : tr("مشروع", "Project"),
      href: projectHref(id),
      weight: 0.7,
      ...(summary?.tasks_total ? { ring: summary.tasks_done / summary.tasks_total, face: f.pct(summary.tasks_done / summary.tasks_total) } : {}),
      // Its star is there without a mouse too, now that it is open: a phone highlights it here.
      mark: (data || summary) && starOf(data?.project ?? summary!, marks, f),
    };
    if (!data) {
      // Refused or gone: trying again gives the same answer.
      const gone = load.state.status === "error" && load.state.error instanceof ApiError && [403, 404].includes(load.state.error.status);
      return [{ node: self, nodes: [], state: gone ? "ready" : load.state.status === "error" ? "error" : "loading", retry: load.reload, empty: tr("هذا المشروع غير موجود، أو لست من أعضائه.", "This project doesn't exist, or you are not in it.") }];
    }
    const { project, tasks, tracks } = data;
    const mayTask = canAddTasks(user, project) && project.state !== "done";
    const mayTrack = data.hasTracks && canManageEpics(user, project) && project.state !== "done";
    const finished = project.state === "done";
    const plusTask: MapNode = { key: "new-task", label: tr("مهمة جديدة", "New task"), weight: 0.3, look: "add", keep: true, press: () => setWriting("task") };
    const loose = tasksOf(NO_EPIC, tasks, tracks);
    const find = findNode(f, () => setWriting("find"));

    // A track is completed when every task in it is; the tasks in no track are one more, last.
    const groups = tracks.map((t) => ({ track: t as typeof t | null, inside: tasksOf(t.id, tasks, tracks) }));
    if (loose.length) groups.push({ track: null, inside: loose });
    const all = groups.map(({ track, inside }) => {
      const node = trackNode(project, track, inside, f, today, people);
      const over = inside.length > 0 && inside.every((t) => isFinished(project, t));
      return { node: over || finished ? node : { ...node, finish: drop({ what: "track", project, name: node.label, tasks: inside }) }, over };
    });
    const [open, over] = finished ? [all, []] : [all.filter((g) => !g.over), all.filter((g) => g.over)];
    const doneTracks = completedNode("track", over.length, `${projectHref(id)}?done=1`, f);
    const nodes = open.map((g) => g.node);
    if (all.length && !finished) nodes.push(doneTracks);
    // Beside the project itself, not behind its tools: the CEO looked for it here (TSK-1501, 29 December 2026).
    if (canTakePart(user, project) && chatOn) nodes.push({ key: "chat", label: tr("محادثة المشروع", "Project chat"), note: tr("مع كل الفريق", "With the whole team"), href: `/chat/p-${id}`, weight: 0.6, face: <MessagesSquare />, keep: true });
    nodes.push(about);
    if (mayTrack && tracks.length < LIMITS.epics) nodes.push({ key: "new-track", label: tr("محور جديد", "New track"), weight: 0.3, look: "add", keep: true, press: () => setWriting("track") });
    // Nothing in it yet: the first task has no track to be written in.
    if (mayTask && !all.length) nodes.push(plusTask);
    const levels: MapLevel[] = [
      {
        node: self,
        nodes,
        state: "ready",
        empty:
          project.state === "done"
            ? tr("انتهى هذا المشروع. ملفاته وملاحظات إغلاقه في «أدوات المشروع».", "This project has ended. Its files and closing notes are under “Project tools”.")
            : mayTask
              ? tr("لا محاور بعد. أضف أول محور أو أول مهمة.", "No tracks yet. Add the first track or task.")
              : tr("لا محاور في هذا المشروع بعد.", "No tracks in this project yet."),
      },
    ];

    // Its tools put themselves on the map (project-tools.tsx); until then its node waits.
    if (tool || filter) return [...levels, { node: about, nodes: [], state: "loading" }];

    const underDone: MapLevel = { node: doneTracks, nodes: over.map((g) => g.node), state: "ready", empty: tr("لا محاور مكتملة بعد. يصير المحور هنا حين تكتمل كل مهامه.", "No completed tracks yet. A track comes here when all its tasks are done.") };
    const trackId = task ? (tracks.some((t) => t.id === task.epic_id) ? task.epic_id! : NO_EPIC) : asked !== null ? Number(asked) : null;
    const track = trackId ? tracks.find((t) => t.id === trackId) : undefined;
    if (trackId === null && showDone && !finished) levels.push(underDone);
    if (trackId !== null && (track || trackId === NO_EPIC)) {
      const inside = tasksOf(trackId, tasks, tracks);
      const self = trackNode(project, track ?? null, inside, f, today, people);
      const direct = finished || self.look === "done";
      if (over.some((g) => g.node.key === self.key)) levels.push(underDone);
      const [left, ended] = direct ? [inside, []] : [inside.filter((t) => !isFinished(project, t)), inside.filter((t) => isFinished(project, t))];
      const base = trackHref(id, trackId);
      const doneTasks = completedNode("task", ended.length, `${base}&done=1`, f);
      // What can be done with the track itself.
      const change = severalNode(`${base}&open=tasks`, f);
      const things: MapNode[] = [];
      if (mayTrack && track) things.push({ key: "edit-track", label: tr("تعديل المحور", "Edit the track"), note: tr("الاسم والمسؤول", "Name and lead"), weight: 0.4, face: <Pencil />, press: () => setWriting("edit-track") });
      if (mayChangeSeveral(user, project, inside)) things.push({ ...change, weight: 0.4, keep: undefined });
      const tools = toolsNode(tr("أدوات المحور", "Track tools"), `${base}&open=tools`, things.map((n) => n.label), f);

      const own = taskNodes(project, left, people, f, today, direct ? undefined : (task) => drop({ what: "task", project, task }));
      if (left.length > MANY) own.push(find);
      if (inside.length && !direct) own.push(doneTasks);
      if (things.length) own.push(tools);
      if (mayTask) own.push(plusTask);
      levels.push({ node: self, nodes: own, state: "ready", empty: tr("لا مهام في هذا المحور بعد.", "No tasks in this track yet.") });
      if (ofTrack && things.length) {
        levels.push({ node: tools, nodes: things, state: "ready" });
        const list = several && things.find((n) => n.key === change.key);
        if (list) levels.push({ node: list, nodes: [], state: "ready" });
      } else if (!direct && (task ? isFinished(project, task) : showDone)) {
        const nodes = taskNodes(project, ended, people, f, today);
        levels.push({ node: doneTasks, nodes: nodes.length > MANY ? [...nodes, find] : nodes, state: "ready", empty: tr("لا مهام مكتملة في هذا المحور بعد.", "No completed tasks in this track yet.") });
      }
    }

    if (taskId && !task) levels.push({ node: { key: `k${taskId}`, label: tr("مهمة", "Task"), weight: 0.6 }, nodes: [], state: finding ? "loading" : "ready", empty: tr("هذه المهمة لم تعد في المشروع.", "This task is no longer in the project.") });
    return levels;
  }, [id, data, summary, load.state, load.reload, lang, tr, f, user, people, today, tool, filter, asked, several, ofTrack, showDone, taskId, task, about, finding, setWriting, drop, marks, chatOn]);
  useLevels(depth, levels);

  // What the project has beside its tracks, behind its tools (project-tools.tsx puts them on the map).
  const more = useMemo<MapNode[]>(() => {
    if (!data) return [];
    return [...(bugs ? [bugs] : []), ...showNodes(data.project, data.tasks, f, today)];
  }, [data, bugs, f, today]);
  const found = useMemo<MapLevel | undefined>(() => {
    if (!data || !filter || tool) return undefined;
    const nodes = taskNodes(data.project, data.tasks.filter(filter.keep), people, f, today);
    return { node: { key: filter.key, label: filter.label, href: withQuery(here, {}), weight: 0.6, face: String(nodes.length) }, nodes, state: "ready", empty: tr("لا مهام هنا.", "No tasks here.") };
  }, [data, filter, tool, people, f, today, here, tr]);

  if (!data) return null;
  const { project, users, tracks } = data;
  const track = tracks.find((t) => t.id === (task ? task.epic_id : Number(asked)));
  const close = () => setWriting(null);
  const open = levels[levels.length - 1];
  return (
    <>
      {tool === "bugs" && <ProjectBugs depth={depth + 2} node={bugs} project={project} users={users} tasks={data.tasks} bugs={data.bugs.data} failed={data.bugs.failed} retry={load.reload} />}
      {(tool || found) && <ProjectTools depth={depth + 1} node={about} tool={tool ?? "found"} more={more} found={found} project={project} users={users} tasks={data.tasks} />}
      {several && open.node.key === "several" && (
        <MapWindow title={tr(`غيّر عدة مهام: ${track?.title ?? tr("بلا محور", "No track")}`, `Change several: ${track?.title ?? "No track"}`)} size="page" onClose={() => go(trackHref(id, Number(asked)))}>
          <ProjectTaskList project={project} tasks={tasksOf(Number(asked), data.tasks, tracks)} allTasks={data.tasks} users={users} />
        </MapWindow>
      )}
      {dialog}
      <NearNode node="find">
        {writing === "find" && (
          <FindDialog
            list={findable(open.nodes)}
            label={tr("ابحث في المهام", "Search the tasks")}
            placeholder={tr("اسم المهمة أو رقمها أو صاحبها", "A task's name, number or person")}
            onClose={close}
          />
        )}
      </NearNode>
      <NearNode node="new-task">
        <TaskForm open={writing === "task"} onClose={close} onSaved={close} project={project} members={users} epics={data.hasTracks ? tracks : undefined} epicId={track?.id} />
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
      {task && <TaskPart key={task.id} depth={depth + levels.length} task={task} project={project} users={users} steps={data.hasSteps ? data.steps : null} href={taskHref(task)} />}
    </>
  );
}
