import { MoreHorizontal, PanelRightClose, PanelRightOpen } from "lucide-react";
import Link from "next/link";
import { useSyncExternalStore } from "react";
import type { NavItem } from "@/shared/lib/access";
import { BRAND } from "@/shared/lib/brand";
import { useFmt } from "@/shared/lib/i18n";
import { cn } from "@/shared/lib/utils";
import { PageDisc } from "@/shared/ui";

// The menu's three parts, in the order people need them: the daily work, how it is going, and the office's own pages.
// A page not named here (a new one) joins the last part.
const GROUPS: { key: string; ar: string; en: string; pages: string[] }[] = [
  { key: "work", ar: "العمل", en: "Work", pages: ["dashboard", "my-tasks", "projects", "chat", "quick-actions", "announcements"] },
  { key: "people", ar: "الأداء والفرق", en: "People and results", pages: ["performance", "teams", "ratings", "reports", "monitoring", "request-tracking"] },
  { key: "office", ar: "الإدارة", en: "Office", pages: [] },
];

// Wide (names) or narrow (planets only): the person's choice, kept on this device; a small laptop starts narrow.
const KEY = "p3.menu";
const listeners = new Set<() => void>();
function subscribe(cb: () => void) {
  const narrow = window.matchMedia("(max-width: 1179px)");
  listeners.add(cb);
  narrow.addEventListener("change", cb);
  return () => {
    listeners.delete(cb);
    narrow.removeEventListener("change", cb);
  };
}
function readSmall() {
  if (window.matchMedia("(max-width: 1179px)").matches) return true;
  try {
    return localStorage.getItem(KEY) === "small";
  } catch {
    return false;
  }
}
/** Is the side menu narrow now, and a way to change it. */
export function useSmallMenu(): [boolean, (small: boolean) => void] {
  const small = useSyncExternalStore(subscribe, readSmall, () => false);
  return [
    small,
    (on) => {
      try {
        localStorage.setItem(KEY, on ? "small" : "wide");
      } catch {
        // A private window: the menu stays as it is.
      }
      listeners.forEach((l) => l());
    },
  ];
}

/**
 * The menu beside every page on a computer (Yasser, 22 December 2026: the pages were confusing: nothing stayed in its
 * place and there was no menu). It is the galaxy map as a column: the company's sun on top opens the map, and under it
 * the same planets, in the same colours, on one orbit line. It never moves and never hides, whatever the page.
 */
export function SideMenu({ items, active, onMap, small, onSmall }: { items: NavItem[]; active: string | undefined; onMap: () => void; small: boolean; onSmall: (small: boolean) => void }) {
  const { tr } = useFmt();
  const named = new Set(GROUPS.flatMap((g) => g.pages));
  const groups = GROUPS.map((g) => ({ ...g, items: items.filter((i) => (g.pages.length ? g.pages.includes(i.key) : !named.has(i.key))) })).filter((g) => g.items.length);
  const Toggle = small ? PanelRightOpen : PanelRightClose;
  const mapName = tr("خريطة المجرة", "Galaxy map");
  return (
    <div className={cn("side-menu print:hidden", small && "is-small")}>
      <button type="button" onClick={onMap} title={mapName} className="side-map">
        <PageDisc k="sun" />
        <span className="side-text">
          <b dir="auto">{tr(BRAND.ar, BRAND.en)}</b>
          <span>{mapName}</span>
        </span>
      </button>
      <nav aria-label={tr("القائمة الرئيسية", "Main menu")} className="side-nav">
        {groups.map((g) => (
          <div key={g.key} role="group" aria-label={tr(g.ar, g.en)} className="side-group">
            <p aria-hidden="true" className="side-label">
              {tr(g.ar, g.en)}
            </p>
            <ul>
              {g.items.map((i) => (
                <li key={i.key}>
                  <Link href={i.href} aria-current={i.key === active ? "page" : undefined} title={small ? tr(i.ar, i.en) : undefined} className="side-link">
                    <PageDisc k={i.key} />
                    <span className="side-text">{tr(i.ar, i.en)}</span>
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </nav>
      <button type="button" onClick={() => onSmall(!small)} aria-expanded={!small} className="side-fold" title={small ? tr("وسّع القائمة", "Widen the menu") : undefined}>
        <Toggle size={17} aria-hidden="true" className="ltr:-scale-x-100" />
        <span className="side-text">{small ? tr("وسّع القائمة", "Widen the menu") : tr("صغّر القائمة", "Narrow the menu")}</span>
      </button>
    </div>
  );
}

// What a phone's bar shows first, in this order: what people open many times a day.
const PHONE_FIRST = ["dashboard", "my-tasks", "projects", "chat", "announcements", "performance", "reports", "requests", "admin", "audit"];

/** The menu on a phone: the four pages this job opens most, and the map for the rest, along the bottom of the screen. */
export function PhoneBar({ items, active, onMap }: { items: NavItem[]; active: string | undefined; onMap: () => void }) {
  const { tr } = useFmt();
  const first = PHONE_FIRST.flatMap((k) => items.find((i) => i.key === k) ?? []).slice(0, 4);
  const elsewhere = !!active && !first.some((i) => i.key === active);
  return (
    <nav aria-label={tr("القائمة الرئيسية", "Main menu")} className="phone-bar print:hidden">
      {first.map((i) => (
        <Link key={i.key} href={i.href} aria-current={i.key === active ? "page" : undefined} className="phone-tab">
          <PageDisc k={i.key} />
          <span className="truncate">{tr(i.ar, i.en)}</span>
        </Link>
      ))}
      <button type="button" onClick={onMap} data-here={elsewhere || undefined} className="phone-tab" title={tr("خريطة المجرة", "Galaxy map")}>
        <span aria-hidden="true" className="gx-disc is-plain">
          <MoreHorizontal strokeWidth={2} />
        </span>
        <span className="truncate">{tr("كل الصفحات", "All pages")}</span>
      </button>
    </nav>
  );
}
