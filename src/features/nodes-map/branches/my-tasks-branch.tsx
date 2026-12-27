"use client";

import { BadgeCheck } from "lucide-react";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useState } from "react";
import { authApi } from "@/features/auth";
import { projectsApi } from "@/features/projects";
import { NewTaskIn, tasksApi } from "@/features/tasks";
import { ApiError } from "@/shared/api";
import { isCeo } from "@/shared/lib/access";
import { arN, enN, W } from "@/shared/lib/count-words";
import { useFmt } from "@/shared/lib/i18n";
import { useUser } from "@/shared/lib/session";
import { useLoad } from "@/shared/lib/use-load";
import { today as todayIso } from "@/shared/lib/utils";
import { NearNode, type MapLevel, type MapNode } from "@/shared/ui";
import { nameOf } from "../faces";
import { orFailed, orNothing } from "../failed";
import { FindDialog } from "../find-dialog";
import { useFinish } from "../finish-dialog";
import { useAsked, useLevels, useMap, type BranchProps } from "../map-context";
import { addsIn, approvesIn, fromSeveral, MY_TASKS, myTaskHref, myTaskNode, splitMine, waitsForApproval } from "../my-tasks";
import { completedNode, findable, findNode, MANY, taskHref } from "../work";
import { TaskPart } from "./task-part";

/** Nobody gives the CEO tasks (the node is not in their map): an old link takes them to today, as on the page before. */
export function MyTasksBranch(props: BranchProps) {
  const user = useUser();
  const router = useRouter();
  const { here } = useMap();
  const away = isCeo(user) ? (here.path.startsWith("/tasks/") ? here.path : "/dashboard") : null;
  useEffect(() => {
    if (away) router.replace(away);
  }, [away, router]);
  return away ? null : <MyTasks {...props} />;
}

/**
 * Everything given to me, in every project, as nodes at once: the late ones first, then day by day. The finished ones
 * are behind one node, and so are the tasks of others that wait for my word. A new task asks which project first.
 */
