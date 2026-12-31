"use client";

import { Bug as BugIcon, CircleAlert, Folder, FolderCheck, FolderOpen, FolderPen, FolderPlus, UserRound, Users } from "lucide-react";
import { useMemo, useState } from "react";
import { authApi } from "@/features/auth";
import { BUG_SHOWS, bugLateDays, bugsApi, isOpen, showsBug, useBugsOn, type Bug, type BugShow } from "@/features/bugs";
import { canCreateProject, fits, folderHref, foldersOf, FolderWindow, NewProjectDialog, PROJECT_SHOWS, PROJECT_STATE, projectsApi, putInFolder, useFolders, type ProjectFolder, type ProjectShow, type ProjectSummary } from "@/features/projects";
import { tasksApi } from "@/features/tasks";
import { ApiError } from "@/shared/api";
import { useFmt } from "@/shared/lib/i18n";
import { markedFirst, useMarkedProjects } from "@/shared/lib/marked-projects";
import { useUser } from "@/shared/lib/session";
import { arN, enN, W } from "@/shared/lib/count-words";
import { useMay } from "@/shared/lib/site";
import { useLoad } from "@/shared/lib/use-load";
import type { User } from "@/shared/api/types";
import type { Fmt } from "@/shared/lib/format";
import { today as todayIso } from "@/shared/lib/utils";
import { errorText, NearNode, useToast, type MapLevel, type MapNode } from "@/shared/ui";
import { nameOf, personFace } from "../faces";
import { orNothing } from "../failed";
import { useFinish } from "../finish-dialog";
import { useAsked, useLevels, useMap, type BranchProps } from "../map-context";
import { bugNodes, bugsNote } from "../project-things";
import { lateBugs } from "../words";
import { completedNode, projectHref, projectNode, toolsNode } from "../work";
import { ProjectPart } from "./project-part";

/** Which project an address is about: /projects/3, or a task or a bug of one (`?project=`). */
const projectOf = (path: string, query: URLSearchParams) => Number(/^\/projects\/(\d+)/.exec(path)?.[1] ?? query.get("project")) || null;

/**
 * The projects on the map: each is a node, and an open one holds its tracks, a track its tasks and a task its sub-tasks
 * (project-part.tsx). The completed ones have a place of their own beside them, and so do the tools that are for all of
 * them (every bug, the list). A new project is made in a small window beside its "+" node. The person's own folders
 * stand among the projects and hold the ones that were put in them: from the right-click menu, or pulled onto the folder.
 */
