import { usePathname } from "next/navigation";
import Link from "next/link";
import { useMemo } from "react";
import { activeNavKey, NAV } from "@/shared/lib/access";
import { BRAND } from "@/shared/lib/brand";
import { useFmt } from "@/shared/lib/i18n";
import { useUser } from "@/shared/lib/session";
import { LookScene } from "@/shared/scenes";
import { NodesMark, useNow } from "@/shared/ui";
import { AccountMenu } from "./account-menu";
import type { FrameProps } from "./app-frame";
import { BoardMenu } from "./board-menu";
import { PageSheet, useMenuPages } from "./frame-parts";
import { HistoryButtons } from "./history-buttons";
import { PhoneBar } from "./side-menu";
import { SiteNotices } from "./site-notices";
import { ThemesButton } from "./themes-button";

const DASHBOARD = NAV.find((n) => n.key === "dashboard")!;

/**
 * The frame of a theme that is only a dashboard (Yasser, 30 December 2026: "a pure dashboard without a map", after the
 * planner of his video): no menu at the side and no circles, but one row on top with the pages in a pill, and under it
 * the page on glass, with one light behind everything (scenes/glow.ts). On a phone the pill is along the bottom.
 */
export function BoardFrame({ children, search, actions, panel, profile, status, switches, badge, invites, home }: FrameProps) {
  const { tr } = useFmt();
  const user = useUser();
  const active = activeNavKey(usePathname());
  const { pages: menu, off } = useMenuPages();
  // The day's page is everybody's here, also of those whose job has no dashboard (features/glance).
  const pages = useMemo(() => (off.includes(DASHBOARD.key) || menu.includes(DASHBOARD) ? menu : [DASHBOARD, ...menu]), [menu, off]);

  return (
    <>
      <LookScene place="site" />
      <PhoneBar items={pages} active={active} />
      <div className="site-panel nb-panel bd-panel relative flex min-h-dvh flex-col">
        <header className="nb-top bd-top print:hidden">
          <div className="bd-start">
            <Link href={home} className="bd-brand" title={tr(BRAND.ar, BRAND.en)}>
              <NodesMark size={34} />
              <b className="bd-name">{tr(BRAND.ar, BRAND.en)}</b>
            </Link>
            <HistoryButtons className="hidden lg:flex" />
          </div>
          <BoardMenu items={pages} active={active} />
          <div className="nd-controls bd-corner">
            {search}
            <ThemesButton />
            {actions}
            <Clock />
            <AccountMenu user={user} profile={profile} status={status} switches={switches} badge={badge} />
          </div>
        </header>
        {panel}
        <SiteNotices user={user} />
        <PageSheet invites={invites}>{children}</PageSheet>
      </div>
    </>
  );
}

/** The time over the day, small, at the end of the row. */
function Clock() {
  const { lang } = useFmt();
  const now = useNow();
  const as = (o: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat(lang === "ar" ? "ar-IQ-u-nu-latn" : "en-GB", o).format(now);
  return (
    <time dateTime={now.toISOString()} className="bd-clock">
      <b>{as({ hour: "numeric", minute: "2-digit", hour12: true })}</b>
      <span>{as({ weekday: "long", day: "numeric", month: "short" })}</span>
    </time>
  );
}
