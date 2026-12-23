import { History, KeyRound, LockOpen, Pencil, UserCheck, UserMinus } from "lucide-react";
import { useMemo, useState } from "react";
import type { Team } from "@/shared/api/types";
import { useFmt } from "@/shared/lib/i18n";
import { roleName } from "@/shared/lib/site";
import { useUser } from "@/shared/lib/session";
import { useLoad } from "@/shared/lib/use-load";
import { Avatar, Button, ButtonLink, CopyText, ErrorBox, errorText, LoadingBlock, Skeleton, useToast } from "@/shared/ui";
import { adminApi } from "../api";
import { canChangeAccount, canDeleteUser, canManageSessions, canSeeAudit, canStopUser, isLocked } from "../rules";
import type { AdminUser } from "../types";
import { DeleteUserButton } from "./delete-user";
import { NewPasswordDialog } from "./new-password-dialog";
import { PlainPanels } from "./panel";
import { SessionsPanel } from "./security-panels";
import { StopUserDialog } from "./stop-user-dialog";
import { UserDialog } from "./user-dialog";

/**
 * One account as the content of a window (the Nodes map): what is known about it, and everything this person may do with
 * it, each as a button that says so: change it, a new password, unlock it, sign it out, stop it or bring it back, and
 * (once stopped) delete it.
 */
