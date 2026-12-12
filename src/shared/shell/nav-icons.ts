import {
  BarChart3,
  Bug,
  CircleDot,
  ClipboardList,
  Eye,
  FlaskConical,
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
  reports: BarChart3,
  monitoring: Eye,
  trials: FlaskConical,
  users: UserCog,
  inbox: Inbox,
  requests: ClipboardList,
  admin: ShieldCheck,
  audit: ScrollText,
  advanced: SlidersHorizontal,
};

/** A page's picture, drawn by its key (a fixed component, so React keeps it between draws). */
export function NavIcon({ navKey, ...props }: { navKey: string } & LucideProps) {
  return createElement(ICONS[navKey] ?? CircleDot, props);
}
