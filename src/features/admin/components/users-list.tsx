import { Cake, Lock, Plus, ShieldCheck, UserCheck, UserMinus } from "lucide-react";
import { useState } from "react";
import { hasAddedAdminRights, ROLES as ROLE_WORDS } from "@/shared/lib/access";
import { useFmt } from "@/shared/lib/i18n";
import { useUser } from "@/shared/lib/session";
import { roleName } from "@/shared/lib/site";
import { useLoad } from "@/shared/lib/use-load";
import { cn, matches } from "@/shared/lib/utils";
import { Avatar, Button, ErrorBox, Input, Pill, Select, Skeleton, usePaged } from "@/shared/ui";
import { adminApi } from "../api";
import { canChangeAccount, canStopUser, isLocked } from "../rules";
import type { AdminUser } from "../types";
import { StopUserDialog } from "./stop-user-dialog";
import { UserDialog } from "./user-dialog";
import { useQueryParam } from "@/shared/lib/query-param";

/**
 * The accounts: search, a role filter, the ones without a birth date, and "New user". The admin and the CEO open any
 * row to change it; the monitor opens the rows she may stop (every job but the CEO and the system admin, not herself)
 * to remove that person from the platform or bring them back. `onOpen`: any row goes there instead (the Nodes map, where
 * an account has a window of its own and "New user" is a node).
 */