export function ProjectsBranch({ node }: BranchProps) {
  const { here, go } = useMap();
  const f = useFmt();
  const { tr } = f;
  const user = useUser();
  const may = useMay();
  const bugsOn = useBugsOn(user);
  const load = useLoad(async () => {
    const [projects, users] = await Promise.all([projectsApi.projects(), authApi.users()]);
    return { projects, users };
  });
  const toast = useToast();
  const folders = useFolders();
  const [making, setMaking] = useAsked<"new" | "folder" | "folder-edit">();
  const { drop, dialog } = useFinish();
  const marks = useMarkedProjects();
  const { path, query } = here;
  const taskId = Number(/^\/tasks\/(\d+)/.exec(path)?.[1]) || null;
  const bugId = Number(/^\/bugs\/(\d+)/.exec(path)?.[1]) || null;
  // A task or a bug opened by its own address (a link, a notification): it says which project it hangs in.
  const said = projectOf(path, query);
  const lost = said ? null : taskId ? `task-${taskId}` : bugId ? `bug-${bugId}` : null;
  const finder = useLoad<{ of: string | null; project?: number; error?: unknown }>(async () => {
    if (!lost) return { of: null };
    try {
      return { of: lost, project: (taskId ? await tasksApi.task(taskId) : await bugsApi.bug(bugId!)).project_id };
    } catch (error) {
      return { of: lost, error };
    }
  }, [lost]);
  const found = lost && finder.data?.of === lost ? finder.data : null;
  const sure = said ?? found?.project ?? null;
  // A link from one task to another: the open project stays on the map while the other one says where it hangs.
  const [last, setLast] = useState<number | null>(null);
  const next = sure ?? (lost ? last : null);
  if (next !== last) setLast(next);
  const projectId = sure ?? (lost && !found ? last : null);
  // Every project's bugs together: a link from the reports ("/bugs?show=late").
  const allBugs = path === "/bugs" && !said;
  const bugs = useLoad(() => (allBugs ? orNothing(bugsApi.bugs(), []) : Promise.resolve(null)), [allBugs]);
  const asked = query.get("show") as BugShow | null;
  const show: BugShow = asked && BUG_SHOWS.includes(asked) ? asked : "open";
  const byPerson = query.get("by") === "person";
  const person = query.get("person");
  // The same links as the project list of the other designs: only the active, the paused, the completed ones…
  const only = !projectId && !lost && !allBugs ? (PROJECT_SHOWS.find((s) => s && s === query.get("show")) ?? null) : null;
  const canMake = canCreateProject(user) && may(user, "create_project");
  const today = todayIso();

  const summary = projectId ? load.data?.projects.find((p) => p.id === projectId) : undefined;
  const finished = summary?.state === "done";
  // The folder that is open (?folder=2). An open project hangs in the one it was opened from; else a priority stands among
  // the projects themselves, and any other in the first of its folders. A completed one hangs from its own place.
  const asking = projectId || lost ? null : only || allBugs ? 0 : Number(query.get("folder")) || 0;
  const [from, setFrom] = useState(0);
  if (asking !== null && asking !== from) setFrom(asking);
  const homes = projectId && !finished ? foldersOf(folders, projectId) : [];
  const folder = asking !== null ? folders.find((x) => x.id === asking) : (homes.find((x) => x.id === from) ?? (projectId && marks.includes(projectId) ? undefined : homes[0]));

  const levels = useMemo<MapLevel[]>(() => {
    const list = load.data?.projects ?? [];
    const people = new Map((load.data?.users ?? []).map((u) => [u.id, u]));
    // Let go on a folder it goes in; on the completed ones it asks first.
    const put = (p: ProjectSummary) => (back: () => void, on: string) => {
      const into = folders.find((x) => folderKey(x) === on);
      if (!into) return drop({ what: "project", project: p })(back);
      const put = putInFolder(p.id, into.id);
      // A priority keeps its place on top.
      if (marks.includes(p.id)) back();
      put.then(
        () => toast(tr(`صار المشروع في مجلد «${into.name}».`, `The project is in the folder “${into.name}” now.`)),
        (e) => {
          back();
          toast(errorText(e, tr), "danger");
        },
      );
    };
    const circles = (some: ProjectSummary[]) => markedFirst(attentionFirst(some), marks).map((p): MapNode => ({ ...projectNode(p, f, today, people, marks), ...(p.state !== "done" && { finish: put(p) }) }));
    const of = (which: ProjectShow) => circles(list.filter((p) => fits(p, which)));
    const inside = (x: ProjectFolder) => list.filter((p) => fits(p, "") && x.projects.includes(p.id));
    const loose = circles(list.filter((p) => fits(p, "") && (marks.includes(p.id) || !foldersOf(folders, p.id).length)));
    // The priorities (also when they are in a folder), the folders, then the rest.
    const nodes: MapNode[] = [...loose.filter((n) => n.mark?.on), ...folders.map((x) => folderNode(x, inside(x), f)), ...loose.filter((n) => !n.mark?.on)];
    const done = of("done");
    const completed = completedNode("project", done.length, "/?show=done", f);
    if (list.length) nodes.push(completed);
    // The bugs of every project together; a project's own are among its tools. The list comes from whole.tsx.
    const things: MapNode[] = [];
    if (bugsOn) things.push({ key: "bugs", label: tr("كل الأخطاء", "All bugs"), href: "/bugs", note: tr("في كل المشاريع", "In every project"), weight: 0.4, face: <BugIcon /> });
    const tools = toolsNode(tr("أدوات عامة", "Shared tools"), "/?open=tools", [tr("القائمة", "List"), bugsOn && tr("كل الأخطاء", "all bugs")], f);
    nodes.push(tools);
    const chest: MapLevel = { node: tools, nodes: things, state: "ready" };
    if (canMake) nodes.push({ key: "new-project", label: tr("مشروع جديد", "New project"), weight: 0.3, look: "add", keep: true, press: () => setMaking("new") });
    if (list.length) nodes.push({ key: "new-folder", label: tr("مجلد جديد", "New folder"), weight: 0.3, look: "add", keep: true, face: <FolderPlus />, press: () => setMaking("folder") });
    const first: MapLevel = {
      node: { ...node, label: node.label || tr("المشاريع", "Projects"), href: "/" },
      nodes,
      state: load.state.status,
      retry: load.reload,
      empty: canMake ? tr("لا مشاريع بعد. ابدأ بمشروع جديد.", "No projects yet. Start with a new one.") : tr("لا مشاريع بعد.", "No projects yet."),
    };
    if (only) {
      const names: Record<string, MapNode> = {
        done: completed,
        attention: { key: "attention", label: tr("تحتاج إلى قرار", "Need a decision"), href: "/?show=attention", weight: 0.5, face: <CircleAlert /> },
      };
      const node = names[only] ?? { key: only, label: tr(PROJECT_STATE[only as "active"].ar, PROJECT_STATE[only as "active"].en), href: `/?show=${only}`, weight: 0.5, face: <FolderOpen /> };
      return [first, { node, nodes: of(only), state: load.state.status, retry: load.reload, empty: only === "done" ? tr("لا مشاريع مكتملة.", "No completed projects.") : tr("لا مشاريع هنا الآن.", "No projects here now.") }];
    }
    if (query.get("open") === "tools" && !projectId) return [first, chest];
    if (allBugs) return [first, chest, ...allBugsLevels({ bugs: bugs.data ?? [], projects: list, users: load.data?.users ?? [], show, byPerson, person, state: load.data && bugs.data ? "ready" : bugs.state.status === "error" || load.state.status === "error" ? "error" : "loading", retry: bugs.state.status === "error" ? bugs.reload : load.reload, f, today })];
    if (lost && !projectId) {
      const e = found?.error;
      const gone = e instanceof ApiError && [403, 404].includes(e.status);
      return [
        first,
        {
          node: { key: lost, label: taskId ? tr("مهمة", "Task") : tr("مشكلة", "Bug"), weight: 0.6 },
          nodes: [],
          state: gone ? "ready" : e ? "error" : "loading",
          retry: finder.reload,
          empty: taskId ? tr("هذه المهمة غير موجودة، أو ليست ضمن مشاريعك.", "This task doesn't exist, or it is not in your projects.") : tr("هذه المشكلة غير موجودة، أو ليست ضمن مشاريعك.", "This bug doesn't exist, or it is not in your projects."),
        },
      ];
    }
    if (folder) {
      const mine: MapNode[] = circles(inside(folder));
      mine.push({ key: "folder-edit", label: tr("عدّل المجلد", "Edit the folder"), note: tr("اسمه ومشاريعه", "Its name and projects"), weight: 0.35, face: <FolderPen />, keep: true, press: () => setMaking("folder-edit") });
      if (canMake) mine.push({ key: "new-project", label: tr("مشروع جديد", "New project"), weight: 0.3, look: "add", keep: true, press: () => setMaking("new") });
      return [first, { node: { ...folderNode(folder, inside(folder), f), alert: false }, nodes: mine, state: load.state.status, retry: load.reload }];
    }
    // A completed project hangs from their place.
    if (finished) return [first, { node: completed, nodes: done, state: "ready" }];
    return [first];
  }, [finished, query, load.data, load.state.status, load.reload, node, f, tr, canMake, bugsOn, only, today, allBugs, bugs.data, bugs.state.status, bugs.reload, show, byPerson, person, lost, projectId, found, taskId, finder.reload, setMaking, drop, marks, folders, folder, toast]);
  useLevels(1, levels);

  const made = { onClose: () => setMaking(null), user, people: load.data?.users ?? [], onCreated: (p: { id: number }) => go(projectHref(p.id)) };
  return (
    <>
      {dialog}
      {canMake && load.data && (
        <NearNode node="new-project">
          <NewProjectDialog open={making === "new"} folder={folder?.id} {...made} />
        </NearNode>
      )}
      {making === "folder" && (
        <NearNode node="new-folder">
          <FolderWindow onClose={() => setMaking(null)} />
        </NearNode>
      )}
      {making === "folder-edit" && folder && (
        <NearNode node="folder-edit">
          <FolderWindow folder={folder} onClose={() => setMaking(null)} onRemoved={() => go("/")} />
        </NearNode>
      )}
      {projectId && <ProjectPart key={projectId} depth={finished || folder ? 3 : 2} id={projectId} summary={summary} taskId={taskId} finding={!sure} />}
    </>
  );
}

