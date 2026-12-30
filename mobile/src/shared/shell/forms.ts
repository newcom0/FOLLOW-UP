// The designs of the app. The website has two (shared/lib/design.tsx: the Nodes map and the Nodes dashboard); here the map
// has two forms, so there are three to choose from: its pages, made for a phone and a tablet and the main one (Yasser,
// 30 December 2026: "make it as the main design for mobile and tablets"), the free map, and the dashboard.
import { LayoutDashboard, type LucideIcon, Spline, Waypoints } from "lucide-react";
import { DESIGNS } from "@web/shared/shell/design-switch";
import { setDesign, useChosenDesign, useDesign } from "@/shared/lib/design";
import { setWay, useWay } from "@/shared/ui/nodes/phone/way";

export type Form = "pages" | "map" | "dashboard";
export const FORM_KEYS: readonly Form[] = ["pages", "map", "dashboard"];
export const MAIN: Form = "pages";

export const FORMS: Record<Form, { ar: string; en: string; aboutAr: string; aboutEn: string; icon: LucideIcon }> = {
  pages: {
    ar: "صفحات Nodes",
    en: "Nodes pages",
    aboutAr: "كل الأقسام دوائر على خط واحد، وكل ما تفتحه صفحة كاملة، مع شريط في الأسفل. مصمّم للهاتف والتابلت.",
    aboutEn: "All sections are circles on one line, everything you open is a full page, and a bar stays at the bottom. Made for phones and tablets.",
    icon: Spline,
  },
  map: { ...DESIGNS.nodes, icon: Waypoints },
  dashboard: {
    ...DESIGNS.dashboard,
    aboutAr: "الألوان والدوائر نفسها، مع صفحات كاملة بالقوائم والأرقام وشريط في الأسفل. الأقرب إلى البرامج التي تعرفها.",
    aboutEn: "The same colours and circles, with full pages of lists and numbers and a bar at the bottom. The closest to the programs you know.",
    icon: LayoutDashboard,
  },
};

/** The one that is drawn now. */
export function useForm(): Form {
  const design = useDesign(), way = useWay();
  return design === "dashboard" ? "dashboard" : way === "line" ? "pages" : "map";
}
/** The one this person chose; null when they have not been asked yet. */
export function useChosenForm(): Form | null {
  const chosen = useChosenDesign(), form = useForm();
  return chosen === null ? null : form;
}
export function setForm(userId: number, form: Form) {
  if (form !== "dashboard") setWay(form === "pages" ? "line" : "map");
  setDesign(userId, form === "dashboard" ? "dashboard" : "nodes");
}