export function UsersList({ onOpen }: { onOpen?: (user: AdminUser) => void } = {}) {
  const { tr, lang } = useFmt();
  const me = useUser();
  const canEdit = (u: AdminUser) => canChangeAccount(me, u);
  const load = useLoad(() => Promise.all([adminApi.users(), adminApi.teams()]));
  // Kept in the address (?q=&role=&nobirth=1&status=stopped), so other pages link to the list already filtered.
  const [q, setQ] = useQueryParam<string>("q", "");
  const [role, setRole] = useQueryParam<string>("role", "");
  // Only the accounts without a birth date (it is optional, but the birthday reminders need it).
  const [noBirthParam, setNoBirthParam] = useQueryParam<string>("nobirth", "");
  const noBirth = noBirthParam === "1";
  const setNoBirth = (f: (x: boolean) => boolean) => setNoBirthParam(f(noBirth) ? "1" : "");
  // Only the stopped accounts (from the health page's "Stopped accounts").
  const [status, setStatus] = useQueryParam<"" | "stopped">("status", "", ["", "stopped"]);
  const [editing, setEditing] = useState<{ user?: AdminUser } | null>(null);
  const [stopping, setStopping] = useState<AdminUser | null>(null);
  const now = new Date().toISOString();
  // Filtered before the loading and error returns below, so the page hook always runs (on an empty list while loading).
  const [users, teams] = load.data ?? [[], []];
  const shown = users.filter((u) => (!role || u.role === role) && (!noBirth || (u.active && !u.birth_date)) && (!status || !u.active) && matches(q, u.name, u.name_en, u.email));
  const { items, pager, top } = usePaged(shown, { label: tr("صفحات المستخدمين", "User pages"), resetOn: [q, role, noBirth, status] });

  if (load.state.status === "loading") return <Skeleton className="h-72" />;
  if (load.state.status === "error") return <ErrorBox error={load.state.error} onRetry={load.reload} />;
  const missingBirth = users.filter((u) => u.active && !u.birth_date).length;
  const teamName = (id?: number) => {
    const t = teams.find((x) => x.id === id);
    return t ? (lang === "en" && t.name_en ? t.name_en : t.name) : "-";
  };

  const row = (u: AdminUser) => (
    <>
      <Avatar user={u} presence />
      <span className="flex min-w-0 flex-1 flex-col">
        <span className="font-medium">{lang === "en" && u.name_en ? u.name_en : u.name}</span>
        <span dir="ltr" className="truncate text-xs text-muted">
          {u.email}
        </span>
      </span>
      <Pill tone="todo">{roleName(u, lang)}</Pill>
      {hasAddedAdminRights(u) && (
        <span className="inline-flex items-center gap-1 text-xs text-accent-ink">
          <ShieldCheck size={13} aria-hidden="true" />
          {tr("+ صلاحيات مسؤول النظام", "+ System admin rights")}
        </span>
      )}
      <span className="text-xs text-muted">{teamName(u.team_id)}</span>
      {u.active && !u.birth_date && (
        <span className="inline-flex items-center gap-1 text-xs text-faint" title={tr("تذكيرات أعياد الميلاد تحتاجه", "The birthday reminders need it")}>
          <Cake size={12} aria-hidden="true" />
          {tr("بلا تاريخ ميلاد", "No birth date")}
        </span>
      )}
      {!u.active && <Pill tone="blocked">{tr("موقوف", "Stopped")}</Pill>}
      {isLocked(u, now) && (
        <Pill tone="review">
          <Lock size={12} aria-hidden="true" />
          {tr("مقفل", "Locked")}
        </Pill>
      )}
    </>
  );

  // On the map: the name, then what tells two people apart, in a narrow window.
  const mapRow = (u: AdminUser) => (
    <>
      <Avatar user={u} presence />
      <span className="flex min-w-0 flex-1 flex-col">
        <span className="font-medium">{lang === "en" && u.name_en ? u.name_en : u.name}</span>
        <span className="truncate text-xs text-muted">{[roleName(u, lang), u.team_id && teamName(u.team_id)].filter(Boolean).join(tr("، ", ", "))}</span>
        <span className="truncate text-xs text-muted">
          <bdi>{u.email}</bdi>
        </span>
      </span>
      {isLocked(u, now) ? (
        <span className="text-xs font-medium text-danger">{tr("مقفل", "Locked")}</span>
      ) : !u.active ? (
        <span className="text-xs text-muted">{tr("موقوف", "Stopped")}</span>
      ) : (
        !u.birth_date && <span className="text-xs text-muted">{tr("بلا تاريخ ميلاد", "No birth date")}</span>
      )}
    </>
  );

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center gap-2">
        {/* eslint-disable-next-line jsx-a11y/no-autofocus -- its window opens to type a name (not on a phone, where the keyboard would cover the list) */}
        <Input type="search" autoFocus={!!onOpen && typeof window !== "undefined" && window.matchMedia("(pointer: fine)").matches} value={q} onChange={(e) => setQ(e.target.value)} placeholder={tr("ابحث بالاسم أو البريد", "Search by name or email")} aria-label={tr("ابحث عن مستخدم", "Search for a user")} className={onOpen ? "h-9 min-w-40 flex-1" : "h-9 w-64"} />
        <Select aria-label={tr("الدور", "Role")} value={role} onChange={(e) => setRole(e.target.value)} className="h-9 w-auto">
          <option value="">{tr("كل الأدوار", "All roles")}</option>
          {Object.entries(ROLE_WORDS).map(([k, w]) => (
            <option key={k} value={k}>
              {tr(w.ar, w.en)}
            </option>
          ))}
        </Select>
        {(missingBirth > 0 || noBirth) && (
          <button
            type="button"
            aria-pressed={noBirth}
            onClick={() => setNoBirth((x) => !x)}
            className={cn(
              "inline-flex h-9 items-center gap-1.5 rounded-lg border px-3 text-sm transition-colors",
              noBirth ? "border-accent bg-accent-soft text-accent-ink" : "border-line text-muted hover:border-accent hover:text-text",
            )}
          >
            <Cake size={15} aria-hidden="true" />
            {tr(`بلا تاريخ ميلاد: ${missingBirth}`, `No birth date: ${missingBirth}`)}
          </button>
        )}
        {status === "stopped" && (
          <button type="button" aria-pressed="true" onClick={() => setStatus("")} className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-accent bg-accent-soft px-3 text-sm text-accent-ink">
            {tr("الموقوفة فقط", "Stopped only")}
            <span aria-hidden="true">✕</span>
          </button>
        )}
        {!onOpen && (
          <Button pill className="ms-auto" onClick={() => setEditing({})}>
            <Plus size={16} aria-hidden="true" />
            {tr("مستخدم جديد", "New user")}
          </Button>
        )}
      </div>
      <ul ref={top} aria-label={tr("المستخدمون", "Users")} className="flex flex-col gap-2">
        {items.map((u) => (
          <li key={u.id}>
            {onOpen || canEdit(u) ? (
              // The whole row opens the user (click anywhere).
              <button type="button" onClick={() => (onOpen ? onOpen(u) : setEditing({ user: u }))} className="flex w-full flex-wrap items-center gap-3 rounded-xl border border-line bg-card p-3 text-start hover:border-accent">
                {onOpen ? mapRow(u) : row(u)}
              </button>
            ) : canStopUser(me, u) ? (
              // The monitor: the whole row opens "remove from the platform" (or "bring back" for a stopped account).
              <button
                type="button"
                onClick={() => setStopping(u)}
                aria-label={u.active ? tr(`إزالة ${u.name} من المنصة`, `Remove ${u.name_en ?? u.name} from the platform`) : tr(`إعادة ${u.name} إلى المنصة`, `Bring ${u.name_en ?? u.name} back`)}
                className="group flex w-full flex-wrap items-center gap-3 rounded-xl border border-line bg-card p-3 text-start hover:border-danger"
              >
                {row(u)}
                <span className={cn("inline-flex items-center gap-1 text-xs transition-colors", u.active ? "text-muted group-hover:text-danger" : "text-muted group-hover:text-accent")}>
                  {u.active ? <UserMinus size={14} aria-hidden="true" /> : <UserCheck size={14} aria-hidden="true" />}
                  {u.active ? tr("إزالة", "Remove") : tr("إعادة", "Bring back")}
                </span>
              </button>
            ) : (
              <div className="flex w-full flex-wrap items-center gap-3 rounded-xl border border-line bg-card p-3">{row(u)}</div>
            )}
          </li>
        ))}
      </ul>
      {onOpen && !shown.length && <p className="py-4 text-center text-sm text-muted">{tr("لا حساب يطابق البحث.", "No account matches the search.")}</p>}
      {pager}
      {stopping && <StopUserDialog user={stopping} onClose={() => setStopping(null)} onSaved={load.reload} />}
      {editing && <UserDialog user={editing.user} teams={teams} me={me.id} onClose={() => setEditing(null)} onSaved={load.reload} />}
    </div>
  );
}
