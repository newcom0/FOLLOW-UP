import { usePathname } from "next/navigation";
import { useFmt } from "@/shared/lib/i18n";
import { useUser } from "@/shared/lib/session";
import { featureOn, useSiteLive } from "@/shared/lib/site";
import { SiteNotices } from "./site-notices";
import type { ProfileSlot } from "./account-menu";
import { SideRail } from "./side-rail";
import { TopNav } from "./top-nav";
import { WelcomeSplash } from "./welcome-splash";

/**
 * The frame around every signed-in page: the welcome splash (once each time the app opens, unless the CEO switched it
 * off), a "skip to content" link for keyboards, the pages rail on the left (a bar at the bottom on a phone), the top bar, the CEO's banner and read-only notice, and the page.
 * `actions` are extra buttons for the top bar (the notifications bell), and `profile` the profile window of the account
 * menu, `switches` more switches for it (Notifications on/off), and `badge` a small button on the avatar's corner (the
 * special membership badge, TSK-1142). `app/` passes them in, so this shared frame never
 * imports a feature.
 */
export function AppFrame({
  children,
  actions,
  profile,
  switches,
  badge,
}: {
  children: React.ReactNode;
  actions?: React.ReactNode;
  profile?: ProfileSlot;
  switches?: React.ReactNode;
  badge?: React.ReactNode;
}) {
  const { tr } = useFmt();
  const user = useUser();
  const live = useSiteLive();
  // Each part of the site (projects, chat, bugs…) settles in when you move to it. The key is the first part of the
  // address only, so moving inside a part (one chat to another) keeps what is on screen instead of drawing it again.
  const part = usePathname().split("/")[1] ?? "";

  return (
    <div className="flex min-h-dvh flex-col pb-[calc(4.75rem+env(safe-area-inset-bottom))] md:pb-0 md:pl-[5.25rem] print:p-0">
      <a href="#main" className="sr-only focus:not-sr-only focus:absolute focus:start-4 focus:top-4 focus:z-50 focus:rounded-lg focus:bg-card focus:px-4 focus:py-2">
        {tr("تخطَّ إلى المحتوى", "Skip to content")}
      </a>
      {featureOn(live, "welcome", user.role) && <WelcomeSplash />}
      <SideRail user={user} />
      <TopNav user={user} actions={actions} profile={profile} switches={switches} badge={badge} />
      <SiteNotices role={user.role} />
      <main id="main" className="flex min-h-0 flex-1 flex-col px-3 pt-5 pb-8 sm:px-7">
        <div key={part} className="settle flex min-h-0 flex-1 flex-col">
          {children}
        </div>
      </main>
    </div>
  );
}
