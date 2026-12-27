import { MoreHorizontal, PanelRightClose, PanelRightOpen } from "lucide-react";
import Link from "next/link";
import { useState, useSyncExternalStore } from "react";
import type { NavItem } from "@/shared/lib/access";
import { BRAND } from "@/shared/lib/brand";
import { useFmt } from "@/shared/lib/i18n";
import { cn } from "@/shared/lib/utils";
import { Dialog, NodesMark, PageNode, TONES } from "@/shared/ui";

// The menu's three parts, in the order people need them: the daily work, how it is going, and the office's own pages.
// A page not named here (a new one) joins the last part.
const GROUPS: { key: string; ar: string; en: string; pages: string[] }[] = [
  { key: "work", ar: "العمل", en: "Work", pages: ["dashboard", "my-tasks", "projects", "chat", "quick-actions", "announcements"] },
  { key: "people", ar: "الأداء والفرق", en: "People and results", pages: ["overview", "performance", "teams", "ratings", "reports", "monitoring", "request-tracking"] },
  { key: "office", ar: "الإدارة", en: "Office", pages: [] },
];
function inGroups(items: NavItem[]) {
  const named = new Set(GROUPS.flatMap((g) => g.pages));
  return GROUPS.map((g) => ({ ...g, items: items.filter((i) => (g.pages.length ? g.pages.includes(i.key) : !named.has(i.key))) })).filter((g) => g.items.length);
}
/** Each page's colour in a world (app/worlds.css), going round down the whole menu. */
function tinted(groups: ReturnType<typeof inGroups>) {
  let n = 0;
  return groups.map((g) => ({ ...g, items: g.items.map((i) => ({ ...i, tone: n++ % TONES })) }));
}

// Wide (names) or narrow (circles only): the person's choice, kept on this device; a small laptop starts narrow.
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

interface MenuProps {
  items: NavItem[];
  active: string | undefined;
  /** The page the mark at the top opens: the person's first page. */
  home: string;
}

/**
 * The menu beside every page on a computer: the site's pages as nodes on one line, down from the mark. The page that is
 * open is the big one, with its name inside it, and its arm holds the page's sheet (app/nodes-dashboard.css). It never
 * moves and never hides, whatever the page.
 */
export function SideMenu({ items, active, home, small, onSmall }: MenuProps & { small: boolean; onSmall: (small: boolean) => void }) {
  const { tr } = useFmt();
  const Toggle = small ? PanelRightOpen : PanelRightClose;
  return (
    <div className={cn("nb-menu print:hidden", small && "is-small")}>
      <Link href={home} className="nb-brand" title={small ? tr(BRAND.ar, BRAND.en) : undefined}>
        <NodesMark size={44} />
        <b dir="auto" className="nb-text">
          {tr(BRAND.ar, BRAND.en)}
        </b>
      </Link>
      <nav aria-label={tr("القائمة الرئيسية", "Main menu")} className="nb-nav">
        {tinted(inGroups(items)).map((g) => (
          <div key={g.key} role="group" aria-label={tr(g.ar, g.en)} className="nb-group">
            <p aria-hidden="true" className="nb-label">
              {tr(g.ar, g.en)}
            </p>
            <ul>
              {g.items.map((i) => (
                <li key={i.key} data-tone={i.tone}>
                  <Link href={i.href} aria-current={i.key === active ? "page" : undefined} title={small ? tr(i.ar, i.en) : undefined} className="nb-link">
                    <span className="nb-node">
                      <PageNode k={i.key} />
                      <span className="nb-text">{tr(i.ar, i.en)}</span>
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </nav>
      <button type="button" onClick={() => onSmall(!small)} aria-expanded={!small} className="nb-fold" title={small ? tr("وسّع القائمة", "Widen the menu") : undefined}>
        <Toggle size={17} aria-hidden="true" className="ltr:-scale-x-100" />
        <span className="nb-text">{small ? tr("وسّع القائمة", "Widen the menu") : tr("صغّر القائمة", "Narrow the menu")}</span>
      </button>
    </div>
  );
}

// What a phone's bar shows first, in this order: what people open many times a day.
const PHONE_FIRST = ["dashboard", "my-tasks", "projects", "chat", "announcements", "overview", "performance", "reports", "requests", "admin", "audit"];

/** The menu on a phone: the four pages this job opens most on one line along the bottom, and a window with all of them. */
export function PhoneBar({ items, active }: Omit<MenuProps, "home">) {
  const { tr } = useFmt();
  const [all, setAll] = useState(false);
  const first = PHONE_FIRST.flatMap((k) => items.find((i) => i.key === k) ?? []).slice(0, 4);
  const elsewhere = !!active && !first.some((i) => i.key === active);
  return (
    <>
      <nav aria-label={tr("القائمة الرئيسية", "Main menu")} className="nb-bar print:hidden">
        {first.map((i, k) => (
          <Link key={i.key} href={i.href} data-tone={k} aria-current={i.key === active ? "page" : undefined} className="nb-tab">
            <PageNode k={i.key} />
            <span className="truncate">{tr(i.ar, i.en)}</span>
          </Link>
        ))}
        <button type="button" aria-haspopup="dialog" onClick={() => setAll(true)} data-here={elsewhere || undefined} className="nb-tab">
          <span aria-hidden="true" className="page-node is-hollow">
            <MoreHorizontal strokeWidth={2} />
          </span>
          <span className="truncate">{tr("كل الصفحات", "All pages")}</span>
        </button>
      </nav>
      <Dialog open={all} onClose={() => setAll(false)} title={tr("كل الصفحات", "All pages")}>
        <nav aria-label={tr("كل الصفحات", "All pages")} className="flex flex-col gap-5">
          {inGroups(items).map((g) => (
            <section key={g.key} className="flex flex-col gap-3">
              <h3 className="text-[13px] text-muted">{tr(g.ar, g.en)}</h3>
              <ul className="grid grid-cols-3 gap-x-2 gap-y-4">
                {g.items.map((i) => (
                  <li key={i.key}>
                    <Link href={i.href} aria-current={i.key === active ? "page" : undefined} onClick={() => setAll(false)} className="nb-tab">
                      <PageNode k={i.key} />
                      <span>{tr(i.ar, i.en)}</span>
                    </Link>
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </nav>
      </Dialog>
    </>
  );
}
