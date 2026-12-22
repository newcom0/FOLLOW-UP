import {
  BarChart3,
  Bug,
  CircleDot,
  ClipboardList,
  Eye,
  FolderKanban,
  Gauge,
  Inbox,
  LayoutGrid,
  ListTodo,
  type LucideIcon,
  type LucideProps,
  Megaphone,
  MessageCircle,
  ScrollText,
  ShieldCheck,
  Star,
  SlidersHorizontal,
  UserCog,
  Users,
  Zap,
} from "lucide-react";
import { createElement } from "react";

/** The picture of each page in the side rail (shared/lib/access.ts NAV). A page added later gets a plain dot until it has one. */
const ICONS: Record<string, LucideIcon> = {
  dashboard: LayoutGrid,
  "my-tasks": ListTodo,
  projects: FolderKanban,
  chat: MessageCircle,
  bugs: Bug,
  "quick-actions": Zap,
  announcements: Megaphone,
  performance: Gauge,
  teams: Users,
  ratings: Star,
  reports: BarChart3,
  monitoring: Eye,
  users: UserCog,
  inbox: Inbox,
  requests: ClipboardList,
  "request-tracking": Inbox,
  admin: ShieldCheck,
  audit: ScrollText,
  advanced: SlidersHorizontal,
  permissions: ShieldCheck,
};

/** A page's picture, drawn by its key (a fixed component, so React keeps it between draws). */
export function NavIcon({ navKey, ...props }: { navKey: string } & LucideProps) {
  return createElement(ICONS[navKey] ?? CircleDot, props);
}