function MyTasks({ node }: BranchProps) {
  const { here, go } = useMap();
  const f = useFmt();
  const { tr, lang } = f;
  const user = useUser();
  const today = todayIso();
  const load = useLoad(async () => {
    const [tasks, projects] = await Promise.all([tasksApi.myTasks(), projectsApi.projects()]);
    // Whoever runs or leads a project says whether a finished task really is.
    const mine = approvesIn(user, projects);
    const [users, ...lists] = await Promise.all([mine.length ? authApi.users() : [], ...mine.map((p) => orFailed(tasksApi.tasks(p.id), []))]);
    return { tasks, projects, users, waiting: lists.flatMap((l) => l.data).filter(waitsForApproval), missed: lists.some((l) => l.failed) };
  }, [user.id]);
  const taskId = Number(/^\/tasks\/(\d+)/.exec(here.path)?.[1]) || null;
  const show = taskId ? null : here.query.get("show");
  const choosing = !taskId && here.query.get("open") === "new";
  const [writing, setWriting] = useState<{ project: number; near: string } | null>(null);
  const [finding, setFinding] = useAsked<"find">();
  const { drop, dialog } = useFinish();

  const levels = useMemo<MapLevel[]>(() => {
    const self: MapNode = { ...node, label: node.label || tr("مهامي", "My tasks"), href: MY_TASKS };
    const { tasks, projects, waiting, users, missed } = load.data ?? { tasks: [], projects: [], waiting: [], users: [], missed: false };
    const { open, done } = splitMine(tasks, projects);
    const people = new Map(users.map((u) => [u.id, u]));
    const adds = addsIn(user, projects);
    const named = fromSeveral([...open, ...done].map((m) => m.task));
    // A long list can be searched.
    const withFind = (list: MapNode[]) => (list.length > MANY ? [...list, findNode(f, () => setFinding("find"))] : list);
    const nodes = withFind(open.map((m) => ({ ...myTaskNode(m, f, today, { named }), finish: drop({ what: "task", project: m.project, task: m.task }) })));
    const word: MapNode = { key: "approvals", label: tr("تنتظر موافقتك", "Waiting for you"), href: `${MY_TASKS}?show=approvals`, note: missed ? tr("تعذّر تحميلها", "Could not be loaded") : tr(arN(waiting.length, W.task), enN(waiting.length, W.task)), weight: 0.55, face: <BadgeCheck />, keep: true };
    const old = completedNode("task", done.length, `${MY_TASKS}?show=done`, f);
    const plus: MapNode = { key: "new-task", label: tr("مهمة جديدة", "New task"), weight: 0.3, look: "add", keep: true, ...(adds.length === 1 ? { press: () => setWriting({ project: adds[0].id, near: "new-task" }) } : { href: `${MY_TASKS}?open=new` }) };
    if (waiting.length || missed) nodes.push(word);
    if (tasks.length) nodes.push(old);
    if (adds.length) nodes.push(plus);
    const first: MapLevel = {
      node: self,
      nodes,
      state: load.state.status,
      retry: load.reload,
      empty: tasks.length ? tr("أنجزت كل مهامك.", "All your tasks are done.") : tr("لا مهام لك الآن. حين يسند إليك أحد مهمة، تظهر هنا.", "No tasks for you now. When someone gives you a task, it shows here."),
    };
    if (!load.data) return [first];
    if (show === "done") return [first, { node: old, nodes: withFind(done.map((m) => myTaskNode(m, f, today, { named }))), state: "ready", empty: tr("لم تكمل أي مهمة بعد.", "You have not finished a task yet.") }];
    if (show === "approvals") {
      const list = waiting.flatMap((task) => projects.filter((p) => p.id === task.project_id).map((project) => ({ task, project })));
      const others = withFind(list.map((m) => myTaskNode(m, f, today, { whose: people, named: fromSeveral(waiting) })));
      return [first, { node: word, nodes: others, state: missed ? "error" : "ready", retry: load.reload, empty: tr("لا شيء ينتظر موافقتك.", "Nothing waits for you.") }];
    }
    if (choosing)
      return [
        first,
        {
          node: { ...plus, label: tr("في أي مشروع؟", "In which project?") },
          nodes: adds.map((p) => ({ key: `in${p.id}`, label: nameOf(p, lang), note: tr("أضف المهمة هنا", "Add the task here"), weight: 0.5, look: "add", press: () => setWriting({ project: p.id, near: `in${p.id}` }) })),
          state: "ready",
          empty: tr("لا مشروع تستطيع أن تضيف إليه مهمة.", "There is no project you can add a task to."),
        },
      ];
    return [first];
  }, [node, load.data, load.state.status, load.reload, f, tr, lang, user, today, show, choosing, setFinding, drop]);
  useLevels(1, levels);

  const close = useCallback(() => setWriting(null), []);
  return (
    <>
      {taskId && <MyTask key={taskId} id={taskId} />}
      {dialog}
      <NearNode node="find">
        {finding && <FindDialog list={findable(levels[levels.length - 1].nodes)} label={tr("ابحث في المهام", "Search the tasks")} placeholder={tr("اسم المهمة أو رقمها أو مشروعها", "A task's name, number or project")} onClose={() => setFinding(null)} />}
      </NearNode>
      <NearNode node={writing?.near}>
        {writing && (
          <NewTaskIn
            projectId={writing.project}
            assigneeId={user.id}
            onClose={close}
            onSaved={(t) => {
              close();
              go(t.assignee_id === user.id || t.helper_ids?.includes(user.id) ? myTaskHref(t.id) : taskHref(t));
            }}
          />
        )}
      </NearNode>
    </>
  );
}

/** A task opened from my list: its project is loaded for it, and it hangs here, not under the project. */
function MyTask({ id }: { id: number }) {
  const { tr } = useFmt();
  const load = useLoad(async () => {
    const task = await tasksApi.task(id);
    const [project, users, steps] = await Promise.all([projectsApi.project(task.project_id), authApi.users(), orNothing(tasksApi.subtasks(id), null)]);
    return { task, project, users, steps };
  }, [id]);
  const waiting = useMemo<MapLevel[]>(() => {
    const e = load.state.status === "error" ? load.state.error : null;
    const gone = e instanceof ApiError && [403, 404].includes(e.status);
    return [{ node: { key: `k${id}`, label: tr("مهمة", "Task"), weight: 0.6 }, nodes: [], state: gone ? "ready" : e ? "error" : "loading", retry: load.reload, empty: tr("هذه المهمة غير موجودة، أو لم تعد لك.", "This task doesn't exist, or it is no longer yours.") }];
  }, [id, load.state, load.reload, tr]);
  if (!load.data) return <Waiting levels={waiting} />;
  const { task, project, users, steps } = load.data;
  return <TaskPart depth={2} task={task} project={project} users={users} steps={steps} href={myTaskHref(id)} />;
}

function Waiting({ levels }: { levels: MapLevel[] }) {
  useLevels(2, levels);
  return null;
}
