// The four parts of "Sessions and security": who is signed in, the failed sign-ins, the locked accounts, and the accounts
// nobody has used yet. The page (/admin/security) shows them one under the other; the Nodes map opens each from its node.
import { arN, G, W } from "@/shared/lib/count-words";
import { CircleCheck, LockOpen, LogOut, Monitor, Smartphone, Tablet } from "lucide-react";
import Link from "next/link";
import { useContext, useMemo, useState } from "react";
import type { Team } from "@/shared/api/types";
import { useFmt } from "@/shared/lib/i18n";
import { useQueryParam } from "@/shared/lib/query-param";
import { roleName } from "@/shared/lib/site";
import { cn, matches } from "@/shared/lib/utils";
import { Avatar, Button, Dialog, errorText, Input, PAGE_SIZE, Pill, usePaged, useToast } from "@/shared/ui";
import { adminApi } from "../api";
import { deviceWords, parseUserAgent, shortSession, type Device } from "../audit-detail";
import { NEVER_SIGNED_IN_DAYS } from "../security";
import type { AdminSession, AdminUser, SecuritySummary } from "../types";
import { Panel, PlainPanels } from "./panel";
import { UserDialog } from "./user-dialog";

/** "Active now": seen in the last 5 minutes. */
const LIVE_MS = 5 * 60_000;

const DEVICE_ICON: Record<Device["kind"], typeof Monitor> = { computer: Monitor, phone: Smartphone, tablet: Tablet, other: Monitor };

type Confirm = { kind: "one"; session: AdminSession; user?: AdminUser } | { kind: "all"; user: AdminUser; count: number };