const folderKey = (x: ProjectFolder) => `f${x.id}`;

/** A folder's circle: how many projects it has, and a red point when one of them is late or stopped. */
function folderNode(x: ProjectFolder, projects: ProjectSummary[], f: Fmt): MapNode {
  const n = projects.length, red = projects.filter((p) => p.tasks_late + p.tasks_blocked > 0).length;
  return {
    key: folderKey(x),
    label: x.name,
    href: folderHref(x.id),
    note: n ? f.tr(arN(n, W.project), enN(n, W.project)) : f.tr("فارغ", "Empty"),
    weight: Math.min(1, 0.45 + n / 20),
    face: <Folder />,
    holds: true,
    alert: red > 0,
    hint: red ? f.tr(`يحتاج إلى قرار: ${red}`, `Need a decision: ${red}`) : undefined,
    about: f.tr("مجلد لك وحدك. اسحب إليه مشروعاً ليدخله.", "A folder of your own. Pull a project onto it to put it in."),
    lines: projects.slice(0, 4).map((p) => ({ text: nameOf(p, f.lang) })),
  };
}

/** Every project's bugs together: by project, or by who fixes them, and then that person's own. */
function allBugsLevels({ bugs, projects, users, show, byPerson, person, state, retry, f, today }: { bugs: Bug[]; projects: ProjectSummary[]; users: User[]; show: BugShow; byPerson: boolean; person: string | null; state: MapLevel["state"]; retry: () => void; f: Fmt; today: string }): MapLevel[] {
  const { tr } = f;
  const empty = tr("لا شيء هنا الآن.", "Nothing here now.");
  const heap = (mine: Bug[]) => {
    const open = mine.filter(isOpen);
    return { face: String(mine.length), weight: Math.min(1, 0.4 + mine.length / 10), ...(open.length ? bugsNote(open, f, today) : { hint: String(mine.length) }) };
  };
  const inside = (which: BugShow) =>
    projects
      .map((p) => ({ p, mine: bugs.filter((b) => b.project_id === p.id && showsBug(which, b, today)) }))
      .filter((r) => r.mine.length)
      .sort((a, b) => b.mine.length - a.mine.length)
      .map(({ p, mine }): MapNode => ({ key: `p${p.id}`, label: nameOf(p, f.lang), href: `${projectHref(p.id)}/bugs${which === "open" ? "" : `?show=${which}`}`, ...heap(mine) }));

  const late = bugs.filter((b) => bugLateDays(b, today) > 0);
  const overdue: MapNode = { key: "late", label: tr("متأخرة", "Late"), href: "/bugs?show=late", weight: 0.35, face: String(late.length), alert: late.length > 0, keep: true, hint: lateBugs(late.length, f) };
  const holders: MapNode = { key: "by-person", label: tr("حسب المطور", "By developer"), href: "/bugs?by=person", weight: 0.35, face: <Users />, keep: true };
  const nodes = inside("open");
  if (late.length) nodes.push(overdue);
  if (nodes.length) nodes.push(holders);
  const all: MapLevel[] = [{ node: { key: "bugs", label: tr("الأخطاء المفتوحة", "Open bugs"), href: "/bugs", weight: 0.6, face: <BugIcon /> }, nodes, state, retry, empty }];
  if (state !== "ready") return all;

  if (byPerson) {
    const who = new Map(users.map((u) => [u.id, u]));
    const open = bugs.filter(isOpen);
    // 0: the ones nobody was asked to fix yet.
    const rows = [...new Set(open.map((b) => b.assignee_id ?? 0))].map((id) => ({ id, mine: open.filter((b) => (b.assignee_id ?? 0) === id) })).sort((a, b) => b.mine.length - a.mine.length);
    const people = rows.map(({ id, mine }): MapNode => {
      const u = who.get(id);
      return { key: `u${id}`, label: u ? nameOf(u, f.lang) : tr("بلا مسؤول", "Nobody on it"), href: `/bugs?by=person&person=${id}`, ...heap(mine), face: u ? personFace(u, f.lang) : <UserRound />, photo: !!u };
    });
    all.push({ node: holders, nodes: people, state, empty });
    const one = person === null ? undefined : people.find((n) => n.key === `u${person}`);
    if (one) all.push({ node: one, nodes: bugNodes(rows.find((r) => `u${r.id}` === one.key)!.mine, who, f, today), state, empty });
  } else if (show !== "open") {
    const names = { late: overdue, closed: { key: "closed", label: tr("مغلقة", "Closed"), href: "/bugs?show=closed", weight: 0.3, face: <FolderCheck /> }, all: { key: "all", label: tr("كلها", "All"), href: "/bugs?show=all", weight: 0.4, face: <BugIcon /> } };
    all.push({ node: names[show], nodes: inside(show), state, empty });
  }
  return all;
}

const attentionFirst = (list: ProjectSummary[]) => [...list].sort((a, b) => Number(b.tasks_late + b.tasks_blocked > 0) - Number(a.tasks_late + a.tasks_blocked > 0) || b.tasks_total - a.tasks_total);
