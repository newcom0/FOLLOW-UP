"use client";

import { ListChecks, Search, UsersRound } from "lucide-react";
import { useMemo } from "react";
import { adminApi } from "@/features/admin";
import { authApi } from "@/features/auth";
import { bugsApi, bugLateDays, canManageBugs, isOpen, QuickBug, type Bug } from "@/features/bugs";
import { ReportWriter } from "@/features/monitoring";
import { projectsApi } from "@/features/projects";
import { useFmt } from "@/shared/lib/i18n";
import { useUser } from "@/shared/lib/session";
import { useLoad } from "@/shared/lib/use-load";
import { today as todayIso } from "@/shared/lib/utils";
import { MapWindow, PageIcon, type MapLevel, type MapNode } from "@/shared/ui";
import { nameOf, personFace } from "../faces";
import { useLevels, useMap, type BranchProps } from "../map-context";
import { noteHref, NOTES } from "../notes";
import { GROUP_FROM } from "../people";
import { bugHref, bugNodes, isUrgentBug } from "../project-things";
import { hear, howMany, urgentBugs } from "../words";

export const REPORT = "/monitoring/report";
export const QUICK = "/quick-actions";

type About = "team" | "person" | "project";
const ABOUTS: About[] = ["team", "project", "person"];
const reportOn = (about: About, id: number) => `${REPORT}?about=${about}&id=${id}`;

/**
 * A report on a team, a person or a project: which one is chosen on the map, and its window counts the numbers and
 * writes the first text. Saved, it is one of what they wrote.
 */
export function NumbersReport({ node }: BranchProps) {
  const { here, go } = useMap();
  const f = useFmt();
  const { tr, lang } = f;
  const load = useLoad(async () => {
    const [teams, users, projects] = await Promise.all([adminApi.teams(), authApi.users(), projectsApi.projects()]);
    return { teams, users, projects };
  });
  const data = load.data;
  const about = ABOUTS.find((k) => k === here.query.get("about"));
  const id = Number(here.query.get("id")) || null;

  const things = useMemo<Record<About, MapNode[]>>(
    () => ({
      team: (data?.teams ?? []).map((t) => ({ key: `team${t.id}`, label: nameOf(t, lang), href: reportOn("team", t.id), weight: 0.6, face: <UsersRound /> })),
      person: (data?.users ?? []).filter((u) => u.active && u.role !== "admin").map((u) => ({ key: `person${u.id}`, label: nameOf(u, lang), href: reportOn("person", u.id), weight: 0.5, face: personFace(u, lang), photo: true, person: u.id })),
      // The running ones first: the finished are seldom asked about.
      project: [...(data?.projects ?? [])].sort((a, b) => Number(a.state === "done") - Number(b.state === "done")).map((p) => ({ key: `project${p.id}`, label: nameOf(p, lang), href: reportOn("project", p.id), weight: p.state === "done" ? 0.3 : 0.55, face: <PageIcon k="projects" /> })),
    }),
    [data, lang],
  );
  const open = about && id ? things[about].find((n) => n.key === `${about}${id}`) : undefined;
  const levels = useMemo<MapLevel[]>(() => {
    const groups: Record<About, MapNode> = {
      team: { key: "teams", label: tr("عن فريق", "On a team"), href: `${REPORT}?about=team`, weight: 0.7, face: <UsersRound /> },
      project: { key: "projects", label: tr("عن مشروع", "On a project"), href: `${REPORT}?about=project`, weight: 0.7, face: <PageIcon k="projects" /> },
      person: { key: "people", label: tr("عن شخص", "On a person"), href: `${REPORT}?about=person`, weight: 0.7, face: <PageIcon k="users" /> },
    };
    const state = load.state.status;
    // One thing is not a group: it is there itself.
    const alone = (k: About) => things[k].length === 1;
    const path: MapLevel[] = [
      { node, nodes: ABOUTS.flatMap((k) => (alone(k) ? things[k] : things[k].length ? [groups[k]] : [])), state, retry: load.reload, empty: tr("لا فرق ولا مشاريع تكتب عنها بعد.", "No teams or projects to write about yet.") },
    ];
    if (about && !alone(about)) path.push({ node: groups[about], nodes: things[about], state, empty: tr("لا شيء هنا بعد.", "Nothing here yet.") });
    if (about && id && data) path.push(open ? { node: open, nodes: [], state: "ready" } : { node: { key: "gone", label: tr("غير موجود", "Not found"), weight: 0.5 }, nodes: [], state: "ready", empty: tr("لم نجد ما تكتب عنه. اختر غيره.", "What to write about was not found. Choose another.") });
    return path;
  }, [node, things, data, about, id, open, load.state.status, load.reload, tr]);
  useLevels(2, levels);

  if (!data || !about || !id || !open) return null;
  return (
    <MapWindow key={open.key} title={tr(`تقرير عن ${open.label}`, `Report on ${open.label}`)} onClose={() => go(things[about].length === 1 ? REPORT : `${REPORT}?about=${about}`)}>
      <ReportWriter about={{ type: about, id }} users={data.users} onSaved={(n) => go(noteHref(NOTES, n.id))} />
    </MapWindow>
  );
}