/** `only`: the devices of this one person (their account's window), without the search. */
export function SessionsPanel({ sessions, people, reload, only }: { sessions: AdminSession[]; people: Map<number, AdminUser>; reload: () => void; only?: number }) {
  const { tr, lang, ago, dateTime } = useFmt();
  const toast = useToast();
  const [asked, setQ] = useQueryParam<string>("q", "");
  const q = only ? "" : asked;
  const [confirm, setConfirm] = useState<Confirm | null>(null);
  const [error, setError] = useState<string>();
  const [busy, setBusy] = useState(false);
  const now = new Date().getTime();
  const nameOf = (u?: AdminUser) => (u ? (lang === "en" && u.name_en ? u.name_en : u.name) : tr("حساب غير معروف", "Unknown account"));

  // One block per person, the most recently active first; the search finds a person, an address or a device.
  const groups = useMemo(() => {
    const byUser = new Map<number, AdminSession[]>();
    for (const s of sessions) {
      if (only && s.user_id !== only) continue;
      const u = people.get(s.user_id);
      const device = deviceWords(parseUserAgent(s.user_agent), (ar, en) => `${ar} ${en}`);
      if (q && !matches(q, u?.name, u?.name_en, u?.email, s.ip, device)) continue;
      byUser.set(s.user_id, [...(byUser.get(s.user_id) ?? []), s]);
    }
    return [...byUser.entries()];
  }, [sessions, people, q, only]);
  // The page's main list, in pages of 20 people (each person's few sessions stay together on one page).
  const { items, pager, top } = usePaged(groups, { label: tr("صفحات الجلسات", "Session pages") });

  const run = async () => {
    if (!confirm) return;
    setBusy(true);
    setError(undefined);
    try {
      if (confirm.kind === "one") {
        await adminApi.endSession(confirm.session.id);
        toast(tr("انتهت الجلسة: على صاحبها تسجيل الدخول من جديد على ذلك الجهاز.", "The session ended: its owner must sign in again on that device."));
      } else {
        const { ended } = await adminApi.endUserSessions(confirm.user.id);
        toast(tr(`أُخرج من ${arN(ended, G.session)}.`, `Signed out of ${ended} sessions.`));
      }
      setConfirm(null);
      reload();
    } catch (e) {
      setError(errorText(e, tr));
    } finally {
      setBusy(false);
    }
  };

  const confirmText = () => {
    if (!confirm) return "";
    if (confirm.kind === "all") {
      return tr(
        `سيخرج ${nameOf(confirm.user)} من ${arN(confirm.count, G.session)} على كل أجهزته، ويحتاج إلى تسجيل الدخول من جديد. لا تتغير كلمة مروره.`,
        `${nameOf(confirm.user)} will be signed out of ${confirm.count} sessions on every device and must sign in again. The password stays the same.`,
      );
    }
    const d = deviceWords(parseUserAgent(confirm.session.user_agent), tr);
    return tr(
      `سيخرج ${nameOf(confirm.user)} من ${d}${confirm.session.ip ? ` (${confirm.session.ip})` : ""} ويحتاج إلى تسجيل الدخول من جديد هناك. جلساته الأخرى تبقى.`,
      `${nameOf(confirm.user)} will be signed out on ${d}${confirm.session.ip ? ` (${confirm.session.ip})` : ""} and must sign in again there. Their other sessions stay.`,
    );
  };

  return (
    <Panel
      id="sessions"
      title={tr("الجلسات النشطة", "Active sessions")}
      note={only ? undefined : tr("جلسة لكل جهاز سجّل منه الشخص دخوله. تنتهي الجلسة وحدها بعد 30 يوماً دون استعمال.", "One session per device a person signed in on. A session ends by itself after 30 days unused.")}
      tools={
        only ? undefined : <Input
          type="search"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder={tr("شخص أو عنوان أو جهاز", "Person, address or device")}
          aria-label={tr("ابحث في الجلسات", "Search the sessions")}
          className="h-9 w-full sm:w-64"
        />
      }
    >
      {groups.length === 0 ? (
        <p className="px-4 py-6 text-sm text-muted">{q ? tr("لا جلسة تطابق البحث.", "No session matches the search.") : only ? tr("ليس مسجّل الدخول على أي جهاز الآن.", "Not signed in on any device now.") : tr("لا أحد مسجّل الدخول الآن.", "Nobody is signed in now.")}</p>
      ) : (
        <ul ref={top} aria-label={tr("الجلسات حسب الشخص", "Sessions by person")} className="divide-y divide-line">
          {items.map(([userId, list]) => {
            const u = people.get(userId);
            const others = list.filter((s) => !s.current).length;
            return (
              <li key={userId} className="flex flex-col gap-2 px-4 py-3">
                <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
                  {!only && (
                    <>
                      <span aria-hidden="true" className="flex">
                        {u ? <Avatar user={u} /> : <span className="size-8 rounded-full bg-chip" />}
                      </span>
                      <span className="flex min-w-40 flex-1 flex-col">
                        <span className="font-medium">{nameOf(u)}</span>
                        <span className="text-xs text-muted">
                          {u && roleName(u, lang)} · {tr(`${arN(list.length, W.session)}`, `${list.length} ${list.length === 1 ? "session" : "sessions"}`)}
                        </span>
                      </span>
                    </>
                  )}
                  {u && others > 0 && (
                    <Button size="sm" variant="secondary" onClick={() => setConfirm({ kind: "all", user: u, count: others })} aria-label={tr(`أخرج ${nameOf(u)} من كل الأجهزة`, `Sign ${nameOf(u)} out everywhere`)}>
                      <LogOut size={14} aria-hidden="true" />
                      {tr("أخرجه من كل الأجهزة", "Sign out everywhere")}
                    </Button>
                  )}
                </div>
                <ul aria-label={tr(`جلسات ${nameOf(u)}`, `${nameOf(u)}'s sessions`)} className={cn("flex flex-col gap-1.5", !only && "sm:ps-11")}>
                  {list.map((s) => {
                    const d = parseUserAgent(s.user_agent);
                    const Icon = DEVICE_ICON[d.kind];
                    const live = now - Date.parse(s.last_seen_at) < LIVE_MS;
                    return (
                      <li key={s.id} className="grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-x-3 gap-y-1 rounded-lg bg-card-2 px-3 py-2 sm:grid-cols-[auto_minmax(0,1.3fr)_minmax(0,1fr)_minmax(0,1fr)_auto]">
                        <Icon size={18} aria-hidden="true" className="text-muted" />
                        <span className="flex min-w-0 flex-col">
                          <span className="truncate text-sm font-medium">{deviceWords(d, tr)}</span>
                          <span className="flex flex-wrap items-center gap-x-2 text-xs text-muted">
                            <span dir="ltr" className="font-mono">
                              {s.ip ?? "-"}
                            </span>
                            <span title={s.id} dir="ltr" className="font-mono text-faint">
                              #{shortSession(s.id)}
                            </span>
                          </span>
                        </span>
                        <span className="col-start-2 text-xs text-muted sm:col-start-auto">
                          {tr("وقت الدخول:", "Signed in:")} <time dateTime={s.started_at}>{dateTime(s.started_at)}</time>
                        </span>
                        <span className="col-start-2 flex items-center gap-1.5 text-xs text-muted sm:col-start-auto">
                          <span aria-hidden="true" className={cn("size-1.5 rounded-full", live ? "bg-success" : "bg-line-strong")} />
                          {live ? tr("نشط الآن", "Active now") : <>{tr("آخر نشاط:", "Last seen:")} <time dateTime={s.last_seen_at} title={dateTime(s.last_seen_at)}>{ago(s.last_seen_at)}</time></>}
                        </span>
                        <span className="col-start-3 row-span-3 row-start-1 self-center sm:col-start-auto sm:row-span-1 sm:row-start-auto">
                          {s.current ? (
                            <Pill tone="done">{tr("هذا الجهاز", "This device")}</Pill>
                          ) : (
                            <Button size="sm" variant="ghost" className="text-danger hover:text-danger" onClick={() => setConfirm({ kind: "one", session: s, user: u })} aria-label={tr(`أنهِ جلسة ${nameOf(u)} على ${deviceWords(d, tr)}`, `End ${nameOf(u)}'s session on ${deviceWords(d, tr)}`)}>
                              <LogOut size={14} aria-hidden="true" />
                              <span className="max-sm:sr-only">{tr("أنهِ الجلسة", "End session")}</span>
                            </Button>
                          )}
                        </span>
                      </li>
                    );
                  })}
                </ul>
              </li>
            );
          })}
        </ul>
      )}
      {groups.length > PAGE_SIZE && <div className="border-t border-line px-4 py-3">{pager}</div>}
      <Dialog
        open={!!confirm}
        onClose={() => setConfirm(null)}
        title={confirm?.kind === "all" ? tr("إخراجه من كل الأجهزة؟", "Sign out everywhere?") : tr("إنهاء هذه الجلسة؟", "End this session?")}
        footer={
          <>
            <Button variant="secondary" onClick={() => setConfirm(null)}>
              {tr("إلغاء", "Cancel")}
            </Button>
            <Button onClick={run} disabled={busy}>
              {tr("أخرجه", "Sign out")}
            </Button>
          </>
        }
      >
        <p className="text-sm">{confirmText()}</p>
        {error && (
          <p role="alert" className="mt-3 text-sm text-danger">
            {error}
          </p>
        )}
      </Dialog>
    </Panel>
  );
}

