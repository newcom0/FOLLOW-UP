// Every page of the site on the home of the app (Yasser, 30 December 2026: "in the new layout I can't see all the pages").
// The main sections are the home's big circles, as on the website's map. The pages that lie inside them there (the bugs, the
// tools of the management, the whole lists and tables) stand under them, in groups, each one press away. Who has which page
// is the website's own rule: the menu of the person's job, and what each page says itself (whole.tsx).
import { FileText, SlidersHorizontal } from "lucide-react";
import { useMemo, type ComponentProps } from "react";
import type { MapNode } from "@web/shared/ui/nodes/node-map";
import { placeNode, placesFor } from "@web/features/nodes-map/manage";
import { NodesMap as WebNodesMap } from "@web/features/nodes-map/nodes-map";
import { hereOf } from "@web/features/nodes-map/place";
import { useMyPages } from "@web/features/nodes-map/sections";
import { wholeOf, withWhole } from "@web/features/nodes-map/whole";
import type { User } from "@/shared/api/types";
import { activeNavKey } from "@/shared/lib/access";
import type { Fmt } from "@/shared/lib/format";
import { useFmt } from "@/shared/lib/i18n";
import { useUser } from "@/shared/lib/session";
import { PageIcon } from "@/shared/ui";
import { AllPagesContext, type PageGroup } from "@/shared/ui/nodes/phone/all-pages";

/** The whole lists and tables, by their address, named so that each says what it is without the circle it hangs from. */
const TABLES: [href: string, ar: string, en: string][] = [
  ["/", "قائمة المشاريع", "Projects list"],
  ["/my-tasks", "قائمة مهامي", "My task list"],
  ["/bugs", "قائمة الأخطاء", "Bugs list"],
  ["/dashboard", "أرقام المشاريع", "Project numbers"],
  ["/overview", "جدول النظرة العامة", "Overview table"],
  // (The numbers of everyone, or one's own: its name is the page's.)
  ["/performance", "", ""],
  ["/teams", "قائمة الفرق", "Teams list"],
  ["/ratings", "منصة التقييم", "Rating stage"],
  ["/reports", "التقارير كجداول", "Report tables"],
  ["/monitoring", "ملاحظات للطباعة", "Notes to print"],
  ["/monitoring/requests", "قائمة الطلبات", "Requests list"],
  ["/inbox", "ملاحظات للطباعة", "Notes to print"],
];

export function pageGroups(user: User, keys: string[], f: Fmt): PageGroup[] {
  const { tr } = f, has = (key: string) => keys.includes(key);
  // A light circle: the main sections stay the main thing.
  const page = (key: string, ar: string, en: string, href: string, face: React.ReactNode): MapNode => ({ key: `page-${key}`, label: tr(ar, en), href, face, look: "todo" });
  const whole = (href: string, ar = "", en = ""): MapNode[] => {
    const found = has(activeNavKey(href) ?? "") ? wholeOf(hereOf(withWhole(href)), user, keys) : null;
    return found ? [page(found.whole.key, ar || found.whole.ar, en || found.whole.en, withWhole(href), found.whole.face)] : [];
  };
  const more = [
    ...(has("bugs") ? [page("bugs", "الأخطاء البرمجية", "Bugs", "/bugs", <PageIcon k="bugs" />)] : []),
    ...(has("quick-actions") ? [page("quick", "إجراءات سريعة", "Quick actions", "/quick-actions", <PageIcon k="quick-actions" />)] : []),
    ...(has("request-tracking") ? [page("tracking", "طلبات الموظفين", "Employee requests", "/monitoring/requests", <PageIcon k="request-tracking" />)] : []),
    ...(has("monitoring") ? [page("report", "تقرير بالأرقام", "Report in numbers", "/monitoring/report", <FileText />)] : []),
    ...(has("performance") ? [page("criteria", "معايير التقييم", "Review criteria", "/performance/criteria", <SlidersHorizontal />)] : []),
    page("notifications", "الإشعارات", "Notifications", "/notifications", <PageIcon k="notifications" />),
  ];
  const places = placesFor(keys);
  const manage = places.map((p): MapNode => ({ ...placeNode(p, null, 0, new Date(0), f, places.includes("structure")), key: `page-${p}`, look: "todo" }));
  return [
    { key: "more", label: tr("صفحات أخرى", "More pages"), nodes: more },
    { key: "manage", label: tr("الإدارة", "Management"), nodes: [...manage, ...whole("/admin")] },
    { key: "tables", label: tr("قوائم وجداول كاملة", "Full lists and tables"), nodes: TABLES.flatMap(([href, ar, en]) => whole(href, ar, en)) },
  ].filter((g) => g.nodes.length > 0);
}

export function NodesMap(p: ComponentProps<typeof WebNodesMap>) {
  const f = useFmt(), user = useUser(), pages = useMyPages();
  const groups = useMemo(() => pageGroups(user, pages.map((n) => n.key), f), [user, pages, f]);
  return (
    <AllPagesContext value={groups}>
      <WebNodesMap {...p} />
    </AllPagesContext>
  );
}
