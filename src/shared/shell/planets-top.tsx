import { Orbit } from "lucide-react";
import { usePathname } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import type { User } from "@/shared/api/types";
import { activeNavKey, NAV } from "@/shared/lib/access";
import { useFmt } from "@/shared/lib/i18n";
import { AccountMenu, type ProfileSlot } from "./account-menu";
import { DesignButton } from "./design-switch";
import { HistoryButtons } from "./history-buttons";

/**
 * The top of the page (the galaxy design): no bar, the controls float on the night. On the start side the planet you
 * are on (a small lit orb with the page's name, under today's date); pressing it opens the whole galaxy map. On the
 * end side search, the bell and the account as round orbs, and back and forward (not on a phone: it has its own back).
 */
export function PlanetsTop({
  user,
  search,
  actions,
  profile,
  switches,
  badge,
  onMap,
}: {
  user: User;
  search?: React.ReactNode;
  actions?: React.ReactNode;
  profile?: ProfileSlot;
  switches?: React.ReactNode;
  /** A small button on the avatar's corner (the special membership badge, TSK-1142). */
  badge?: React.ReactNode;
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
    <header data-scrolled={scrolled || undefined} className="galaxy-top pointer-events-none sticky top-[env(safe-area-inset-top)] z-30 flex items-center justify-between gap-3 px-3 py-3 sm:px-7 print:hidden">
      <button type="button" onClick={onMap} className="galaxy-where pointer-events-auto group flex min-w-0 items-center gap-3 rounded-full py-1 ps-1 pe-4 text-start" title={tr("خريطة المجرة", "Galaxy map")}>
        <span className="galaxy-orb flex size-10 shrink-0 items-center justify-center rounded-full">
          <Orbit size={18} strokeWidth={1.6} aria-hidden="true" />
        </span>
        <span className="min-w-0">
          <span className="block truncate text-[11px] tracking-wide text-faint">{today}</span>
          <span className="block truncate text-sm font-semibold">
            {page ? tr(page.ar, page.en) : tr("خريطة المجرة", "Galaxy map")}
            <span className="sr-only"> · {tr("افتح خريطة المجرة", "Open the galaxy map")}</span>
          </span>
        </span>
      </button>
      <div className="galaxy-controls pointer-events-auto flex items-center gap-1 rounded-full p-1">
        {search}
        <DesignButton />
        {actions}
        <AccountMenu user={user} profile={profile} switches={switches} badge={badge} />
        <HistoryButtons className="hidden border-s border-line ps-1 md:flex" />
      </div>
    </header>
  );
}
