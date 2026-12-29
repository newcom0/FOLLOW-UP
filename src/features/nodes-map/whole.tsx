"use client";

import { BarChart3, Bug as BugIcon, ChartSpline, ClipboardList, Columns3, FileBarChart, Gauge, LayoutDashboard, List, MessagesSquare, Printer, Search, Table2, Trophy, Zap } from "lucide-react";
import type { User } from "@/shared/api/types";
import { isCeo, navFor } from "@/shared/lib/access";
import type { Fmt } from "@/shared/lib/format";
import { lazyPart } from "@/shared/lib/lazy-part";
import type { MapLevel, MapNode } from "@/shared/ui";
import { hereOf, MANAGE, WHOLE, type Here } from "./place";

/**
 * What needs more room than a circle has: a board to drag tasks on, a table of people, the numbers of every project
 * (Yasser, 26 December 2026: everything the two old designs could do is on the map too). Each is one more node of the
 * part it belongs to, and opens the site's own page in the wide window. Its address is that page's with `?full=1`; the
 * page keeps its tab, its filters and its page number there as it always does.
 */
export interface Whole {
  key: string;
  /** The address of the page, without its query. */
  page: RegExp;
  /** The node it hangs from, by that node's address (hubOf). */
  at: RegExp;
  /** The page's address, where it is not the node's own. */
  href?: string;
  /** What the page opens on, when it has several views. */
  view?: string;
  /** The node's address, where it is not the page's own. */
  hub?: (path: string) => string;
  ar: string;
  en: string;
  note: [ar: string, en: string];
  face: React.ReactNode;
  weight?: number;
  /** Before the others of its node. */
  first?: boolean;
  Page: React.ComponentType;
  /** Who has it (`pages`: the pages in this person's menu). Everyone who has its node, when it is left out. */
  may?: (user: User, pages: string[]) => boolean;
  /** It fills the window and scrolls its own parts (the chats). */
  bare?: boolean;
  /** Only once its node holds something: before that it may be one that this person can't open. */
  filled?: boolean;
}

/** Who follows the work of others: the same people who have "Today". */
const follows = (user: User) => navFor(user.role).some((n) => n.key === "dashboard");


