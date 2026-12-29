import { Crown, Gavel, Plus, Search, ShieldCheck, UserMinus, X } from "lucide-react";
import { useEffect, useId, useRef, useState } from "react";
import type { User } from "@/shared/api/types";
import { useFmt } from "@/shared/lib/i18n";
import { useLoad } from "@/shared/lib/use-load";
import { matches } from "@/shared/lib/utils";
import { Avatar, Button, Dialog, ErrorBox, Field, Skeleton, Textarea, errorText, usePaged, useToast } from "@/shared/ui";
import { chatApi } from "../../../api";
import { canAppointAdmins, isAdminRole, isServerAdmin, memberColor, roleColor, SERVER_LIMITS as S, serverCan } from "../../../rules";
import type { Server, ServerMember } from "../../../types";
import { SectionHead } from "./parts";

/**
 * Members, like Discord's table: each person with since when they are in the server and their roles. With "manage roles"
 * a "+" gives or takes roles; with "kick" and "ban" each row has those buttons (never for the owner or oneself).
 * Admin roles, and kicking or banning an admin, are the owner's and the CEO's only (canAppointAdmins): an admin sees
 * them but can't use them.
 */
export function MembersSection({ server, me, people, onChanged }: { server: Server; me: User; people: Map<number, User>; onChanged: () => void }) {
  const { tr, lang } = useFmt();
  const toast = useToast();
  const id = useId();
  const load = useLoad(() => chatApi.serverMembers(server.id), [server.id, server.member_ids.length]);
  const [search, setSearch] = useState("");
  const [rolesFor, setRolesFor] = useState<number | null>(null);
  const [acting, setActing] = useState<{ kind: "kick" | "ban"; user: User } | null>(null);
  const roles = serverCan(server, "manage_roles");
  const kick = serverCan(server, "kick_members");
  const ban = serverCan(server, "ban_members");
  const appoint = canAppointAdmins(me, server);
  const nameOf = (u: User) => (lang === "en" && u.name_en ? u.name_en : u.name);
  const date = (iso: string) => new Intl.DateTimeFormat(lang === "ar" ? "ar-IQ-u-nu-latn" : "en-GB", { day: "numeric", month: "short", year: "numeric" }).format(new Date(iso));

  const rows = (load.data ?? [])
    .flatMap((m) => {
      const u = people.get(m.user_id);
      return u && !u.deleted_at ? [{ m, u }] : [];
    })
    .filter(({ u }) => matches(search, u.name, u.name_en, u.title))
    .sort((a, b) => Number(b.u.id === server.owner_id) - Number(a.u.id === server.owner_id) || nameOf(a.u).localeCompare(nameOf(b.u), lang));
  // In pages of 20, the search on every member; inside the settings window, so the page isn't in the address.
  const { items: pageRows, pager, top } = usePaged(rows, { label: tr("صفحات الأعضاء", "Member pages"), param: null, size: 20, resetOn: search });

  const setRoles = async (m: ServerMember, roleIds: number[]) => {
    try {
      await chatApi.setMemberRoles(server.id, m.user_id, roleIds);
      load.reload();
      onChanged();
    } catch (e) {
      toast(errorText(e, tr));
    }
  };

  return (
    <section aria-labelledby={`${id}-h`} className="flex flex-col gap-5">
      <SectionHead id={`${id}-h`} title={tr("أعضاء الخادم", "Server members")} body={tr(`${server.member_ids.length} عضو في ${server.name}.`, `${server.member_ids.length} members in ${server.name}.`)} />
      <label className="relative block max-w-sm">
        <span className="sr-only">{tr("ابحث في الأعضاء", "Search members")}</span>
        <Search size={15} aria-hidden="true" className="pointer-events-none absolute start-3 top-1/2 -translate-y-1/2 text-faint" />
        <input
          type="search"
          dir="auto"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder={tr("ابحث بالاسم", "Search by name")}
          className="h-10 w-full rounded-lg border border-line bg-card-2 ps-9 pe-3 text-sm outline-none placeholder:text-faint focus:border-accent focus:bg-card focus:ring-2 focus:ring-accent-soft"
        />
      </label>
      {load.state.status === "error" && <ErrorBox error={load.state.error} onRetry={load.reload} />}
      {!load.data && load.state.status !== "error" && <Skeleton className="h-40 rounded-xl" />}
      {load.data && (
        <div ref={top} className="overflow-x-auto rounded-xl border border-line">
          <table className="w-full min-w-[34rem] text-sm">
            <thead className="bg-card-2 text-xs text-muted uppercase">
              <tr>
                <th scope="col" className="px-4 py-2.5 text-start font-semibold">
                  {tr("الاسم", "Name")}
                </th>
                <th scope="col" className="px-4 py-2.5 text-start font-semibold">
                  {tr("عضو منذ", "Member since")}
                </th>
                <th scope="col" className="px-4 py-2.5 text-start font-semibold">
                  {tr("الأدوار", "Roles")}
                </th>
                <th scope="col" className="w-24 px-4 py-2.5">
                  <span className="sr-only">{tr("إجراءات", "Actions")}</span>
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {pageRows.map(({ m, u }) => {
                const owner = u.id === server.owner_id;
                const mine = server.roles.filter((r) => m.role_ids.includes(r.id));
                // An admin is the owner's and the CEO's to remove.
                const touchable = !owner && u.id !== me.id && (appoint || !isServerAdmin(u.id, server));
                return (
                  <tr key={u.id} className="group hover:bg-card-2">
                    <td className="px-4 py-2.5">
                      <span className="flex items-center gap-2.5">
                        <Avatar user={u} size="md" />
                        <span className="flex min-w-0 flex-col">
                          <span dir="auto" className="flex items-center gap-1.5 truncate font-medium" style={{ color: memberColor(server.roles, m.role_ids) }}>
                            {nameOf(u)}
                            {owner && <Crown size={13} aria-label={tr("صاحب الخادم", "Server owner")} className="shrink-0 text-[#c99a06]" />}
                          </span>
                          {u.title && <span className="truncate text-xs text-muted">{u.title}</span>}
                        </span>
                      </span>
                    </td>
                    <td className="px-4 py-2.5 whitespace-nowrap text-muted">{date(m.joined_at)}</td>
                    <td className="px-4 py-2.5">
                      <span className="flex flex-wrap items-center gap-1">
                        {mine.map((r) => (
                          <span key={r.id} className="flex items-center gap-1 rounded-md border border-line bg-card px-1.5 py-0.5 text-xs">
                            <span aria-hidden="true" className="size-2 rounded-full" style={{ background: roleColor(r.color) }} />
                            <span dir="auto">{r.name}</span>
                            {roles && (appoint || !isAdminRole(r)) && (
                              <button type="button" onClick={() => void setRoles(m, m.role_ids.filter((x) => x !== r.id))} aria-label={tr(`انزع ${r.name} من ${nameOf(u)}`, `Take ${r.name} from ${nameOf(u)}`)} className="rounded text-faint hover:text-danger">
                                <X size={12} aria-hidden="true" />
                              </button>
                            )}
                          </span>
                        ))}
                        {roles && server.roles.length > 0 && (
                          <RolePicker
                            server={server}
                            member={m}
                            appoint={appoint}
                            label={tr(`أدوار ${nameOf(u)}`, `${nameOf(u)}'s roles`)}
                            open={rolesFor === u.id}
                            onOpen={(o) => setRolesFor(o ? u.id : null)}
                            onPick={(ids) => void setRoles(m, ids)}
                          />
                        )}
                      </span>
                    </td>
                    <td className="px-4 py-2.5">
                      {touchable && (
                        <span className="flex justify-end gap-1">
                          {kick && (
                            <button type="button" onClick={() => setActing({ kind: "kick", user: u })} aria-label={tr(`اطرد ${nameOf(u)}`, `Kick ${nameOf(u)}`)} className="rounded-lg p-1.5 text-muted hover:bg-danger-soft hover:text-danger">
                              <UserMinus size={16} aria-hidden="true" />
                            </button>
                          )}
                          {ban && (
                            <button type="button" onClick={() => setActing({ kind: "ban", user: u })} aria-label={tr(`احظر ${nameOf(u)}`, `Ban ${nameOf(u)}`)} className="rounded-lg p-1.5 text-muted hover:bg-danger-soft hover:text-danger">
                              <Gavel size={16} aria-hidden="true" />
                            </button>
                          )}
                        </span>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          {rows.length === 0 && <p className="p-6 text-center text-sm text-muted">{tr("لا عضو يطابق البحث.", "No member matches the search.")}</p>}
        </div>
      )}
      {load.data && pager}
      <RemoveDialog
        server={server}
        acting={acting}
        nameOf={nameOf}
        onClose={() => setActing(null)}
        onDone={() => {
          load.reload();
          onChanged();
        }}
      />
    </section>
  );
}

/** The "+" beside a member's roles: a small list of the server's roles to tick. */
function RolePicker({ server, member, appoint, label, open, onOpen, onPick }: { server: Server; member: ServerMember; appoint: boolean; label: string; open: boolean; onOpen: (open: boolean) => void; onPick: (ids: number[]) => void }) {
  const { tr } = useFmt();
  const box = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    if (!open) return;
    const away = (e: PointerEvent) => !box.current?.contains(e.target as Node) && onOpen(false);
    const esc = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      e.preventDefault(); // this list only, not the window under it
      onOpen(false);
    };
    document.addEventListener("pointerdown", away);
    document.addEventListener("keydown", esc);
    return () => {
      document.removeEventListener("pointerdown", away);
      document.removeEventListener("keydown", esc);
    };
  }, [open, onOpen]);
  return (
    <span ref={box} className="relative">
      <button type="button" onClick={() => onOpen(!open)} aria-expanded={open} aria-label={label} className="flex size-6 items-center justify-center rounded-md border border-dashed border-line-strong text-muted hover:border-accent hover:text-accent">
        <Plus size={13} aria-hidden="true" />
      </button>
      {open && (
        <span role="group" aria-label={label} className="menu-pop absolute start-0 top-full z-20 mt-1 flex w-52 flex-col rounded-xl border border-line bg-pop p-1.5 shadow-xl">
          {server.roles.map((r) => {
            const has = member.role_ids.includes(r.id);
            const fixed = isAdminRole(r) && !appoint;
            return (
              <label key={r.id} className={fixed ? "flex cursor-not-allowed items-center gap-2 rounded-md px-2 py-1.5 text-sm opacity-60" : "flex cursor-pointer items-center gap-2 rounded-md px-2 py-1.5 text-sm hover:bg-card-2"}>
                <input type="checkbox" checked={has} disabled={fixed} onChange={() => onPick(has ? member.role_ids.filter((x) => x !== r.id) : [...member.role_ids, r.id])} className="size-4 accent-[var(--accent)]" />
                <span aria-hidden="true" className="size-2.5 rounded-full" style={{ background: roleColor(r.color) }} />
                <span dir="auto" className="truncate">
                  {r.name}
                </span>
                {isAdminRole(r) && <ShieldCheck size={13} aria-label={tr("مشرف", "Admin")} className="ms-auto shrink-0 text-muted" />}
              </label>
            );
          })}
        </span>
      )}
    </span>
  );
}

/** Kick (they may come back) or ban (they may not, until the ban is lifted; with a reason). */
function RemoveDialog({ server, acting, nameOf, onClose, onDone }: { server: Server; acting: { kind: "kick" | "ban"; user: User } | null; nameOf: (u: User) => string; onClose: () => void; onDone: () => void }) {
  const { tr } = useFmt();
  const toast = useToast();
  const id = useId();
  const [reason, setReason] = useState("");
  const [error, setError] = useState<string>();
  const [busy, setBusy] = useState(false);
  const [was, setWas] = useState(acting);
  if (acting !== was) {
    setWas(acting);
    setReason("");
    setError(undefined);
  }
  const name = acting ? nameOf(acting.user) : "";
  const go = async () => {
    if (!acting) return;
    setBusy(true);
    try {
      if (acting.kind === "kick") await chatApi.kickMember(server.id, acting.user.id);
      else await chatApi.ban(server.id, acting.user.id, reason);
      toast(acting.kind === "kick" ? tr(`طُرد ${name} من الخادم.`, `${name} was kicked from the server.`) : tr(`حُظر ${name} من الخادم.`, `${name} was banned from the server.`));
      onDone();
      onClose();
    } catch (e) {
      setError(errorText(e, tr));
    } finally {
      setBusy(false);
    }
  };
  return (
    <Dialog
      open={!!acting}
      onClose={onClose}
      title={acting?.kind === "ban" ? tr(`حظر ${name}`, `Ban ${name}`) : tr(`طرد ${name}`, `Kick ${name}`)}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            {tr("إلغاء", "Cancel")}
          </Button>
          <Button onClick={go} disabled={busy} className="bg-danger text-white hover:bg-danger/90">
            {acting?.kind === "ban" ? tr("احظر", "Ban") : tr("اطرد", "Kick")}
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-4">
        <p className="text-sm leading-relaxed">
          {acting?.kind === "ban"
            ? tr(`سيخرج ${name} من ${server.name} ولن يستطيع العودة أو طلب الانضمام حتى يُرفع الحظر.`, `${name} will leave ${server.name} and can't come back or ask to join until the ban is lifted.`)
            : tr(`سيخرج ${name} من ${server.name}. يستطيع العودة إن دُعي أو قُبل طلبه.`, `${name} will leave ${server.name}. They can come back if invited or accepted.`)}
        </p>
        {acting?.kind === "ban" && (
          <Field label={tr("السبب (اختياري، يظهر في قائمة المحظورين)", "Reason (optional, shown in the ban list)")} htmlFor={`${id}-reason`}>
            <Textarea id={`${id}-reason`} dir="auto" rows={2} maxLength={S.reason} value={reason} onChange={(e) => setReason(e.target.value)} />
          </Field>
        )}
        {error && (
          <p role="alert" className="rounded-lg bg-danger-soft px-3 py-2 text-sm text-danger">
            {error}
          </p>
        )}
      </div>
    </Dialog>
  );
}
