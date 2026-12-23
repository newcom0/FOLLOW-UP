"use client";

import { lazy, useMemo } from "react";
import { inAccountMenu, NAV, navFor, navName } from "@/shared/lib/access";
import { useFmt } from "@/shared/lib/i18n";
import { useUser } from "@/shared/lib/session";
import { hiddenNavKeys, useSiteLive } from "@/shared/lib/site";
import { PageIcon, type MapNode } from "@/shared/ui";
import type { BranchProps } from "./map-context";
import type { News } from "./home-news";
import { MANAGE, MANAGE_KEYS, MONITOR_KEYS } from "./place";

/** How big a section's node is beside the others: what people open many times a day is bigger. */
const WEIGHT: Record<string, number> = { projects: 1, "my-tasks": 0.9, chat: 0.9, dashboard: 0.75, performance: 0.6, announcements: 0.55, inbox: 0.55, teams: 0.5, reports: 0.45 };

/** The pages of the site this person may open, by their key (their job's, without what the CEO switched off or their role can't see). */
export function useMyPages() {
  const user = useUser();
  const live = useSiteLive();
  const hidden = hiddenNavKeys(live, user).join(",");
  return useMemo(() => navFor(user.role).filter((n) => !hidden.split(",").includes(n.key)), [user.role, hidden]);
}

/** What hangs round the person at home: the site's sections, with its tools for managing it under one node. `news`: what waits to be read. */
export function useSections(news: News): MapNode[] {
  const { tr } = useFmt();
  const user = useUser();
  const pages = useMyPages();
  return useMemo(() => {
    const nodes: MapNode[] = pages
      .filter((n) => !n.insideProjects && !MANAGE_KEYS.includes(n.key) && !MONITOR_KEYS.includes(n.key) && !inAccountMenu(n, user.role))
      .map((n) => ({
        key: n.key,
        label: tr(navName(n, "nodes").ar, navName(n, "nodes").en),
        href: n.href,
        weight: WEIGHT[n.key] ?? 0.35,
        face: <PageIcon k={n.key} />,
      }));
    const monitor = pages.filter((n) => MONITOR_KEYS.includes(n.key));
    if (monitor.length) nodes.push({ key: "monitoring", label: tr("المتابعة", "Monitoring"), href: monitor.find((n) => n.key === "monitoring")?.href ?? monitor[0].href, weight: 0.6, face: <PageIcon k="monitoring" /> });
    const manage = pages.filter((n) => MANAGE_KEYS.includes(n.key));
    if (manage.length) nodes.push({ key: MANAGE, label: tr("الإدارة", "Management"), href: `/?at=${MANAGE}`, weight: 0.35, face: <PageIcon k="admin" /> });
    return nodes.map((n) => (news[n.key] ? { ...n, badge: news[n.key], hint: tr(`جديد: ${news[n.key]}`, `${news[n.key]} new`) } : n));
  }, [pages, user.role, tr, news]);
}

/** A section that is not round this person at home, opened from a link or the top row: it still has its name. */
export function useOtherSection(key: string | null): MapNode | null {
  const { tr } = useFmt();
  return useMemo(() => {
    if (!key) return null;
    const page = NAV.find((n) => n.key === key);
    const { ar, en } = key === "notifications" ? { ar: "الإشعارات", en: "Notifications" } : key === MANAGE ? { ar: "الإدارة", en: "Management" } : page ? navName(page, "nodes") : { ar: "", en: "" };
    return { key, label: tr(ar, en), weight: 0.4, face: <PageIcon k={key === MANAGE ? "admin" : key} /> };
  }, [key, tr]);
}

// Each part is downloaded when its node is first opened.
const PageBranch = lazy(() => import("./branches/page-branch").then((m) => ({ default: m.PageBranch })));
const BRANCHES: Record<string, React.ComponentType<BranchProps>> = {
  projects: lazy(() => import("./branches/projects-branch").then((m) => ({ default: m.ProjectsBranch }))),
  "my-tasks": lazy(() => import("./branches/my-tasks-branch").then((m) => ({ default: m.MyTasksBranch }))),
  dashboard: lazy(() => import("./branches/today-branch").then((m) => ({ default: m.TodayBranch }))),
  chat: lazy(() => import("./branches/chat-branch").then((m) => ({ default: m.ChatBranch }))),
  announcements: lazy(() => import("./branches/announcements-branch").then((m) => ({ default: m.AnnouncementsBranch }))),
  notifications: lazy(() => import("./branches/notifications-branch").then((m) => ({ default: m.NotificationsBranch }))),
  teams: lazy(() => import("./branches/teams-branch").then((m) => ({ default: m.TeamsBranch }))),
  performance: lazy(() => import("./branches/performance-branch").then((m) => ({ default: m.PerformanceBranch }))),
  ratings: lazy(() => import("./branches/ratings-branch").then((m) => ({ default: m.RatingsBranch }))),
  reports: lazy(() => import("./branches/reports-branch").then((m) => ({ default: m.ReportsBranch }))),
  monitoring: lazy(() => import("./branches/monitoring-branch").then((m) => ({ default: m.MonitoringBranch }))),
  inbox: lazy(() => import("./branches/inbox-branch").then((m) => ({ default: m.InboxBranch }))),
  requests: lazy(() => import("./branches/requests-branch").then((m) => ({ default: m.RequestsBranch }))),
  [MANAGE]: lazy(() => import("./branches/manage-branch").then((m) => ({ default: m.ManageBranch }))),
};

/** What an open section holds: its own part of the map, or (until it has one) its page in a window. */
export function Branch({ section, node }: { section: string } & BranchProps) {
  const Part = BRANCHES[section] ?? PageBranch;
  return <Part node={node} />;
}

/** Does this section draw itself on the map? Then nothing has to be asked of the site when it opens. */
export const isPart = (section: string | null) => section === null || section in BRANCHES;