const WHOLES: Whole[] = [
  {
    key: "projects",
    page: /^\/$/,
    at: /^\/\?open=tools$/,
    href: "/",
    hub: () => "/?open=tools",
    ar: "قائمة المشاريع",
    en: "Projects list",
    note: ["الحالة والمسؤول والموعد", "State, leader and date"],
    face: <List />,
    Page: lazyPart(() => import("@/features/projects").then((m) => m.ProjectsPage)),
  },
  {
    key: "board",
    page: /^\/projects\/\d+$/,
    at: /^\/projects\/\d+\?open=about$/,
    hub: (path) => `${path}?open=about`,
    view: "all",
    ar: "لوحة المهام",
    en: "Task board",
    note: ["اسحب المهمة إلى حالتها", "Drag a task to its state"],
    face: <Columns3 />,
    weight: 0.45,
    first: true,
    // The project's Bugs button comes from the bugs feature, as on the page itself (app/).
    Page: lazyPart(() =>
      Promise.all([import("@/features/tasks"), import("@/features/bugs")]).then(
        ([{ BoardPage }, { ProjectBugsButton }]) =>
          function Board() {
            return <BoardPage bugs={(project) => <ProjectBugsButton project={project} />} />;
          },
      ),
    ),
  },
  {
    key: "bugs",
    page: /^\/bugs$/,
    at: /^\/bugs$/,
    ar: "قائمة الأخطاء",
    en: "Bugs list",
    note: ["المفتوحة والمغلقة", "Open and closed"],
    face: <BugIcon />,
    Page: lazyPart(() => import("@/features/bugs").then((m) => m.BugsPage)),
  },
  {
    key: "my-tasks",
    page: /^\/my-tasks$/,
    at: /^\/my-tasks$/,
    ar: "قائمة مهامي",
    en: "My task list",
    note: ["بالفلترة والترتيب، مع أرقامي", "Filtered and sorted, with my numbers"],
    face: <Gauge />,
    Page: lazyPart(() => import("@/features/tasks").then((m) => m.MyTasksPage)),
    may: (user) => !isCeo(user),
  },
  {
    key: "today",
    page: /^\/dashboard$/,
    at: /^\/dashboard$/,
    ar: "الأرقام",
    en: "Numbers",
    note: ["كل المشاريع والفرق", "Every project and team"],
    face: <LayoutDashboard />,
    weight: 0.45,
    Page: lazyPart(() => import("@/features/reports").then((m) => m.DashboardPage)),
    may: follows,
  },
  {
    key: "overview-table",
    page: /^\/overview$/,
    at: /^\/overview$/,
    ar: "كلها في جدول",
    en: "All in a table",
    note: ["الأشخاص والمشاريع معاً", "People and projects together"],
    face: <Table2 />,
    Page: lazyPart(() => import("@/features/overview").then((m) => m.OverviewPage)),
    may: (_, pages) => pages.includes("overview"),
  },
  {
    key: "people",
    page: /^\/performance$/,
    at: /^\/performance$/,
    ar: "جدول الموظفين",
    en: "People table",
    note: ["الإنجاز والتأخير لكل شخص", "Done and late, by person"],
    face: <Table2 />,
    Page: lazyPart(() => import("@/features/performance").then((m) => m.PerformancePage)),
    may: follows,
  },
  {
    key: "my-charts",
    page: /^\/performance$/,
    at: /^\/performance(\/\d+)?$/,
    href: "/performance",
    ar: "أدائي بالرسوم",
    en: "My charts",
    note: ["فترة بعد فترة", "Period by period"],
    face: <ChartSpline />,
    Page: lazyPart(() => import("@/features/performance").then((m) => m.PerformancePage)),
    may: (user) => !follows(user) && user.role !== "admin",
    filled: true,
  },
  {
    key: "person",
    page: /^\/performance\/\d+$/,
    at: /^\/performance\/\d+$/,
    ar: "الأداء بالرسوم",
    en: "Charts",
    note: ["فترة بعد فترة", "Period by period"],
    face: <ChartSpline />,
    Page: lazyPart(() => import("@/features/performance").then((m) => m.PersonPage)),
    may: follows,
  },
  {
    key: "teams",
    page: /^\/teams$/,
    at: /^\/teams$/,
    ar: "قائمة الفرق",
    en: "Teams list",
    note: ["القائد والتقييم والتغيّر", "Leader, rating and change"],
    face: <List />,
    Page: lazyPart(() => import("@/features/ratings").then((m) => m.TeamsPage)),
  },
  {
    key: "team",
    page: /^\/teams\/\d+$/,
    at: /^\/teams\/\d+$/,
    ar: "أرقام الفريق",
    en: "Team numbers",
    note: ["المهام والأعضاء", "Tasks and people"],
    face: <BarChart3 />,
    Page: lazyPart(() => import("@/features/ratings").then((m) => m.TeamPage)),
    filled: true,
  },
  {
    key: "ratings",
    page: /^\/ratings$/,
    at: /^\/ratings$/,
    ar: "منصة التقييم",
    en: "Rating stage",
    note: ["الأوائل والبحث والسجل", "The top three, search and log"],
    face: <Trophy />,
    Page: lazyPart(() => import("@/features/ratings").then((m) => m.RatingsPage)),
    may: (_, pages) => pages.includes("ratings"),
  },
  {
    key: "reports",
    page: /^\/reports$/,
    at: /^\/reports$/,
    ar: "التقارير كجداول",
    en: "Reports as tables",
    note: ["للطباعة والتصدير", "To print and export"],
    face: <FileBarChart />,
    Page: lazyPart(() => import("@/features/reports").then((m) => m.ReportsPage)),
    may: (_, pages) => pages.includes("reports"),
  },
  {
    key: "all-notes",
    page: /^\/monitoring$/,
    at: /^\/monitoring$/,
    ar: "قائمة الملاحظات",
    en: "Notes list",
    note: ["اقرأها واطبعها معاً", "Read and print them together"],
    face: <Printer />,
    Page: lazyPart(() => import("@/features/monitoring").then((m) => m.MonitoringPage)),
    may: (_, pages) => pages.includes("monitoring"),
  },
  {
    key: "all-requests",
    page: /^\/monitoring\/requests$/,
    at: /^\/monitoring\/requests$/,
    ar: "قائمة الطلبات",
    en: "Requests list",
    note: ["كل مرحلة وعددها", "Each stage and its number"],
    face: <ClipboardList />,
    Page: lazyPart(() => import("@/features/monitoring").then((m) => m.RequestTrackingPage)),
  },
  {
    key: "quick-list",
    page: /^\/quick-actions$/,
    at: /^\/quick-actions$/,
    ar: "في قائمة واحدة",
    en: "As one list",
    note: ["غيّرها كلها هنا", "Change them all here"],
    face: <Zap />,
    Page: lazyPart(() => import("@/features/bugs").then((m) => m.QuickActionsPage)),
  },
  {
    key: "inbox-list",
    page: /^\/inbox$/,
    at: /^\/inbox$/,
    ar: "قائمة للطباعة",
    en: "List to print",
    note: ["كل ما وصل، بالترتيب", "All that arrived, in order"],
    face: <Printer />,
    Page: lazyPart(() => import("@/features/monitoring").then((m) => m.CeoInboxPage)),
    may: (user) => isCeo(user),
  },
  {
    key: "chat-window",
    page: /^\/chat(\/[^/]+)?$/,
    at: /^\/chat$/,
    href: "/chat",
    hub: () => "/chat",
    ar: "نافذة المحادثات",
    en: "Chat window",
    note: ["القنوات والأعضاء معاً", "Channels and members together"],
    face: <MessagesSquare />,
    Page: lazyPart(() => import("@/features/chat").then((m) => m.ChatPage)),
    bare: true,
  },
  {
    key: "overview",
    page: /^\/admin$/,
    at: /^\/\?at=manage$/,
    href: "/admin",
    hub: () => `/?at=${MANAGE}`,
    ar: "أرقام الموقع",
    en: "Site numbers",
    note: ["الحسابات والفرق والجلسات", "Accounts, teams and sessions"],
    face: <LayoutDashboard />,
    Page: lazyPart(() => import("@/features/admin").then((m) => m.AdminPage)),
    may: (_, pages) => pages.includes("admin"),
  },
  {
    key: "all-settings",
    page: /^\/advanced$/,
    at: /^\/advanced$/,
    ar: "ابحث في الإعدادات",
    en: "Find a setting",
    note: ["كلها في مكان واحد", "All in one place"],
    face: <Search />,
    Page: lazyPart(() => import("@/features/advanced").then((m) => m.AdvancedPage)),
  },
];

