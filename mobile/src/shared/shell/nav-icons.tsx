// The picture of each page, the same Lucide icons as the website's menu (src/shared/shell/nav-icons.ts). A page added
// later gets a plain dot until it has one.
import {
  BarChart3,
  Bell,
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
  Megaphone,
  MessageCircle,
  ScrollText,
  ShieldCheck,
  SlidersHorizontal,
  Star,
  UserCog,
  Users,
  Zap,
} from "lucide-react-native";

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
  admin: ShieldCheck,
  audit: ScrollText,
  advanced: SlidersHorizontal,
  notifications: Bell,
};

export function NavIcon({ navKey, size = 20, color, strokeWidth = 1.8 }: { navKey: string; size?: number; color: string; strokeWidth?: number }) {
  const Icon = ICONS[navKey] ?? CircleDot;
  return <Icon size={size} color={color} strokeWidth={strokeWidth} />;
}
