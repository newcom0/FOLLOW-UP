// The parts of the advanced settings by name, with their icons: the page's tree and the nodes of the map.
import { BellRing, CalendarDays, FileClock, Hash, Home, KeyRound, ListChecks, Megaphone, ToggleRight, UserCheck, UserCog, type LucideIcon } from "lucide-react";
import type { PartKey } from "./part-links";

export const PART_NAMES: Record<PartKey, { ar: string; en: string; icon: LucideIcon }> = {
  home: { ar: "الرئيسية", en: "Home", icon: Home },
  work: { ar: "الدوام والعطل والمواعيد", en: "Working time and due dates", icon: CalendarDays },
  tasks: { ar: "المهام والاعتماد", en: "Tasks and approvals", icon: ListChecks },
  permissions: { ar: "من يحق له ماذا", en: "Who may do what", icon: UserCheck },
  roles: { ar: "الوظائف والأدوار", en: "Jobs and roles", icon: UserCog },
  notify: { ar: "من يصله كل إشعار", en: "Who gets which notification", icon: BellRing },
  features: { ar: "تشغيل الميزات وإيقافها", en: "Feature switches", icon: ToggleRight },
  security: { ar: "الدخول والأمان", en: "Sign-in and security", icon: KeyRound },
  names: { ar: "رموز المهام والمشاريع", en: "Codes of tasks and projects", icon: Hash },
  announce: { ar: "الإعلان ووضع القراءة", en: "Banner and read-only", icon: Megaphone },
  history: { ar: "سجل التغييرات والقيم الأصلية", en: "Change history and defaults", icon: FileClock },
};
