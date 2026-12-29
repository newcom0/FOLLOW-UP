// The second main circle of the map, the overview, and what hangs from it (Yasser, 27 December 2026: "who is online, who
// is working on what, what this person did today, what happened to a project"). Plain functions
// (tests/unit/nodes-map-overview.test.ts).
import { CircleUserRound, FolderClock, FolderKanban, History, Wifi } from "lucide-react";
import { byPerson, doingNow, hasWords, inProject, presentFirst, saidOf, within, type Happening, type OverviewCounts, type OverviewData, type OverviewProject } from "@/features/overview";
import { saysToday } from "@/features/presence";
import type { User } from "@/shared/api/types";
import { arN, enN, W } from "@/shared/lib/count-words";
import type { Fmt } from "@/shared/lib/format";
import type { PresenceNow } from "@/shared/lib/presence";
import { PRESENCE, type MapNode } from "@/shared/ui";
import { nameOf, personFace } from "./faces";
import { withQuery, type Here } from "./place";
import { projectHref } from "./work";

export const PARTS = ["online", "work", "did", "updates"] as const;
export type Part = (typeof PARTS)[number];
/** Under "who works on what": the ones who have not said yet. */
export const UNSAID = "none";

const ROOT: Here = { path: "/overview", query: new URLSearchParams() };
export const overviewHref = (at: { see?: Part | "offline"; on?: number | string; person?: number; project?: number } = {}) => withQuery(ROOT, { see: at.see ?? null, on: at.on ?? null, person: at.person ?? null, project: at.project ?? null });

const people = (n: number, f: Fmt) => f.tr(arN(n, W.person), enN(n, W.person));
const updates = (n: number, f: Fmt) => f.tr(arN(n, W.update), enN(n, W.update));

/** Its four circles, each with its number of this moment (its picture until the number is known). */
export function overviewParts(c: OverviewCounts, f: Fmt): MapNode[] {
  const { tr } = f;
  const part = (key: Part, label: string, n: number | undefined, icon: React.ReactNode, said: (n: number) => string): MapNode => ({ key, label, href: overviewHref({ see: key }), weight: 0.6, face: n ?? icon, hint: n === undefined ? undefined : said(n) });
  return [
    part("online", tr("المتصلون الآن", "Online now"), c.online, <Wifi />, (n) => people(n, f)),
    part("work", tr("من يعمل على ماذا", "Who works on what"), c.working, <FolderKanban />, (n) => tr(`${people(n, f)} حددوا مشاريعهم اليوم`, `${people(n, f)} chose today's projects`)),
    part("did", tr("ما فعلوه اليوم", "What they did today"), c.done, <History />, (n) => updates(n, f)),
    part("updates", tr("تحديثات المشاريع", "Project updates"), c.updated, <FolderClock />, (n) => tr(`تغيّر اليوم ${arN(n, W.project)}`, `${enN(n, W.project)} changed today`)),
  ];
}

interface Known {
  data: OverviewData;
  presence: PresenceNow | null;
  f: Fmt;
}
const of = (presence: PresenceNow | null, id: number) => presence?.people.find((p) => p.user_id === id);

