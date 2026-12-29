"use client";

import { Sun } from "lucide-react";
import { useMemo } from "react";
import { announcementsApi } from "@/features/announcements";
import { authApi } from "@/features/auth";
import { bugsApi, useBugsOn } from "@/features/bugs";
import { canUseCeoInbox, monitoringApi } from "@/features/monitoring";
import { projectsApi } from "@/features/projects";
import { ratingsApi } from "@/features/ratings";
import { canSeeReports, reportsApi, totals } from "@/features/reports";
import { tasksApi, type Task } from "@/features/tasks";
import { useFmt } from "@/shared/lib/i18n";
import { useMarkedProjects } from "@/shared/lib/marked-projects";
import { useUser } from "@/shared/lib/session";
import { useLoad } from "@/shared/lib/use-load";
import { today as todayIso } from "@/shared/lib/utils";
import { PageIcon, type MapLevel, type MapNode } from "@/shared/ui";
import { orNothing } from "../failed";
import { useLevels, useMap, type BranchProps } from "../map-context";
import { MY_TASKS } from "../my-tasks";
import { NotMine } from "../not-mine";
import { emptyGroup, TODAY, TODAY_KEYS, todayGroups, todayNodes, watchedBy, type TodayData } from "../today";

/** What this person's job may not read is simply not theirs; anything else that fails is said, not shown as "nothing". */
const ifAllowed = <T,>(work: Promise<T[]>): Promise<T[]> => orNothing(work, []);

/** Today: what needs this person now, and nothing else. For management; an employee has it all in their tasks. */
export function TodayBranch({ node }: BranchProps) {
  const { tr } = useFmt();
  const user = useUser();
  const named = useMemo<MapNode>(() => ({ ...node, label: node.label || tr("اليوم", "Today"), face: node.face ?? <Sun />, href: TODAY }), [node, tr]);
  const tasks = useMemo<MapNode>(() => ({ key: "my-tasks", label: tr("مهامي", "My tasks"), href: MY_TASKS, weight: 0.5, face: <PageIcon k="my-tasks" /> }), [tr]);
  if (canSeeReports(user)) return <Today node={named} />;
  return (
    <NotMine node={named} to={user.role === "admin" ? undefined : tasks}>
      {tr("هذا القسم للإدارة. عملك أنت تجده في «مهامي».", "This is for management. Your own work is in “My tasks”.")}
    </NotMine>
  );
}

function Today({ node }: BranchProps) {
  const { here } = useMap();
  const f = useFmt();
  const { tr } = f;
  const user = useUser();
  const bugsOn = useBugsOn(user);
  const today = todayIso();
  const load = useLoad(async (): Promise<TodayData> => {
    const none = Promise.resolve([]);
    const ceo = canUseCeoInbox(user);
    const [projects, own] = await Promise.all([projectsApi.projects(), ceo || user.role === "viewer" ? none : ifAllowed(tasksApi.myTasks())]);
    const [users, overview, inbox, requests, received, news, bugs, teams, ...lists] = await Promise.all([
      authApi.users(),
      reportsApi.overview(),
      ceo ? ifAllowed(monitoringApi.inbox()) : none,
      user.role === "monitor" ? ifAllowed(monitoringApi.notes()) : none,
      ceo ? none : ifAllowed(monitoringApi.received()),
      ifAllowed(announcementsApi.announcements()),
      bugsOn ? ifAllowed(bugsApi.bugs()) : none,
      user.role === "monitor" ? ifAllowed(ratingsApi.teams()) : none,
      ...watchedBy(user, projects).map((p) => ifAllowed(tasksApi.tasks(p.id))),
    ]);
    // My own tasks may be in projects I don't run: each task once.
    const all = new Map<number, Task>([...own, ...lists.flat()].map((t) => [t.id, t]));
    const work = [...all.values()].flatMap((task) => projects.filter((p) => p.id === task.project_id && p.state !== "done").map((project) => ({ task, project })));
    return { me: user, users, projects, work, attention: totals(overview).attention, inbox, requests, received, news, bugs, teams };
  }, [user, bugsOn]);

  const show = TODAY_KEYS.find((k) => k === here.query.get("show"));
  const marks = useMarkedProjects();
  const groups = useMemo(() => (load.data ? todayGroups({ ...load.data, marks }, f, today) : []), [load.data, marks, f, today]);
  const levels = useMemo<MapLevel[]>(() => {
    const state = load.state.status;
    const nodes = todayNodes(groups);
    const asked = show && groups.find((g) => g.key === show);
    const circle = show && (asked?.node ?? emptyGroup(show, f));
    // Opened from a link while its things stand on Today themselves: it still hangs from Today.
    if (circle && !nodes.some((n) => n.key === circle.key)) nodes.push({ ...circle, keep: true });
    const path: MapLevel[] = [{ node, nodes, state, retry: load.reload, empty: tr("لا شيء ينتظرك الآن. يومك هادئ.", "Nothing waits for you now. A calm day.") }];
    if (circle) path.push({ node: circle, nodes: asked?.things ?? [], state, retry: load.reload, empty: tr("لا شيء هنا الآن.", "Nothing here now.") });
    return path;
  }, [node, groups, show, load.state.status, load.reload, f, tr]);
  useLevels(1, levels);
  return null;
}