export function FailedPanel({ summary, people }: { summary: SecuritySummary; people: Map<number, AdminUser> }) {
  const plain = useContext(PlainPanels);
  const { tr, num, lang, ago, dateTime } = useFmt();
  const nameOf = (u: AdminUser) => (lang === "en" && u.name_en ? u.name_en : u.name);
  const most = Math.max(1, ...summary.by_account.map((a) => a.count), ...summary.by_ip.map((a) => a.count));
  const bar = (count: number) => (
    <span aria-hidden="true" className="h-1.5 w-16 overflow-hidden rounded-full bg-chip">
      <span className={cn("block h-full rounded-full", count >= summary.lock_after ? "bg-danger" : "bg-line-strong")} style={{ width: `${Math.max(8, (count / most) * 100)}%` }} />
    </span>
  );
  const th = "px-3 py-2 text-start text-xs font-medium whitespace-nowrap text-muted";
  const td = "px-3 py-2.5";

  return (
    <Panel
      id="failed"
      title={tr(`محاولات الدخول الخاطئة (آخر ${arN(summary.days, G.day)})`, `Failed sign-ins (last ${summary.days} days)`)}
      // In a small window with nothing in it there is no row to explain.
      note={plain && !summary.failed_total ? undefined : tr("مرتبة من الأكثر محاولات. الصفوف الحمراء بلغت حد القفل. اضغط على صف لترى محاولاته في سجل العمليات.", "The most first. Red reached the lock limit. Each row opens its attempts in the audit log.")}
    >
      {summary.failed_total === 0 ? (
        <p className="flex items-center gap-2 px-4 py-6 text-sm text-muted">
          <CircleCheck size={16} aria-hidden="true" className="text-success" />
          {tr(`لا محاولات خاطئة في آخر ${arN(summary.days, G.day)}.`, `No failed sign-ins in the last ${summary.days} days.`)}
        </p>
      ) : (
        <div className="grid divide-line lg:grid-cols-2 lg:divide-x rtl:lg:divide-x-reverse max-lg:divide-y">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <caption className="px-3 pt-3 pb-1 text-start text-[13px] font-semibold">{tr("حسب الحساب", "By account")}</caption>
              <thead>
                <tr>
                  <th scope="col" className={th}>{tr("الحساب", "Account")}</th>
                  <th scope="col" className={th}>{tr("المحاولات", "Attempts")}</th>
                  <th scope="col" className={cn(th, "max-sm:hidden")}>{tr("العناوين", "Addresses")}</th>
                  <th scope="col" className={th}>{tr("آخر محاولة", "Last")}</th>
                </tr>
              </thead>
              <tbody>
                {summary.by_account.slice(0, 10).map((a) => {
                  const u = a.user_id !== undefined ? people.get(a.user_id) : undefined;
                  const href = `/audit?action=login_failed&q=${encodeURIComponent(a.label)}`;
                  return (
                    <tr key={a.user_id ?? a.label} className="relative border-t border-line hover:bg-card-2">
                      <td className={td}>
                        <Link href={href} className="flex flex-col after:absolute after:inset-0">
                          {u ? <span className="font-medium">{nameOf(u)}</span> : <span className="text-muted">{tr("بريد غير معروف", "Unknown email")}</span>}
                          {/* On the map: under the name, whatever the language. */}
                          <span dir={plain ? undefined : "ltr"} className="truncate text-start text-xs text-muted">
                            <bdi>{a.label}</bdi>
                          </span>
                        </Link>
                      </td>
                      <td className={td}>
                        <span className="flex items-center gap-2">
                          <span className={cn("num w-6 font-semibold", a.count >= summary.lock_after && "text-danger")}>{num(a.count)}</span>
                          {bar(a.count)}
                        </span>
                      </td>
                      <td className={cn(td, "text-xs text-muted max-sm:hidden")}>
                        <span dir="ltr" className="font-mono">
                          {a.ips.slice(0, 2).join(", ")}
                          {a.ips.length > 2 && ` +${a.ips.length - 2}`}
                        </span>
                      </td>
                      <td className={cn(td, "text-xs whitespace-nowrap text-muted")}>
                        <time dateTime={a.last_at} title={dateTime(a.last_at)}>{ago(a.last_at)}</time>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <caption className="px-3 pt-3 pb-1 text-start text-[13px] font-semibold">{tr("حسب العنوان", "By address")}</caption>
              <thead>
                <tr>
                  <th scope="col" className={th}>{tr("عنوان IP", "IP address")}</th>
                  <th scope="col" className={th}>{tr("المحاولات", "Attempts")}</th>
                  <th scope="col" className={cn(th, "max-sm:hidden")}>{tr("حسابات جُرّبت", "Accounts tried")}</th>
                  <th scope="col" className={th}>{tr("آخر محاولة", "Last")}</th>
                </tr>
              </thead>
              <tbody>
                {summary.by_ip.slice(0, 10).map((a) => (
                  <tr key={a.ip} className="relative border-t border-line hover:bg-card-2">
                    <td className={td}>
                      <Link href={`/audit?action=login_failed&ip=${encodeURIComponent(a.ip)}`} dir="ltr" className="font-mono after:absolute after:inset-0">
                        {a.ip}
                      </Link>
                    </td>
                    <td className={td}>
                      <span className="flex items-center gap-2">
                        <span className={cn("num w-6 font-semibold", a.count >= summary.lock_after && "text-danger")}>{num(a.count)}</span>
                        {bar(a.count)}
                      </span>
                    </td>
                    <td className={cn(td, "num text-muted max-sm:hidden")}>{num(a.accounts)}</td>
                    <td className={cn(td, "text-xs whitespace-nowrap text-muted")}>
                      <time dateTime={a.last_at} title={dateTime(a.last_at)}>{ago(a.last_at)}</time>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </Panel>
  );
}

export function LockedPanel({ summary, people, reload }: { summary: SecuritySummary; people: Map<number, AdminUser>; reload: () => void }) {
  const { tr, num, lang, dateTime } = useFmt();
  const toast = useToast();
  const [error, setError] = useState<string>();
  const nameOf = (u?: AdminUser) => (u ? (lang === "en" && u.name_en ? u.name_en : u.name) : "-");
  const unlock = async (id: number) => {
    setError(undefined);
    try {
      await adminApi.unlockUser(id);
      toast(tr("فُتح الحساب: يستطيع صاحبه الدخول الآن.", "Unlocked: its owner can sign in now."));
      reload();
    } catch (e) {
      setError(errorText(e, tr));
    }
  };
  return (
    <Panel id="locked" title={tr("الحسابات المقفلة", "Locked accounts")} note={tr("قُفلت بعد محاولات خاطئة، وتُفتح وحدها حين تنتهي المدة.", "Locked after wrong passwords; they open by themselves when the time is up.")}>
      {summary.locked.length === 0 ? (
        <p className="flex items-center gap-2 px-4 py-6 text-sm text-muted">
          <CircleCheck size={16} aria-hidden="true" className="text-success" />
          {tr("لا حساب مقفل الآن.", "No account is locked now.")}
        </p>
      ) : (
        <ul aria-label={tr("الحسابات المقفلة", "Locked accounts")} className="divide-y divide-line">
          {summary.locked.map((l) => {
            const u = people.get(l.user_id);
            return (
              <li key={l.user_id} className="flex flex-wrap items-center gap-3 px-4 py-3">
                <span aria-hidden="true" className="flex">
                  {u && <Avatar user={u} />}
                </span>
                <span className="flex min-w-0 flex-1 flex-col">
                  <span className="font-medium">{nameOf(u)}</span>
                  <span className="text-xs text-danger">
                    {tr(`مقفل حتى ${dateTime(l.locked_until)} · ${num(l.failed)} محاولات خاطئة`, `Locked until ${dateTime(l.locked_until)} · ${l.failed} wrong passwords`)}
                  </span>
                </span>
                <Button size="sm" onClick={() => unlock(l.user_id)} aria-label={tr(`افتح حساب ${nameOf(u)} الآن`, `Unlock ${nameOf(u)} now`)}>
                  <LockOpen size={14} aria-hidden="true" />
                  {tr("افتحه الآن", "Unlock now")}
                </Button>
              </li>
            );
          })}
        </ul>
      )}
      {error && (
        <p role="alert" className="px-4 pb-3 text-sm text-danger">
          {error}
        </p>
      )}
    </Panel>
  );
}

export function NeverPanel({ summary, people, teams, me, reload }: { summary: SecuritySummary; people: Map<number, AdminUser>; teams: Team[]; me: number; reload: () => void }) {
  const { tr, lang, day } = useFmt();
  const [editing, setEditing] = useState<AdminUser | null>(null);
  const old = new Date().getTime() - NEVER_SIGNED_IN_DAYS * 86_400_000;
  // A new company's accounts can all be here at first: in pages, with their own address key (the sessions use "page").
  const never = summary.never_signed_in.flatMap((n) => {
    const u = people.get(n.user_id);
    return u ? [{ ...n, u }] : [];
  });
  const { items, pager, top } = usePaged(never, { label: tr("صفحات الحسابات التي لم تُستعمل", "Never signed in pages"), param: "never-page" });
  return (
    <Panel id="never" title={tr("لم يدخلها أصحابها قط", "Never signed in")} note={tr("حسابات نشطة لم يدخل بها أصحابها بعد: تأكد أنهم استلموا بياناتهم.", "Active accounts their owners have not used yet: check they got their details.")}>
      {summary.never_signed_in.length === 0 ? (
        <p className="flex items-center gap-2 px-4 py-6 text-sm text-muted">
          <CircleCheck size={16} aria-hidden="true" className="text-success" />
          {tr("دخل كل أصحاب الحسابات مرة على الأقل.", "Everyone has signed in at least once.")}
        </p>
      ) : (
        <ul ref={top} aria-label={tr("لم يدخلها أصحابها قط", "Never signed in")} className="divide-y divide-line">
          {items.map(({ u, ...n }) => {
            const stale = !n.created_at || Date.parse(n.created_at) < old;
            return (
              <li key={n.user_id}>
                {/* The whole row opens the account (click anywhere). */}
                <button type="button" onClick={() => setEditing(u)} className="flex w-full flex-wrap items-center gap-3 px-4 py-3 text-start hover:bg-card-2">
                  <span aria-hidden="true" className="flex">
                    <Avatar user={u} />
                  </span>
                  <span className="flex min-w-0 flex-1 flex-col">
                    <span className="font-medium">{lang === "en" && u.name_en ? u.name_en : u.name}</span>
                    <span dir="ltr" className="truncate text-start text-xs text-muted">
                      {u.email}
                    </span>
                  </span>
                  <span className="text-xs text-muted">{n.created_at ? tr(`أُضيف ${day(n.created_at)}`, `Added ${day(n.created_at)}`) : tr("أُضيف قبل السجل", "Added before the log")}</span>
                  {stale && <Pill tone="review">{tr(`أقدم من ${arN(NEVER_SIGNED_IN_DAYS, G.day)}`, `Older than ${NEVER_SIGNED_IN_DAYS} days`)}</Pill>}
                </button>
              </li>
            );
          })}
        </ul>
      )}
      {never.length > PAGE_SIZE && <div className="border-t border-line px-4 py-3">{pager}</div>}
      {editing && <UserDialog user={editing} teams={teams} me={me} onClose={() => setEditing(null)} onSaved={reload} />}
    </Panel>
  );
}
