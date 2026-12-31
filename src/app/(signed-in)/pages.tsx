"use client";

// Every page of the signed-in site, by its address. Each is its own download, asked for when it is drawn: the map
// (the Nodes design) draws nearly everything itself and never needs most of them. `warmPage` asks for the page of an
// address before that: at the start of a visit to the dashboard design, and when the pointer or the keyboard reaches a link to it
// (layout.tsx), so moving to it stays instant. The pages themselves live in their features; page.tsx files only name one.
import { createElement } from "react";
import { type LazyPart, lazyPart } from "@/shared/lib/lazy-part";
import { isBoard, lookNow, useBoard } from "@/shared/lib/look";

const PAGES: { at: RegExp; warm: () => Promise<void> }[] = [];

function page<P extends object = object>(at: RegExp, load: () => Promise<React.ComponentType<P>>) {
  const Page = lazyPart(load);
  PAGES.push({ at, warm: Page.warm });
  return Page;
}

/** Downloads the page at this address, if it has not been yet. */
export function warmPage(path: string): Promise<void> | undefined {
  const at = path.length > 1 ? path.replace(/\/$/, "") : path;
  return PAGES.find((p) => p.at.test(at))?.warm();
}

export const ProjectsPage = page(/^\/$/, () => import("@/features/projects").then((m) => m.ProjectsPage));
export const ProjectSettingsPage = page(/^\/projects\/[^/]+\/settings$/, () => import("@/features/projects").then((m) => m.ProjectSettingsPage));
export const ProjectFilesPage = page(/^\/projects\/[^/]+\/files$/, () => import("@/features/attachments").then((m) => m.ProjectFilesPage));
export const ProjectBugsPage = page(/^\/projects\/[^/]+\/bugs$/, () => import("@/features/bugs").then((m) => m.ProjectBugsPage));
// Two pages are put together here from two features: the board shows the project's Bugs button, and a task the bugs
// about it. Bugs build on tasks, so the tasks feature can't import them itself.
export const BoardPage = page(/^\/projects\/[^/]+$/, () =>
  Promise.all([import("@/features/tasks").then((m) => m.BoardPage), import("@/features/bugs").then((m) => m.ProjectBugsButton)]).then(
    ([Board, BugsButton]) =>
      function BoardWithBugs() {
        return <Board bugs={(project) => <BugsButton project={project} />} />;
      },
  ),
);
export const TaskPage = page(/^\/tasks\/[^/]+$/, () =>
  Promise.all([import("@/features/tasks").then((m) => m.TaskPage), import("@/features/bugs").then((m) => m.TaskBugs)]).then(
    ([Task, Bugs]) =>
      function TaskWithBugs() {
        return <Task bugs={(o) => <Bugs {...o} />} />;
      },
  ),
);
export const MyTasksPage = page(/^\/my-tasks$/, () => import("@/features/tasks").then((m) => m.MyTasksPage));
export const BugsPage = page(/^\/bugs$/, () => import("@/features/bugs").then((m) => m.BugsPage));
export const BugPage = page(/^\/bugs\/[^/]+$/, () => import("@/features/bugs").then((m) => m.BugPage));
export const QuickActionsPage = page(/^\/quick-actions$/, () => import("@/features/bugs").then((m) => m.QuickActionsPage));
export const ChatPage = page(/^\/chat(\/|$)/, () => import("@/features/chat").then((m) => m.ChatPage));
// The dashboard is another page in a theme that is only a dashboard, and there it is for every job.
const DASHBOARDS: Record<"site" | "board", LazyPart<object>> = {
  site: lazyPart(() => import("@/features/reports").then((m) => m.DashboardPage)),
  board: lazyPart(() => import("@/features/glance").then((m) => m.GlancePage)),
};
PAGES.push({ at: /^\/dashboard$/, warm: () => DASHBOARDS[isBoard(lookNow()) ? "board" : "site"].warm() });
export const DashboardPage = () => createElement(DASHBOARDS[useBoard() ? "board" : "site"]);
export const ReportsPage = page(/^\/reports$/, () => import("@/features/reports").then((m) => m.ReportsPage));
export const OverviewPage = page(/^\/overview$/, () => import("@/features/overview").then((m) => m.OverviewPage));
export const NotificationsPage = page(/^\/notifications$/, () => import("@/features/notifications").then((m) => m.NotificationsPage));
export const AnnouncementsPage = page(/^\/announcements$/, () => import("@/features/announcements").then((m) => m.AnnouncementsPage));
export const AnnouncementPage = page(/^\/announcements\/[^/]+$/, () => import("@/features/announcements").then((m) => m.AnnouncementPage));
export const PerformancePage = page(/^\/performance$/, () => import("@/features/performance").then((m) => m.PerformancePage));
export const CriteriaPage = page(/^\/performance\/criteria$/, () => import("@/features/performance").then((m) => m.CriteriaPage));
export const PersonPage = page(/^\/performance\/[^/]+$/, () => import("@/features/performance").then((m) => m.PersonPage));
export const MemberPage = page(/^\/people\/[^/]+$/, () => import("@/features/profile").then((m) => m.MemberPage));
export const RatingsPage = page(/^\/ratings$/, () => import("@/features/ratings").then((m) => m.RatingsPage));
export const TeamsPage = page(/^\/teams$/, () => import("@/features/ratings").then((m) => m.TeamsPage));
export const TeamPage = page(/^\/teams\/[^/]+$/, () => import("@/features/ratings").then((m) => m.TeamPage));
export const CeoInboxPage = page(/^\/inbox$/, () => import("@/features/monitoring").then((m) => m.CeoInboxPage));
export const RequestsPage = page(/^\/requests$/, () => import("@/features/monitoring").then((m) => m.RequestsPage));
export const MonitoringPage = page(/^\/monitoring$/, () => import("@/features/monitoring").then((m) => m.MonitoringPage));
export const ReportBuilderPage = page(/^\/monitoring\/report$/, () => import("@/features/monitoring").then((m) => m.ReportBuilderPage));
export const RequestTrackingPage = page(/^\/monitoring\/requests$/, () => import("@/features/monitoring").then((m) => m.RequestTrackingPage));
export const AdminPage = page(/^\/admin$/, () => import("@/features/admin").then((m) => m.AdminPage));
export const HealthPage = page(/^\/admin\/health$/, () => import("@/features/admin").then((m) => m.HealthPage));
export const ImportPage = page(/^\/admin\/import$/, () => import("@/features/admin").then((m) => m.ImportPage));
export const SecurityPage = page(/^\/admin\/security$/, () => import("@/features/admin").then((m) => m.SecurityPage));
export const StructurePage = page(/^\/admin\/structure$/, () => import("@/features/admin").then((m) => m.StructurePage));
export const AuditPage = page(/^\/audit$/, () => import("@/features/admin").then((m) => m.AuditPage));
export const UsersPage = page(/^\/users$/, () => import("@/features/admin").then((m) => m.UsersPage));
export const AdvancedPage = page(/^\/advanced$/, () => import("@/features/advanced").then((m) => m.AdvancedPage));
export const IntegrationsPage = page(/^\/integrations$/, () => import("@/features/integrations").then((m) => m.IntegrationsPage));
export const PermissionsPage = page(/^\/permissions$/, () => import("@/features/advanced").then((m) => m.PermissionsPage));
