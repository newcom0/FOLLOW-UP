"use client";

import { FolderCheck, LayoutTemplate } from "lucide-react";
import { useMemo, useState } from "react";
import { authApi } from "@/features/auth";
import { canCreateProject, canUseTemplates, NewProjectDialog, projectsApi, type ProjectSummary } from "@/features/projects";
import { tasksApi } from "@/features/tasks";
import { useFmt } from "@/shared/lib/i18n";
import { useUser } from "@/shared/lib/session";
import { useMay } from "@/shared/lib/site";
import { useLoad } from "@/shared/lib/use-load";
import { today as todayIso } from "@/shared/lib/utils";
import { NearNode, type MapLevel, type MapNode } from "@/shared/ui";
import { useLevels, useMap, type BranchProps } from "../map-context";
import { PageWindow } from "../page-window";
import { projectNode } from "../work";
import { ProjectPart } from "./project-part";

/** Which project an address is about: /projects/3, or a task or a bug of one (`?project=`). */
const projectOf = (path: string, query: URLSearchParams) => Number(/^\/projects\/(\d+)/.exec(path)?.[1] ?? query.get("project")) || null;

/**
 * The projects on the map: each is a node, and an open one holds its tracks, a track its tasks and a task its steps
 * (project-part.tsx). A new project is made in a small window beside its "+" node.
 */
export function ProjectsBranch({ node }: BranchProps) {
  const { here, go } = useMap();
  const f = useFmt();
  const { tr } = f;
  const user = useUser();
  const may = useMay();
  const load = useLoad(async () => {
    const [projects, users] = await Promise.all([projectsApi.projects(), authApi.users()]);
    return { projects, users };
  });
  const [making, setMaking] = useState(false);
  const { path, query } = here;
  const templates = path === "/templates";
  const taskId = Number(/^\/tasks\/(\d+)/.exec(path)?.[1]) || null;
  const projectId = projectOf(path, query);
  const finished = !projectId && !taskId && !templates && query.get("show") === "done";
  const canMake = canCreateProject(user) && may(user, "create_project");
  const today = todayIso();

  const levels = useMemo<MapLevel[]>(() => {
    const list = load.data?.projects ?? [];
    const open = list.filter((p) => p.state !== "done");
    const done = list.filter((p) => p.state === "done");
    const nodes: MapNode[] = attentionFirst(open).map((p) => projectNode(p, f, today));
    const completed: MapNode = { key: "done", label: tr("المكتملة", "Completed"), href: "/?show=done", note: String(done.length), weight: 0.2, face: <FolderCheck />, keep: true };
    const patterns: MapNode = { key: "templates", label: tr("القوالب", "Templates"), href: "/templates", weight: 0.2, face: <LayoutTemplate />, keep: true };
    if (done.length) nodes.push(completed);
    if (canUseTemplates(user)) nodes.push(patterns);
    if (canMake) nodes.push({ key: "new-project", label: tr("مشروع جديد", "New project"), weight: 0.3, look: "add", keep: true, press: () => setMaking(true) });
    const first: MapLevel = {
      node: { ...node, href: "/" },
      nodes,
      state: load.state.status,
      retry: load.reload,
      empty: canMake ? tr("لا مشاريع بعد. ابدأ بمشروع جديد.", "No projects yet. Start with a new one.") : tr("لا مشاريع بعد.", "No projects yet."),
    };
    if (finished) return [first, { node: completed, nodes: done.map((p) => projectNode(p, f, today)), state: load.state.status, empty: tr("لا مشاريع مكتملة.", "No completed projects.") }];
    if (templates) return [first, { node: patterns, nodes: [], state: "ready" }];
    return [first];
  }, [load.data, load.state.status, load.reload, node, f, tr, user, canMake, finished, templates, today]);
  useLevels(1, levels);

  return (
    <>
      {canMake && load.data && (
        <NearNode node="new-project">
          <NewProjectDialog open={making} onClose={() => setMaking(false)} user={user} people={load.data.users} onCreated={(p) => go(`/projects/${p.id}`)} />
        </NearNode>
      )}
      {templates && <PageWindow title={tr("القوالب", "Templates")} back="/" />}
      {projectId ? <ProjectPart key={projectId} id={projectId} summary={load.data?.projects.find((p) => p.id === projectId)} taskId={taskId} /> : taskId && <TaskHome key={taskId} id={taskId} projects={load.data?.projects} />}
    </>
  );
}

const attentionFirst = (list: ProjectSummary[]) => [...list].sort((a, b) => Number(b.tasks_late + b.tasks_blocked > 0) - Number(a.tasks_late + a.tasks_blocked > 0) || b.tasks_total - a.tasks_total);

/** A task opened by its own address (a link, a notification): the task first, which says where it hangs. */
function TaskHome({ id, projects }: { id: number; projects?: ProjectSummary[] }) {
  const { tr } = useFmt();
  const load = useLoad(() => tasksApi.task(id), [id]);
  const project = load.data?.project_id;
  const waiting = useMemo<MapLevel[]>(
    () => [{ node: { key: `k${id}`, label: load.data?.title ?? tr("مهمة", "Task"), weight: 0.6 }, nodes: [], state: load.state.status === "error" ? "error" : "loading", retry: load.reload }],
    [id, load.data?.title, load.state.status, load.reload, tr],
  );
  return project ? <ProjectPart key={project} id={project} summary={projects?.find((p) => p.id === project)} taskId={id} /> : <Waiting levels={waiting} />;
}

function Waiting({ levels }: { levels: MapLevel[] }) {
  useLevels(2, levels);
  return null;
}
