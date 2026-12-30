// Each part of the map is downloaded when its node is first opened, or with the page's first script when the visit
// starts inside it (warmMap). Only the addresses are here: this small file is in the first download itself.
import { lazyPart, type LazyPart } from "@/shared/lib/lazy-part";
import type { News } from "./home-news";
import type { BranchProps } from "./map-context";
import { hereOf, MANAGE, OVERVIEW, sectionOf, SHORTCUTS } from "./place";

/** Until a section has a part of its own: its page in a window. */
export const PageBranch = lazyPart<BranchProps>(() => import("./branches/page-branch").then((m) => m.PageBranch));
export const BRANCHES: Record<string, LazyPart<BranchProps>> = {
  projects: lazyPart(() => import("./branches/projects-branch").then((m) => m.ProjectsBranch)),
  "my-tasks": lazyPart(() => import("./branches/my-tasks-branch").then((m) => m.MyTasksBranch)),
  dashboard: lazyPart(() => import("./branches/today-branch").then((m) => m.TodayBranch)),
  chat: lazyPart(() => import("./branches/chat-branch").then((m) => m.ChatBranch)),
  announcements: lazyPart(() => import("./branches/announcements-branch").then((m) => m.AnnouncementsBranch)),
  notifications: lazyPart(() => import("./branches/notifications-branch").then((m) => m.NotificationsBranch)),
  teams: lazyPart(() => import("./branches/teams-branch").then((m) => m.TeamsBranch)),
  people: lazyPart(() => import("./branches/people-branch").then((m) => m.PeopleBranch)),
  performance: lazyPart(() => import("./branches/performance-branch").then((m) => m.PerformanceBranch)),
  ratings: lazyPart(() => import("./branches/ratings-branch").then((m) => m.RatingsBranch)),
  reports: lazyPart(() => import("./branches/reports-branch").then((m) => m.ReportsBranch)),
  monitoring: lazyPart(() => import("./branches/monitoring-branch").then((m) => m.MonitoringBranch)),
  [OVERVIEW]: lazyPart(() => import("./branches/overview-branch").then((m) => m.OverviewBranch)),
  [SHORTCUTS]: lazyPart(() => import("./branches/shortcuts-branch").then((m) => m.ShortcutsBranch)),
  inbox: lazyPart(() => import("./branches/inbox-branch").then((m) => m.InboxBranch)),
  requests: lazyPart(() => import("./branches/requests-branch").then((m) => m.RequestsBranch)),
  [MANAGE]: lazyPart(() => import("./branches/manage-branch").then((m) => m.ManageBranch)),
};

/** Does this section draw itself on the map? Then nothing has to be asked of the site when it opens. */
export const isPart = (section: string | null) => section === null || section in BRANCHES;

/** Asks what is new, for the numbers on the home's circles. */
export const HomeNews = lazyPart<{ onNews: (news: News) => void; overview: boolean }>(() => import("./home-news").then((m) => m.HomeNews));

/** Downloads the part of the map that this address is in; nothing at home. */
export function warmBranch(address: string): Promise<void> | undefined {
  const section = sectionOf(hereOf(address));
  return section ? (BRANCHES[section] ?? PageBranch).warm() : undefined;
}
