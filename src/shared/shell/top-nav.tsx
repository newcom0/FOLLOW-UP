import Link from "next/link";
import { useMemo } from "react";
import type { User } from "@/shared/api/types";
import { BRAND } from "@/shared/lib/brand";
import { useFmt } from "@/shared/lib/i18n";
import { MusicButton } from "@/shared/music";
import { NodesMark } from "@/shared/ui";
import { AccountMenu, type ProfileSlot, type StatusSlot } from "./account-menu";
import { DesignButton } from "./design-switch";
import { HistoryButtons } from "./history-buttons";

/**
 * The top of the dashboard's pages: back and forward and the search and, across from them, the day, the design, the bell
 * and the account. On a phone, where there is no side menu, the mark that opens the first page is here too.
 */
export function TopNav({
  user,
  home,
  search,
  actions,
  profile,
  status,
  switches,
  badge,
}: {
  user: User;
  /** The person's first page. */
  home: string;
  search?: React.ReactNode;
  actions?: React.ReactNode;
  profile?: ProfileSlot;
  status?: StatusSlot;
  switches?: React.ReactNode;
  /** A small button on the avatar's corner (the special membership badge, TSK-1142). */
  badge?: React.ReactNode;
}) {
  const { tr, lang } = useFmt();
  const today = useMemo(
    () => new Intl.DateTimeFormat(lang === "ar" ? "ar-IQ-u-nu-latn" : "en-GB", { weekday: "long", day: "numeric", month: "long" }).format(new Date()),
    [lang],
  );
  return (
    <header className="nb-top print:hidden">
      <Link href={home} className="nd-home nb-mark" title={tr(BRAND.ar, BRAND.en)}>
        <NodesMark size={40} />
        <span className="sr-only">{tr(BRAND.ar, BRAND.en)}</span>
      </Link>
      <div className="nb-find">
        <HistoryButtons className="hidden md:flex" />
        {search}
      </div>
      <div className="nd-controls">
        <span className="me-2 hidden text-[13px] text-muted lg:block">{today}</span>
        <MusicButton press />
        <DesignButton />
        {actions}
        <AccountMenu user={user} profile={profile} status={status} switches={switches} badge={badge} />
      </div>
    </header>
  );
}