/** The last things that happened, for the details of a circle: what about, and what was done to it (`who`: by whom). */
function linesOf(list: Happening[], { data, f }: Pick<Known, "data" | "f">, who: boolean): NonNullable<MapNode["lines"]> {
  const projects = new Map(data.projects.map((p) => [p.id, p])), people = new Map(data.users.map((u) => [u.id, u]));
  return list.filter(hasWords).slice(0, 3).map((h) => {
    const by = who && people.get(h.actor_id);
    return { text: nameOf({ name: h.item.title, name_en: h.item.title_en }, f.lang), note: `${by ? `${nameOf(by, f.lang)}: ` : ""}${saidOf(h, projects, people, f)} (${f.ago(h.at)})` };
  });
}
/** Someone's day, in a few facts: their status, the projects they chose and the task they are on. */
function dayRows({ data, presence, f }: Known, u: User): NonNullable<MapNode["more"]> {
  const now = of(presence, u.id), task = doingNow(data, u.id)[0], status = now?.status ?? "offline";
  return [
    { label: f.tr("الحالة", "Status"), value: f.tr(PRESENCE[status].ar, PRESENCE[status].en) },
    ...(status === "offline" && now?.since ? [{ label: f.tr("آخر ظهور", "Last here"), value: f.ago(now.since) }] : []),
    ...(now?.projects.length ? [{ label: f.tr("مشاريع اليوم", "Today's projects"), value: now.projects.map((p) => nameOf(p, f.lang)).join(f.tr("، ", ", ")) }] : []),
    ...(task ? [{ label: f.tr("المهمة الآن", "Task now"), value: task.title }] : []),
  ];
}
/** How far a project is. */
const farRows = (p: OverviewProject, f: Fmt): NonNullable<MapNode["more"]> => [
  { label: f.tr("المهام المكتملة", "Tasks done"), value: `${p.done}/${p.total}` },
  ...(p.late ? [{ label: f.tr("متأخرة", "Late"), value: String(p.late), bad: true }] : []),
];

const personNode = (u: User, href: string, note: string, f: Fmt, more: Partial<MapNode> = {}): MapNode => ({ key: `u${u.id}`, label: nameOf(u, f.lang), href, note, face: personFace(u, f.lang), photo: true, person: u.id, weight: 0.5, ...more });

/** What someone works on today, in a few words. `count`: only how many. */
const worksOn = (presence: PresenceNow | null, u: User, f: Fmt, count: boolean) => {
  const all = of(presence, u.id)?.projects ?? [];
  if (!all.length) return saysToday(u) ? f.tr("لم يحدد مشاريعه", "No project chosen") : "";
  return all.length === 1 && !count ? nameOf(all[0], f.lang) : f.tr(arN(all.length, W.project), enN(all.length, W.project));
};

/** The last things done today, for the details of the circles that hold them all. */
export const lastToday = (k: Pick<Known, "data" | "f">) => linesOf(within(k.data.happenings, "today"), k, true);

/** The projects someone works on today, as small circles beside them (Yasser, 29 December 2026). One opens the project. */
const projectsOf = (presence: PresenceNow | null, u: User, f: Fmt): MapNode[] => (of(presence, u.id)?.projects ?? []).map((p) => ({ key: `p${p.id}`, label: nameOf(p, f.lang), href: projectHref(p.id), weight: 0.2, face: <FolderKanban /> }));

/**
 * Who is here, each with their projects of today, and one circle for the others. `named`: the small circles have their
 * names beside them (not on a phone), so under the person it says only how many.
 */
export function onlineNodes({ data, presence, f }: Known, named = true): MapNode[] {
  const all = presentFirst(data.users, presence);
  const away = (u: User) => (of(presence, u.id)?.status ?? "offline") === "offline";
  const gone = all.filter(away).length;
  return [
    ...all.filter((u) => !away(u)).map((u) => personNode(u, overviewHref({ see: "online", person: u.id }), worksOn(presence, u, f, named), f, { kids: projectsOf(presence, u, f), hint: f.tr(PRESENCE[of(presence, u.id)!.status].ar, PRESENCE[of(presence, u.id)!.status].en), more: dayRows({ data, presence, f }, u) })),
    ...(gone ? [{ key: "offline", label: f.tr("غير المتصلين", "Offline"), href: overviewHref({ see: "offline" }), note: people(gone, f), weight: 0.4, look: "done" as const, face: gone, keep: true }] : []),
  ];
}
export function offlineNodes({ data, presence, f }: Known): MapNode[] {
  return presentFirst(data.users, presence)
    .filter((u) => (of(presence, u.id)?.status ?? "offline") === "offline")
    .map((u) => {
      const since = of(presence, u.id)?.since;
      return personNode(u, overviewHref({ see: "offline", person: u.id }), since ? f.tr(`آخر ظهور ${f.ago(since)}`, `Last here ${f.ago(since)}`) : f.tr("لم يدخل بعد", "Not here yet"), f, { weight: 0.35, more: dayRows({ data, presence, f }, u) });
    });
}

