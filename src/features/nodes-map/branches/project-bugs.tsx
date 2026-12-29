"use client";

import { Bug as BugIcon, FolderCheck } from "lucide-react";
import { useMemo } from "react";
import { BUG_SHOWS, BugDetails, bugsApi, canReportBug, isOpen, ReportBugDialog, showsBug, type Bug, type BugShow } from "@/features/bugs";
import type { Project } from "@/features/projects";
import type { Task } from "@/features/tasks";
import type { User } from "@/shared/api/types";
import { useFmt } from "@/shared/lib/i18n";
import { useUser } from "@/shared/lib/session";
import { useMay } from "@/shared/lib/site";
import { useLoad } from "@/shared/lib/use-load";
import { today as todayIso } from "@/shared/lib/utils";
import { MapWindow, NearNode, type MapLevel, type MapNode } from "@/shared/ui";
import { orNothing } from "../failed";
import { useAsked, useLevels, useMap } from "../map-context";
import { bugHref, bugNode, bugNodes } from "../project-things";
import { lateBugs } from "../words";
import { MANY, projectHref, taskNode } from "../work";

/**
 * A project's bugs, one node each: the open ones, the closed ones behind a node of their own, and the late ones too when
 * the open ones are more than fit. A new one is reported in a small window beside its "+".
 */
export function ProjectBugs({
  depth,
  node,
  project,
  users,
  tasks,
  bugs,
  failed,
  retry,
}: {
  depth: number;
  /** Its node among the project's tools; null: bugs are not for this person (or switched off). */
  node: MapNode | null;
  project: Project;
  users: User[];
  tasks: Task[];
  bugs: Bug[] | null;
  /** They could not be loaded. */
  failed: boolean;
  retry: () => void;
}) {
  const { here, go } = useMap();
  const f = useFmt();
  const { tr } = f;
  const user = useUser();
  const may = useMay();
  const today = todayIso();
  const base = `${projectHref(project.id)}/bugs`;
  const people = useMemo(() => new Map(users.map((u) => [u.id, u])), [users]);
  const bugId = Number(/^\/bugs\/(\d+)/.exec(here.path)?.[1]) || null;
  const bug = bugId ? bugs?.find((b) => b.id === bugId) : undefined;
  const mayReport = project.state !== "done" && may(user, "report_bugs") && canReportBug(user, project);
  const [reporting, setReporting] = useAsked<"new">();

  const levels = useMemo<MapLevel[]>(() => {
    if (!node) return [{ node: { key: "bugs", label: tr("الأخطاء", "Bugs"), weight: 0.4, face: <BugIcon /> }, nodes: [], state: "ready", empty: tr("الأخطاء البرمجية ليست متاحة لحسابك.", "Bugs are not open to your account.") }];
    if (failed || !bugs) return [{ node, nodes: [], state: "error", retry }];
    const asked = here.query.get("show") as BugShow | null;
    const show: BugShow = bug ? (isOpen(bug) ? "open" : "closed") : asked && BUG_SHOWS.includes(asked) ? asked : "open";
    const [open, closed, late] = [bugs.filter(isOpen), bugs.filter((b) => !isOpen(b)), bugs.filter((b) => showsBug("late", b, today))];
    const old: MapNode = { key: "closed", label: tr("المغلقة", "Closed"), href: `${base}?show=closed`, weight: 0.2, face: closed.length ? String(closed.length) : <FolderCheck />, keep: true, hint: closed.length ? String(closed.length) : undefined };
    const overdue: MapNode = { key: "late", label: tr("المتأخرة", "Late"), href: `${base}?show=late`, weight: 0.3, face: String(late.length), alert: late.length > 0, keep: true, hint: lateBugs(late.length, f) };
    const nodes = bugNodes(show === "all" ? bugs : open, people, f, today);
    if (late.length && open.length > MANY) nodes.push(overdue);
    if (closed.length && show !== "all") nodes.push(old);
    if (mayReport) nodes.push({ key: "new-bug", label: tr("أبلغ عن مشكلة", "Report a bug"), weight: 0.3, look: "add", keep: true, press: () => setReporting("new") });
    const all: MapLevel[] = [
      {
        node,
        nodes,
        state: "ready",
        empty: mayReport ? tr("لا أخطاء مفتوحة. وجدت مشكلة؟ أبلغ عنها من هنا.", "No open bugs. Found a problem? Report it here.") : tr("لا أخطاء مفتوحة.", "No open bugs."),
      },
    ];
    if (show === "closed") all.push({ node: old, nodes: bugNodes(closed, people, f, today), state: "ready", empty: tr("لا أخطاء مغلقة بعد.", "No closed bugs yet.") });
    if (show === "late") all.push({ node: overdue, nodes: bugNodes(late, people, f, today), state: "ready", empty: tr("لا أخطاء متأخرة.", "No late bugs.") });
    return all;
  }, [node, bugs, failed, retry, here, bug, people, f, tr, today, base, mayReport, setReporting]);
  useLevels(depth, levels);

  return (
    <>
      {bugId && bugs && <BugPart key={bugId} depth={depth + levels.length} id={bugId} known={bug} project={project} tasks={tasks} people={people} back={levels[levels.length - 1].node.href ?? base} />}
      <NearNode node="new-bug">{reporting && <ReportBugDialog open onClose={() => setReporting(null)} project={project} user={user} people={users} onCreated={(b) => go(bugHref(b))} />}</NearNode>
    </>
  );
}

/** One open bug: the window to read it and move it on, and the task it is about as a node. `known`: it is in the project's list already. */
function BugPart({ depth, id, known, project, tasks, people, back }: { depth: number; id: number; known?: Bug; project: Project; tasks: Task[]; people: Map<number, User>; back: string }) {
  const { go } = useMap();
  const f = useFmt();
  const { tr } = f;
  const today = todayIso();
  // Just reported (the project's list is still on its way), or not one of this project's.
  const load = useLoad<Bug | null>(() => (known ? Promise.resolve(known) : orNothing(bugsApi.bug(id), null)), [id, !known]);
  const bug = known ?? load.data;
  const levels = useMemo<MapLevel[]>(() => {
    if (!bug)
      return [
        {
          node: { key: `b${id}`, label: tr("مشكلة", "Bug"), weight: 0.5, face: <BugIcon /> },
          nodes: [],
          state: bug === null ? "ready" : load.state.status === "error" ? "error" : "loading",
          retry: load.reload,
          empty: tr("هذه المشكلة غير موجودة، أو ليست ضمن مشاريعك.", "This bug doesn't exist, or it is not in your projects."),
        },
      ];
    const task = bug.task_id ? tasks.find((t) => t.id === bug.task_id) : undefined;
    return [{ node: bugNode(bug, people, f, today), nodes: task ? [taskNode(project, task, people, f, today)] : [], state: "ready" }];
  }, [bug, id, tasks, people, project, f, tr, today, load.state.status, load.reload]);
  useLevels(depth, levels);
  if (!bug) return null;
  return (
    <MapWindow title={bug.title} onClose={() => go(back)}>
      <BugDetails id={id} inWindow />
    </MapWindow>
  );
}