type Queue = "late" | "unassigned" | "severe" | "testing" | "open" | "closed";
const QUEUES: { key: Queue; ar: string; en: string; fits: (b: Bug, today: string) => boolean }[] = [
  { key: "late", ar: "متأخرة", en: "Late", fits: (b, today) => bugLateDays(b, today) > 0 },
  { key: "unassigned", ar: "بلا مطوّر", en: "No developer", fits: (b) => isOpen(b) && !b.assignee_id },
  { key: "severe", ar: "حرجة وعالية", en: "Critical and high", fits: (b) => isOpen(b) && (b.severity === "critical" || b.severity === "high") },
  { key: "testing", ar: "تنتظر الاختبار", en: "Waiting for testing", fits: (b) => b.status === "testing" },
  { key: "open", ar: "كل المفتوحة", en: "All open", fits: (b) => isOpen(b) },
  { key: "closed", ar: "المغلقة", en: "Closed", fits: (b) => !isOpen(b) },
];

/**
 * The bugs to act on without opening each: every open one is a node (by what they wait for when they are many), and its
 * small window gives it to a developer, changes how bad it is, or moves it a step.
 */
export function QuickActions({ node }: BranchProps) {
  const { here, go } = useMap();
  const f = useFmt();
  const { tr } = f;
  const user = useUser();
  const today = todayIso();
  const load = useLoad(async () => {
    const [bugs, projects, users] = await Promise.all([bugsApi.bugs(), projectsApi.projects(), authApi.users()]);
    const of = new Map(projects.map((p) => [p.id, p]));
    return { bugs: bugs.filter((b) => { const p = of.get(b.project_id); return !!p && canManageBugs(user, p); }), projects: of, users, people: new Map(users.map((u) => [u.id, u])) };
  }, [user.id]);
  const data = load.data;
  const id = Number(here.query.get("bug")) || null;
  const open = id ? data?.bugs.find((b) => b.id === id) : undefined;
  const queue = QUEUES.find((x) => x.key === here.query.get("q"));
  const back = queue ? `${QUICK}?q=${queue.key}` : QUICK;

  const levels = useMemo<MapLevel[]>(() => {
    const state = load.state.status;
    const all = data?.bugs ?? [];
    const of = (some: Bug[]) =>
      bugNodes(some, data?.people ?? new Map(), f, today).map((n) => {
        const b = some.find((x) => `b${x.id}` === n.key)!;
        return { ...n, href: `${back}${queue ? "&" : "?"}bug=${b.id}`, note: isOpen(b) && !b.assignee_id && !bugLateDays(b, today) ? tr("بلا مطوّر", "No developer") : n.note };
      });
    // How many, and why its point is red when its name doesn't say it.
    const saidCount = (key: Queue, some: Bug[]) => {
      const urgent = some.filter((b) => isUrgentBug(b, today)).length;
      return hear(f, howMany(some.length, f), key !== "late" && key !== "severe" && urgent > 0 && urgentBugs(urgent, f));
    };
    const group = (x: (typeof QUEUES)[number]): MapNode => {
      const some = all.filter((b) => x.fits(b, today));
      return { key: `q-${x.key}`, label: tr(x.ar, x.en), href: `${QUICK}?q=${x.key}`, weight: x.key === "closed" ? 0.25 : 0.45 + Math.min(some.length, 20) / 40, face: x.key === "closed" ? <ListChecks /> : String(some.length), alert: x.key !== "closed" && some.some((b) => isUrgentBug(b, today)), keep: x.key === "closed", hint: x.key === "closed" ? undefined : saidCount(x.key, some) };
    };
    const waiting = all.filter(isOpen);
    const old = QUEUES[QUEUES.length - 1];
    const nodes = waiting.length > GROUP_FROM ? QUEUES.filter((x) => x !== old && all.some((b) => x.fits(b, today))).map(group) : of(waiting);
    if (all.length > waiting.length) nodes.push(group(old));
    const path: MapLevel[] = [{ node, nodes, state, retry: load.reload, empty: tr("لا أخطاء مفتوحة. كل شيء يعمل.", "No open bugs. Everything works.") }];
    if (queue) path.push({ node: group(queue), nodes: of(all.filter((b) => queue.fits(b, today))), state, empty: tr("لا شيء ينتظرك هنا.", "Nothing waits here.") });
    if (open) path.push({ node: { ...of([open])[0], look: undefined }, nodes: [], state: "ready" });
    else if (id && data) path.push({ node: { key: `b${id}`, label: tr("المشكلة", "The bug"), weight: 0.5, face: <Search /> }, nodes: [], state: "ready", empty: tr("لم يُعثر على هذه المشكلة.", "This bug was not found.") });
    return path;
  }, [node, data, queue, back, open, id, load.state.status, load.reload, today, f, tr]);
  useLevels(2, levels);

  if (!data || !open) return null;
  return (
    <MapWindow key={open.id} title={open.title} onClose={() => go(back)}>
      <QuickBug bug={open} project={data.projects.get(open.project_id)!} people={data.users} href={bugHref(open)} />
    </MapWindow>
  );
}
