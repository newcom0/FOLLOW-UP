import { arN, G } from "@/shared/lib/count-words";
import { KeyRound } from "lucide-react";
import Link from "next/link";
import { useMemo } from "react";
import type { Team } from "@/shared/api/types";
import { useFmt } from "@/shared/lib/i18n";
import { usePageTitle } from "@/shared/lib/page-title";
import { useUser } from "@/shared/lib/session";
import { useLoad } from "@/shared/lib/use-load";
import { cn } from "@/shared/lib/utils";
import { Empty, ErrorBox, LoadingBlock, Skeleton } from "@/shared/ui";
import { adminApi } from "../api";
import { FailedPanel, LockedPanel, NeverPanel, SessionsPanel } from "../components/security-panels";
import { canManageSessions } from "../rules";
import type { AdminSession, AdminUser, SecuritySummary } from "../types";

/**
 * Sessions and security (/admin/security): who is signed in, on what and from where, with "sign out this session" and
 * "sign out everywhere"; the failed sign-ins of the last 7 days by account and by address; the locked accounts with
 * "unlock now"; and the accounts that never signed in. The admin and the CEO (the server refuses others: 403).
 */
export function SecurityPage() {
  const { tr } = useFmt();
  usePageTitle(tr("الجلسات والأمان", "Sessions and security"));
  const me = useUser();
  const allowed = canManageSessions(me);
  const load = useLoad(
    () => (allowed ? Promise.all([adminApi.sessions(), adminApi.securitySummary(), adminApi.users(), adminApi.teams()]) : Promise.resolve(null)),
    [allowed],
  );

  if (!allowed) return <Empty title={tr("هذه الصفحة لمسؤول النظام والمدير التنفيذي", "This page is for the system admin and the CEO")} />;

  return (
    <div className="flex flex-col gap-5">
      <header className="flex flex-col gap-1">
        <h1 className="text-2xl font-semibold">{tr("الجلسات والأمان", "Sessions and security")}</h1>
        <p className="text-sm text-muted">{tr("من سجّل الدخول الآن ومن أين، ومحاولات الدخول الخاطئة، والحسابات المقفلة.", "Who is signed in now and from where, wrong passwords, and locked accounts.")}</p>
      </header>
      {load.state.status === "loading" ? (
        <LoadingBlock className="flex flex-col gap-5">
          <Skeleton className="h-20 rounded-2xl" />
          <Skeleton className="h-96 rounded-2xl" />
          <Skeleton className="h-64 rounded-2xl" />
        </LoadingBlock>
      ) : load.state.status === "error" ? (
        <ErrorBox error={load.state.error} onRetry={load.reload} />
      ) : load.data ? (
        <SecurityBody sessions={load.data[0]} summary={load.data[1]} users={load.data[2]} teams={load.data[3]} me={me.id} reload={load.reload} />
      ) : null}
    </div>
  );
}

function SecurityBody({ sessions, summary, users, teams, me, reload }: { sessions: AdminSession[]; summary: SecuritySummary; users: AdminUser[]; teams: Team[]; me: number; reload: () => void }) {
  const { tr, num } = useFmt();
  const people = useMemo(() => new Map(users.map((u) => [u.id, u])), [users]);
  const signedIn = new Set(sessions.map((s) => s.user_id)).size;
  const addresses = summary.by_ip.length;

  const cells: { id: string; label: string; value: number; note: string; danger?: boolean }[] = [
    { id: "sessions", label: tr("جلسات نشطة", "Active sessions"), value: sessions.length, note: tr(`لـ ${arN(signedIn, G.person)}`, `for ${signedIn} people`) },
    {
      id: "failed",
      label: tr(`محاولات دخول فاشلة (آخر ${arN(summary.days, G.day)})`, `Failed sign-ins (${summary.days} days)`),
      value: summary.failed_total,
      note: tr(`من ${num(addresses)} عنوان`, `from ${addresses} addresses`),
      danger: summary.failed_total >= summary.lock_after,
    },
    { id: "locked", label: tr("مقفلة الآن", "Locked now"), value: summary.locked.length, note: summary.locked.length ? tr("ألغِ قفلها من هنا", "Unlock them here") : tr("لا شيء", "None"), danger: summary.locked.length > 0 },
    { id: "never", label: tr("لم يدخلها أصحابها قط", "Never signed in"), value: summary.never_signed_in.length, note: tr("حسابات نشطة", "active accounts") },
  ];

  return (
    <>
      {/* One strip of four numbers; each jumps to its part of the page. */}
      <section aria-label={tr("الخلاصة", "Summary")} className="overflow-hidden rounded-2xl border border-line bg-card">
        <ul className="grid grid-cols-2 lg:grid-cols-4">
          {cells.map((c) => (
            <li key={c.id} className="relative flex flex-col gap-0.5 border-line px-4 py-3 hover:bg-card-2 max-lg:odd:border-e max-lg:nth-[-n+2]:border-b lg:not-last:border-e">
              <a href={`#${c.id}`} className="text-[13px] text-muted after:absolute after:inset-0 focus-visible:outline-none focus-visible:after:outline-2 focus-visible:after:-outline-offset-2 focus-visible:after:outline-accent">
                {c.label}
              </a>
              <span className={cn("num text-2xl font-semibold", c.danger && "text-danger")}>{num(c.value)}</span>
              <span className="text-xs text-muted">{c.note}</span>
            </li>
          ))}
        </ul>
      </section>
      <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-muted">
        <span>
          <KeyRound size={15} aria-hidden="true" className="me-2 inline align-[-2px]" />
          {tr(
          `يُقفل الحساب بعد محاولات دخول خاطئة متتالية عددها ${num(summary.lock_after)}، لمدة ${arN(summary.lock_minutes, G.minute)}.`,
          `An account locks after ${summary.lock_after} wrong passwords in a row, for ${summary.lock_minutes} minutes.`,
          )}
        </span>
        <Link href="/admin?tab=settings" className="font-medium text-accent underline-offset-4 hover:underline">
          {tr("غيّرها في الإعدادات", "Change it in the settings")}
        </Link>
      </p>
      <SessionsPanel sessions={sessions} people={people} reload={reload} />
      <FailedPanel summary={summary} people={people} />
      <div className="grid gap-5 lg:grid-cols-2">
        <LockedPanel summary={summary} people={people} reload={reload} />
        <NeverPanel summary={summary} people={people} teams={teams} me={me} reload={reload} />
      </div>
    </>
  );
}
