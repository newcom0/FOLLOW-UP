import { Orbit } from "lucide-react";
import { usePathname } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import type { User } from "@/shared/api/types";
import { activeNavKey, NAV } from "@/shared/lib/access";
import { useFmt } from "@/shared/lib/i18n";
import { cn } from "@/shared/lib/utils";
import { AccountMenu, type ProfileSlot } from "./account-menu";
import { DesignButton } from "./design-switch";
import { HistoryButtons } from "./history-buttons";

/**
 * The top of the page: the search and, across from it, the bell and the account; back and forward beside the search on a
 * computer. On a phone and on the galaxy map, where there is no side menu, the name of the page you are on is here too,
 * and pressing it opens or closes the map.
 */
export function TopNav({
  user,
  search,
  actions,
  profile,
  switches,
  badge,
  map,
  onMap,
}: {
  user: User;
  search?: React.ReactNode;
  actions?: React.ReactNode;
  profile?: ProfileSlot;
  switches?: React.ReactNode;
  /** A small button on the avatar's corner (the special membership badge, TSK-1142). */
  badge?: React.ReactNode;
  /** The galaxy map is open. */
  map: boolean;
  onMap: () => void;
}) {
  const { tr, lang } = useFmt();
  const key = activeNavKey(usePathname());
  const page = NAV.find((item) => item.key === key);
  const today = useMemo(
    () => new Intl.DateTimeFormat(lang === "ar" ? "ar-IQ-u-nu-latn" : "en-GB", { weekday: "long", day: "numeric", month: "long" }).format(new Date()),
    [lang],
  );

  // Scrolled into a page, a soft band of night comes in behind the controls, so the page's title never runs under them.
  const [scrolled, setScrolled] = useState(false);
  useEffect(() => {
    const check = () => setScrolled(window.scrollY > 24);
    check();
    window.addEventListener("scroll", check, { passive: true });
    return () => window.removeEventListener("scroll", check);
  }, []);

  return (
    <header data-scrolled={scrolled || undefined} className="galaxy-top pointer-events-none sticky top-[env(safe-area-inset-top)] z-30 flex items-center gap-2 px-4 py-3 sm:px-7 print:hidden">
      <button type="button" onClick={onMap} className={cn("galaxy-where pointer-events-auto group me-auto flex min-w-0 items-center gap-3 rounded-full py-1 ps-1 pe-4 text-start", !map && "md:hidden")} title={tr("خريطة المجرة", "Galaxy map")}>
        <span className="galaxy-orb flex size-10 shrink-0 items-center justify-center rounded-full">
          <Orbit size={18} strokeWidth={1.6} aria-hidden="true" />
        </span>
        <span className="min-w-0">
          <span className="block truncate text-[11px] tracking-wide text-faint">{today}</span>
          <span className="block truncate text-sm font-semibold">
            {page ? tr(page.ar, page.en) : tr("خريطة المجرة", "Galaxy map")}
            <span className="sr-only"> · {map ? tr("أغلق خريطة المجرة", "Close the galaxy map") : tr("افتح خريطة المجرة", "Open the galaxy map")}</span>
          </span>
        </span>
      </button>
      <div className={cn("top-search pointer-events-auto flex items-center gap-2", !map && "md:me-auto")}>
        <HistoryButtons className="hidden md:flex" />
        {search}
      </div>
      <div className="pointer-events-auto flex items-center gap-1">
        {!map && <span className="me-2 hidden text-[13px] text-muted lg:block">{today}</span>}
        <DesignButton />
        {actions}
        <AccountMenu user={user} profile={profile} switches={switches} badge={badge} />
      </div>
    </header>
  );
}