export function AccountWindow({ user, teams, onGone }: { user: AdminUser; teams: Team[]; /** Its account was deleted. */ onGone: () => void }) {
  const { tr, lang, day, ago, dateTime } = useFmt();
  const toast = useToast();
  const me = useUser();
  const [open, setOpen] = useState<"edit" | "password" | "stop" | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const locked = isLocked(user, new Date().toISOString());
  const mayChange = canChangeAccount(me, user);
  const team = teams.find((t) => t.id === user.team_id);
  const nameOf = (x: { name: string; name_en?: string }) => (lang === "en" && x.name_en ? x.name_en : x.name);
  const close = () => setOpen(null);
  // A save anywhere loads the accounts again by itself.
  const saved = () => {};

  const unlock = async () => {
    setBusy(true);
    setError("");
    try {
      await adminApi.updateUser(user.id, { unlock: true });
      toast(tr("فُتح الحساب: يستطيع صاحبه الدخول الآن.", "Unlocked: its owner can sign in now."));
    } catch (e) {
      setError(errorText(e, tr));
    } finally {
      setBusy(false);
    }
  };

  const none = <span className="text-faint">{tr("غير مكتوب", "Not written")}</span>;
  const facts: { label: string; value: React.ReactNode }[] = [
    { label: tr("البريد", "Email"), value: <CopyText value={user.email}><bdi>{user.email}</bdi></CopyText> },
    { label: tr("الهاتف", "Phone"), value: user.phone ? <CopyText value={user.phone} dir="ltr" /> : none },
    { label: tr("الفريق", "Team"), value: team ? nameOf(team) : tr("بلا فريق", "No team") },
    { label: tr("الميلاد", "Birth date"), value: user.birth_date ? day(user.birth_date) : none },
    { label: tr("آخر دخول", "Last sign-in"), value: user.last_login_at ? <time title={dateTime(user.last_login_at)}>{ago(user.last_login_at)}</time> : tr("لم يدخل بعد", "Never yet") },
    ...(user.created_at ? [{ label: tr("أُضيف", "Added"), value: day(user.created_at) }] : []),
  ];

  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center gap-3">
        <Avatar user={user} size="lg" />
        <span className="flex min-w-0 flex-col">
          <b className="font-semibold">{roleName(user, lang)}</b>
          {user.title && <span className="text-sm text-muted">{user.title}</span>}
        </span>
      </div>

      {!user.active && <p className="rounded-xl bg-chip px-3 py-2 text-sm">{tr("الحساب موقوف: لا يستطيع صاحبه الدخول، وعمله القديم باقٍ.", "This account is stopped: its owner can't sign in, and their old work stays.")}</p>}
      {locked && (
        <div className="flex flex-wrap items-center gap-3 rounded-xl bg-danger-soft px-3 py-2">
          <p className="min-w-40 flex-1 text-sm text-danger">{tr(`مقفل حتى ${dateTime(user.locked_until)} بعد محاولات دخول خاطئة.`, `Locked until ${dateTime(user.locked_until)} after wrong passwords.`)}</p>
          {mayChange && (
            <Button size="sm" onClick={unlock} disabled={busy}>
              <LockOpen size={14} aria-hidden="true" />
              {tr("افتحه الآن", "Unlock now")}
            </Button>
          )}
        </div>
      )}
      {error && (
        <p role="alert" className="text-sm text-danger">
          {error}
        </p>
      )}

      <dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-4 gap-y-1.5 text-sm">
        {facts.map((x) => (
          <div key={x.label} className="contents">
            <dt className="text-muted">{x.label}</dt>
            <dd className="min-w-0">{x.value}</dd>
          </div>
        ))}
      </dl>

      {mayChange ? (
        <div className="flex flex-wrap gap-2">
          <Button onClick={() => setOpen("edit")}>
            <Pencil size={15} aria-hidden="true" />
            {tr("عدّل الحساب", "Edit the account")}
          </Button>
          <Button variant="secondary" onClick={() => setOpen("password")}>
            <KeyRound size={15} aria-hidden="true" />
            {tr("كلمة مرور جديدة", "New password")}
          </Button>
        </div>
      ) : (
        <p className="text-sm text-muted">{tr("لا يمكنك تعديل هذا الحساب.", "You can't change this account.")}</p>
      )}

      {canManageSessions(me) && user.active && <Devices user={user} />}

      <div className="flex flex-wrap items-center gap-2 border-t border-line pt-4">
        {canSeeAudit(me) && (
          <ButtonLink href={`/audit?actor=${user.id}`} variant="secondary" size="sm">
            <History size={14} aria-hidden="true" />
            {tr("ما فعله في المنصة", "What they did here")}
          </ButtonLink>
        )}
        {canStopUser(me, user) && (
          <Button variant="secondary" size="sm" className={user.active ? "text-danger" : undefined} onClick={() => setOpen("stop")}>
            {user.active ? <UserMinus size={14} aria-hidden="true" /> : <UserCheck size={14} aria-hidden="true" />}
            {user.active ? tr("أزله من المنصة", "Remove from the platform") : tr("أعده إلى المنصة", "Bring back")}
          </Button>
        )}
        {canDeleteUser(me, user) && <DeleteUserButton user={user} size="sm" onDeleted={onGone} />}
      </div>

      {open === "edit" && <UserDialog user={user} teams={teams} me={me.id} onClose={close} onSaved={saved} formOnly />}
      {open === "password" && <NewPasswordDialog user={user} onClose={close} />}
      {open === "stop" && <StopUserDialog user={user} onClose={close} onSaved={saved} />}
    </div>
  );
}

/** Where they are signed in now, each with its way out. */
function Devices({ user }: { user: AdminUser }) {
  const { tr } = useFmt();
  const load = useLoad(() => adminApi.sessions());
  const people = useMemo(() => new Map([[user.id, user]]), [user]);
  return (
    <section aria-label={tr("أجهزته المفتوحة", "Signed in on")} className="flex flex-col gap-1 border-t border-line pt-4">
      <h3 className="text-sm font-semibold">{tr("أجهزته المفتوحة الآن", "Signed in on")}</h3>
      {load.data ? (
        <PlainPanels value={true}>
          <SessionsPanel sessions={load.data} people={people} reload={load.reload} only={user.id} />
        </PlainPanels>
      ) : load.state.status === "error" ? (
        <ErrorBox error={load.state.error} onRetry={load.reload} />
      ) : (
        <LoadingBlock>
          <Skeleton className="h-16 rounded-xl" />
        </LoadingBlock>
      )}
    </section>
  );
}
