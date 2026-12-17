import { usePathname } from "next/navigation";
import { useMemo } from "react";
import type { User } from "@/shared/api/types";
import { activeNavKey, NAV } from "@/shared/lib/access";
import { useFmt } from "@/shared/lib/i18n";
import { AccountMenu, type ProfileSlot } from "./account-menu";
import { HistoryButtons } from "./history-buttons";
import { Logo } from "./logo";
import { NavIcon } from "./nav-icons";

/**
 * The floating top bar. Since the pages moved to the rail on the left (side-rail.tsx, 12 December 2026) it says where
 * you are, like the reference: today's date over the page's icon and name. Then search, the bell and the account.
 * On a phone the rail is a bar at the bottom with no logo, so the logo stays here. Back and forward (like Chrome) sit on
 * the bar's left edge in both languages: before the date in English, after the account in Arabic. Not on a phone: it has
 * its own back.
 */
export function TopNav({ user, actions, profile, switches, badge }: { user: User; actions?: React.ReactNode; profile?: ProfileSlot; switches?: React.ReactNode; badge?: React.ReactNode }) {
  const { tr, lang } = useFmt();
  const key = activeNavKey(usePathname());
  const page = NAV.find((item) => item.key === key);
  const today = useMemo(
    () => new Intl.DateTimeFormat(lang === "ar" ? "ar-IQ-u-nu-latn" : "en-GB", { weekday: "long", day: "numeric", month: "long" }).format(new Date()),
    [lang],
  );

  return (
    <header className="sticky top-[calc(0.75rem+env(safe-area-inset-top))] z-30 print:hidden mx-3 mt-3 flex items-center justify-between gap-3 rounded-2xl border border-line bg-card px-2.5 py-2 shadow-card sm:mx-7">
      {/* On the smallest phones (320 px) the name gives way to the buttons ("…"), so the bar never pushes the page wide. */}
      <div className="min-w-0 md:hidden [&_a]:min-w-0 [&_span]:truncate">
        <Logo />
      </div>
      <div className="hidden min-w-0 items-center gap-2 md:flex">
        {lang === "en" && <HistoryButtons className="border-e border-line pe-1.5" />}
        <div className="min-w-0 ps-2">
        <p className="text-xs text-faint">{today}</p>
        {page && (
          <p className="flex items-center gap-1.5 text-sm font-semibold">
            <NavIcon navKey={page.key} size={15} strokeWidth={2} aria-hidden="true" className="text-accent" />
            <span className="truncate">{tr(page.ar, page.en)}</span>
          </p>
        )}
        </div>
      </div>
      <div className="flex items-center gap-1">
        {actions}
        <AccountMenu user={user} profile={profile} switches={switches} badge={badge} />
        {lang === "ar" && <HistoryButtons className="hidden border-s border-line ps-1.5 md:flex" />}
      </div>
    </header>
  );
}
