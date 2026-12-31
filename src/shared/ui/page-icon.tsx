import {
  Bell, BarChart3,
  Bug,
  Building2,
  ClipboardList,
  FolderKanban,
  Inbox,
  LayoutDashboard,
  ListChecks,
  type LucideIcon,
  Megaphone,
  MessagesSquare,
  Plug,
  Radar,
  ScrollText,
  Settings,
  SlidersHorizontal,
  Star,
  Telescope,
  TrendingUp,
  UserCog,
  Users,
  Zap,
} from "lucide-react";
// What each page's circle shows (the keys of the menu, shared/lib/access.ts).
const ICON: Record<string, LucideIcon> = {
  sun: Building2,
  dashboard: LayoutDashboard,
  "my-tasks": ListChecks,
  projects: FolderKanban,
  chat: MessagesSquare,
  bugs: Bug,
  "quick-actions": Zap,
  announcements: Megaphone,
  notifications: Bell,
  overview: Telescope,
  shortcuts: Zap,
  performance: TrendingUp,
  teams: Users,
  users: UserCog,
  ratings: Star,
  reports: BarChart3,
  monitoring: Radar,
  inbox: Inbox,
  requests: ClipboardList,
  "request-tracking": Inbox,
  admin: Settings,
  audit: ScrollText,
  advanced: SlidersHorizontal,
  integrations: Plug,
};

/** The icon of what a page is for, alone (the circles of the Nodes map). */
export function PageIcon({ k }: { k: string }) {
  const Icon = ICON[k];
  return Icon ? <Icon aria-hidden="true" strokeWidth={1.75} /> : null;
}

/** A page as a node: a black circle with its icon (the dashboard's menu and the phone's bar). */
export function PageNode({ k }: { k: string }) {
  return (
    <span aria-hidden="true" className="page-node">
      <PageIcon k={k} />
    </span>
  );
}
