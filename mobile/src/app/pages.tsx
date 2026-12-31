// The page at an address: the website's own list of pages ((signed-in)/pages.tsx there), by the same addresses.
import type { ComponentType } from "react";
import * as P from "@web/app/(signed-in)/pages";
import NotFound from "@web/app/not-found";
import { AdminFrame } from "@/features/admin";
import { usePlace } from "@/shared/phone/address";

const inAdmin = (Page: ComponentType) => {
  const Framed = () => (
    <AdminFrame>
      <Page />
    </AdminFrame>
  );
  return Framed;
};
const PAGES: [RegExp, ComponentType][] = [
  [/^\/$/, P.ProjectsPage],
  [/^\/dashboard$/, P.DashboardPage],
  [/^\/my-tasks$/, P.MyTasksPage],
  [/^\/chat(\/|$)/, P.ChatPage],
  [/^\/tasks\/[^/]+$/, P.TaskPage],
  [/^\/projects\/[^/]+$/, P.BoardPage],
  [/^\/projects\/[^/]+\/settings$/, P.ProjectSettingsPage],
  [/^\/projects\/[^/]+\/files$/, P.ProjectFilesPage],
  [/^\/projects\/[^/]+\/bugs$/, P.ProjectBugsPage],
  [/^\/bugs$/, P.BugsPage],
  [/^\/bugs\/[^/]+$/, P.BugPage],
  [/^\/quick-actions$/, P.QuickActionsPage],
  [/^\/reports$/, P.ReportsPage],
  [/^\/overview$/, P.OverviewPage],
  [/^\/notifications$/, P.NotificationsPage],
  [/^\/announcements$/, P.AnnouncementsPage],
  [/^\/announcements\/[^/]+$/, P.AnnouncementPage],
  [/^\/performance$/, P.PerformancePage],
  [/^\/performance\/criteria$/, P.CriteriaPage],
  [/^\/performance\/[^/]+$/, P.PersonPage],
  [/^\/people\/[^/]+$/, P.MemberPage],
  [/^\/ratings$/, P.RatingsPage],
  [/^\/teams$/, P.TeamsPage],
  [/^\/teams\/[^/]+$/, P.TeamPage],
  [/^\/inbox$/, P.CeoInboxPage],
  [/^\/requests$/, P.RequestsPage],
  [/^\/monitoring$/, P.MonitoringPage],
  [/^\/monitoring\/report$/, P.ReportBuilderPage],
  [/^\/monitoring\/requests$/, P.RequestTrackingPage],
  [/^\/admin$/, inAdmin(P.AdminPage)],
  [/^\/admin\/health$/, inAdmin(P.HealthPage)],
  [/^\/admin\/import$/, inAdmin(P.ImportPage)],
  [/^\/admin\/security$/, inAdmin(P.SecurityPage)],
  [/^\/admin\/structure$/, inAdmin(P.StructurePage)],
  [/^\/audit$/, P.AuditPage],
  [/^\/users$/, P.UsersPage],
  [/^\/advanced$/, P.AdvancedPage],
  [/^\/permissions$/, P.PermissionsPage],
  [/^\/integrations$/, P.IntegrationsPage],
];

const pageAt = (path: string) => PAGES.find(([at]) => at.test(path))?.[1];
/** Whether there is a page at this address. */
export const isPage = (path: string) => !!pageAt(path);

/** The page of the screen it is drawn in. */
export function PageHere() {
  const Page = pageAt(usePlace().path) ?? NotFound;
  return <Page />;
}