/** The people who said they are on it today; `UNSAID`: who has not said yet. */
export const peopleOn = (data: OverviewData, presence: PresenceNow | null, on: string) =>
  presentFirst(data.users, presence).filter((u) => (on === UNSAID ? saysToday(u) && !of(presence, u.id)?.projects.length : of(presence, u.id)?.projects.some((p) => String(p.id) === on)));

/** The open projects, each with its people of today as small circles beside it, and one circle for who has not said. */
export function workNodes(k: Known): MapNode[] {
  const { data, presence, f } = k;
  const rows = data.projects.filter((p) => p.state !== "done").map((p) => ({ p, n: peopleOn(data, presence, String(p.id)).length }));
  const unsaid = peopleOn(data, presence, UNSAID).length;
  return [
    ...rows.sort((a, b) => b.n - a.n || a.p.id - b.p.id).map(({ p, n }): MapNode => ({ key: `p${p.id}`, label: nameOf(p, f.lang), href: overviewHref({ see: "work", on: p.id }), note: n ? f.tr(`${people(n, f)} اليوم`, `${people(n, f)} today`) : f.tr("لا أحد اليوم", "Nobody today"), weight: Math.min(1, 0.3 + n * 0.17), face: n || <FolderKanban />, look: n ? undefined : "done", more: farRows(p, f), kids: onNodes(k, String(p.id)) })),
    ...(unsaid ? [{ key: UNSAID, label: f.tr("لم يحددوا بعد", "Not chosen yet"), href: overviewHref({ see: "work", on: UNSAID }), note: people(unsaid, f), weight: 0.35, look: "done" as const, face: <CircleUserRound />, keep: true, kids: onNodes(k, UNSAID) }] : []),
  ];
}
/** The people on a project today, each with the task they have in progress there. */
export function onNodes(k: Known, on: string): MapNode[] {
  return peopleOn(k.data, k.presence, on).map((u) => {
    const task = doingNow(k.data, u.id).find((t) => on === UNSAID || String(t.project_id) === on);
    return personNode(u, overviewHref({ see: "work", on, person: u.id }), task?.title ?? k.f.tr("لا مهمة قيد التنفيذ", "No task in progress"), k.f, { more: dayRows(k, u).filter((r) => r.value !== task?.title) });
  });
}

/** Everyone who works here, with how much they did today: the ones who did the most are the biggest, and first. */
export function didNodes({ data, f }: Known): MapNode[] {
  const todays = within(data.happenings, "today");
  return data.users
    .map((u) => ({ u, n: byPerson(todays, u.id).length }))
    .filter(({ u, n }) => n || saysToday(u))
    .sort((a, b) => b.n - a.n || a.u.id - b.u.id)
    .map(({ u, n }) => personNode(u, overviewHref({ see: "did", person: u.id }), n ? updates(n, f) : f.tr("لا شيء بعد", "Nothing yet"), f, { weight: n ? Math.min(1, 0.45 + n * 0.12) : 0.25, lines: linesOf(byPerson(todays, u.id), { data, f }, false) }));
}

/** The projects by their last update; the number is how many there were today. */
export function updateNodes({ data, f }: Known): MapNode[] {
  const todays = within(data.happenings, "today");
  return data.projects
    .map((p) => ({ p, last: data.happenings.find((h) => h.project_id === p.id), n: inProject(todays, p.id).length }))
    .sort((a, b) => (b.last?.at ?? "").localeCompare(a.last?.at ?? "") || a.p.id - b.p.id)
    .map(({ p, last, n }) => ({ key: `p${p.id}`, label: nameOf(p, f.lang), href: overviewHref({ see: "updates", project: p.id }), note: last ? f.tr(`آخرها ${f.ago(last.at)}`, `Last ${f.ago(last.at)}`) : f.tr("لا تحديث هذا الأسبوع", "No update this week"), weight: n ? Math.min(1, 0.5 + n * 0.1) : 0.35, face: n || <FolderKanban />, look: last ? undefined : "done", more: farRows(p, f), lines: linesOf(inProject(data.happenings, p.id), { data, f }, true), hint: n ? f.tr(`${updates(n, f)} اليوم`, `${updates(n, f)} today`) : undefined }));
}