/** A node's address as a page hangs from it: no query, but for the parts of the map that have no address of their own. */
function hubOf(href: string): string {
  const { path, query } = hereOf(href);
  const at = query.get("at");
  const open = query.get("open");
  // Of a track only what is open in the project itself (its tools) counts.
  return at ? `${path}?at=${at}` : (open === "tools" || open === "about") && !query.get("track") ? `${path}?open=${open}` : path;
}

/** The page an address opens in the wide window. `here`: the part of the map behind it, as if the page were not open. */
export function wholeOf({ path, query }: Here, user: User, pages: string[]): { whole: Whole; here: string } | null {
  if (query.get(WHOLE) !== "1") return null;
  const whole = WHOLES.find((w) => w.page.test(path) && (!w.may || w.may(user, pages)));
  return whole ? { whole, here: whole.hub?.(path) ?? path } : null;
}

/** The same address as the page in the wide window. */
export const withWhole = (href: string) => {
  const { path, query } = hereOf(href);
  query.set(WHOLE, "1");
  return `${path}?${query}`;
};

const nodeOf = (w: Whole, hub: string, f: Fmt): MapNode => ({ key: `whole-${w.key}`, label: f.tr(w.ar, w.en), note: f.tr(...w.note), href: withWhole((w.href ?? hereOf(hub).path) + (w.view ? `?view=${w.view}` : "")), weight: w.weight ?? 0.35, face: w.face, keep: true });

/** The open path with these pages on it: each is a node of the part it belongs to, and the open one (`open`) is the last. */
export function withWholes(levels: MapLevel[], open: Whole | null, user: User, pages: string[], f: Fmt): MapLevel[] {
  const used = new Set<string>();
  const all = levels.map((level, i): MapLevel => {
    const hub = i && level.node.href ? hubOf(level.node.href) : null;
    if (hub === null) return level;
    const mine = WHOLES.filter((w) => !used.has(w.key) && w.at.test(hub) && (!w.may || w.may(user, pages)) && (w === open || (level.state === "ready" && (!w.filled || level.nodes.length > 0))));
    if (!mine.length) return level;
    for (const w of mine) used.add(w.key);
    const front = mine.filter((w) => w.first).map((w) => nodeOf(w, hub, f));
    const own = mine.filter((w) => !w.first).map((w) => nodeOf(w, hub, f));
    // Before the "+": making something new stays the last.
    const plus = level.nodes.findIndex((n) => n.look === "add" && n.keep);
    const nodes = plus < 0 ? [...front, ...level.nodes, ...own] : [...front, ...level.nodes.slice(0, plus), ...own, ...level.nodes.slice(plus)];
    return { ...level, nodes };
  });
  if (open) all.push({ node: all[all.length - 1].nodes.find((n) => n.key === `whole-${open.key}`) ?? nodeOf(open, open.hub?.("/") ?? "/", f), nodes: [], state: "ready" });
  return all;
}
