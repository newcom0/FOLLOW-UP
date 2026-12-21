import { ArrowDownUp, ChevronDown, Download, FolderPlus, Gavel, Hash, ImageIcon, KeyRound, LogIn, LogOut, Pencil, Search, Shield, Smile, SmilePlus, Trash2, UserCheck, UserMinus, UserPlus, UserX, X } from "lucide-react";
import { useId, useState } from "react";
import type { User } from "@/shared/api/types";
import { useFmt } from "@/shared/lib/i18n";
import { useLoad } from "@/shared/lib/use-load";
import { cn } from "@/shared/lib/utils";
import { Avatar, ErrorBox, Skeleton, usePaged } from "@/shared/ui";
import { chatApi } from "../../../api";
import { AUDIT_KINDS, auditKind, auditTone, filterAudit, type AuditFilter, type AuditKind } from "../../../rules";
import type { Server, ServerAccess, ServerAuditAction, ServerAuditEntry } from "../../../types";
import { SectionHead } from "./parts";

const ICONS: Record<ServerAuditAction, React.ComponentType<{ size?: number; className?: string; "aria-hidden"?: boolean }>> = {
  server_updated: Pencil,
  icon_changed: ImageIcon,
  access_changed: KeyRound,
  category_created: FolderPlus,
  category_updated: Pencil,
  category_deleted: Trash2,
  channel_created: Hash,
  channel_updated: Hash,
  channel_deleted: Trash2,
  role_created: Shield,
  role_updated: Shield,
  role_deleted: Trash2,
  roles_reordered: ArrowDownUp,
  emoji_created: SmilePlus,
  emoji_updated: Smile,
  emoji_deleted: Trash2,
  member_roles_changed: Shield,
  member_added: UserPlus,
  member_joined: LogIn,
  member_left: LogOut,
  member_kicked: UserMinus,
  member_banned: Gavel,
  member_unbanned: UserCheck,
  request_approved: UserCheck,
  request_denied: UserX,
};

const TONE = {
  danger: "bg-danger-soft text-danger",
  success: "bg-success-soft text-success",
  neutral: "bg-chip text-muted",
};

const SELECT = "h-9 min-w-0 rounded-lg border border-line bg-card-2 px-2 text-sm";

/**
 * The audit log, like Discord's: who did what in the server, newest first, by day. Chips filter by kind (with how many
 * of each), and the bar by who did it, who it was done to, how far back, and words. A line opens to show its details,
 * and its people are links that filter by them. "Download" saves what is shown as a CSV file.
 */
export function AuditSection({ server, people }: { server: Server; people: Map<number, User> }) {
  const { tr, ago, lang, num, dateTime } = useFmt();
  const id = useId();
  const load = useLoad(() => chatApi.serverAudit(server.id), [server]);
  const [filter, setFilter] = useState<AuditFilter>({});
  const [open, setOpen] = useState<number | null>(null);
  // "Today" and the time filters count from when the page opened.
  const [now] = useState(() => new Date());
  const set = (change: Partial<AuditFilter>) => setFilter((f) => ({ ...f, ...change }));
  const nameOf = (uid: number | undefined) => {
    const u = uid === undefined ? undefined : people.get(uid);
    return u ? (lang === "en" && u.name_en ? u.name_en : u.name) : tr("شخص", "someone");
  };
  const accessName = (a: string | undefined) => ({ invite: tr("بالدعوة فقط", "invite only"), apply: tr("طلب الانضمام", "apply to join"), open: tr("مفتوح للجميع", "discoverable") })[a as ServerAccess] ?? a;
  const kindName: Record<AuditKind, string> = {
    server: tr("الخادم", "Server"),
    channels: tr("القنوات", "Channels"),
    roles: tr("الأدوار", "Roles"),
    emoji: tr("الرموز", "Emoji"),
    members: tr("الدخول والخروج", "Joins and leaves"),
    moderation: tr("الطرد والحظر", "Kicks and bans"),
  };

  /** What happened, without who did it: "created the channel #design". */
  const what = (e: ServerAuditEntry) => {
    const t = e.target ?? "";
    const u = nameOf(e.user_id);
    const words: Record<ServerAuditAction, [string, string]> = {
      server_updated: ["عدّل الخادم", "updated the server"],
      icon_changed: ["غيّر صورة الخادم", "changed the server icon"],
      access_changed: [`جعل الدخول: ${accessName(t)}`, `set access to ${accessName(t)}`],
      category_created: [`أنشأ الفئة ${t}`, `created the category ${t}`],
      category_updated: [`عدّل الفئة ${t}`, `updated the category ${t}`],
      category_deleted: [`حذف الفئة ${t}`, `deleted the category ${t}`],
      channel_created: [`أنشأ القناة ${t}`, `created the channel ${t}`],
      channel_updated: [`عدّل القناة ${t}`, `updated the channel ${t}`],
      channel_deleted: [`حذف القناة ${t}`, `deleted the channel ${t}`],
      role_created: [`أنشأ الدور ${t}`, `created the role ${t}`],
      role_updated: [`عدّل الدور ${t}`, `updated the role ${t}`],
      role_deleted: [`حذف الدور ${t}`, `deleted the role ${t}`],
      roles_reordered: [`رتّب الأدوار: ${t}`, `reordered the roles: ${t}`],
      emoji_created: [`رفع الرمز ${t}`, `uploaded the emoji ${t}`],
      emoji_updated: [`غيّر اسم الرمز ${t}`, `renamed the emoji ${t}`],
      emoji_deleted: [`حذف الرمز ${t}`, `deleted the emoji ${t}`],
      member_roles_changed: [t ? `جعل أدوار ${u}: ${t}` : `نزع أدوار ${u}`, t ? `set ${u}'s roles: ${t}` : `took ${u}'s roles`],
      member_added: [`أضاف ${u}`, `added ${u}`],
      member_joined: ["دخل الخادم", "joined the server"],
      member_left: ["غادر الخادم", "left the server"],
      member_kicked: [`طرد ${u}`, `kicked ${u}`],
      member_banned: [t ? `حظر ${u}: ${t}` : `حظر ${u}`, t ? `banned ${u}: ${t}` : `banned ${u}`],
      member_unbanned: [`رفع الحظر عن ${u}`, `lifted ${u}'s ban`],
      request_approved: [`قبل طلب ${u}`, `accepted ${u}'s request`],
      request_denied: [`رفض طلب ${u}`, `denied ${u}'s request`],
    };
    return tr(...words[e.action]);
  };
  // Joining and leaving are the person's own doing: the line is about them.
  const doer = (e: ServerAuditEntry) => (e.action === "member_joined" || e.action === "member_left" ? (e.user_id ?? e.actor_id) : e.actor_id);
  const sentence = (e: ServerAuditEntry) => `${nameOf(doer(e))} ${what(e)}`;

  const all = load.data ?? [];
  const actors = [...new Set(all.map((e) => e.actor_id))];
  const targets = [...new Set(all.flatMap((e) => (e.user_id === undefined ? [] : [e.user_id])))];
  const { kind, ...rest } = filter;
  const beforeKind = filterAudit(all, rest, sentence, now);
  const shown = filterAudit(beforeKind, { kind }, sentence, now);
  const filtered = Object.values(filter).some((v) => v !== undefined && v !== "");
  // In pages of 25 lines: the filtered log is paged first, then the page's lines are put under their days (a day can
  // run over two pages; its heading keeps the day's full count). Inside the settings window, so not in the address.
  // The CSV keeps every line that matches.
  const { items: pageLines, pager, top } = usePaged(shown, { label: tr("صفحات سجل التدقيق", "Audit log pages"), param: null, size: 25, resetOn: [filter, kind] });

  // Days, newest first: "Today", "Yesterday", then the date.
  const dayKey = (iso: string) => new Date(iso).toDateString();
  const dayName = (iso: string) => {
    const d = new Date(iso);
    const today = now;
    const yesterday = new Date(now.getTime() - 86_400_000);
    if (d.toDateString() === today.toDateString()) return tr("اليوم", "Today");
    if (d.toDateString() === yesterday.toDateString()) return tr("أمس", "Yesterday");
    return d.toLocaleDateString(lang === "ar" ? "ar-IQ-u-nu-latn" : "en-GB", { weekday: "long", day: "numeric", month: "long", year: d.getFullYear() === today.getFullYear() ? undefined : "numeric" });
  };
  const dayCount = new Map<string, number>();
  for (const e of shown) dayCount.set(dayKey(e.at), (dayCount.get(dayKey(e.at)) ?? 0) + 1);
  const days: { key: string; name: string; lines: ServerAuditEntry[] }[] = [];
  for (const e of pageLines) {
    const last = days.at(-1);
    if (last?.key === dayKey(e.at)) last.lines.push(e);
    else days.push({ key: dayKey(e.at), name: dayName(e.at), lines: [e] });
  }
  const clock = (iso: string) => new Date(iso).toLocaleTimeString(lang === "ar" ? "ar-IQ-u-nu-latn" : "en-GB", { hour: "numeric", minute: "2-digit" });

  const download = () => {
    const cell = (s: string) => `"${s.replaceAll('"', '""')}"`;
    const head = [tr("الوقت", "Time"), tr("من", "By"), tr("النوع", "Kind"), tr("ما حدث", "What happened"), tr("على", "About")];
    const rows = shown.map((e) => [e.at, nameOf(doer(e)), kindName[auditKind(e.action)], sentence(e), e.user_id === undefined ? "" : nameOf(e.user_id)]);
    // The BOM lets Excel read the Arabic letters.
    const blob = new Blob(["﻿" + [head, ...rows].map((r) => r.map(cell).join(",")).join("\r\n")], { type: "text/csv;charset=utf-8" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `audit-log-${server.id}-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(a.href);
  };

  const Person = ({ uid, onPick }: { uid: number; onPick: () => void }) => (
    <button
      type="button"
      onClick={(ev) => {
        ev.stopPropagation();
        onPick();
      }}
      className="font-semibold hover:underline"
      title={tr("اعرض ما يخصه فقط", "Show only theirs")}
    >
      {nameOf(uid)}
    </button>
  );

  return (
    <section aria-labelledby={`${id}-h`} className="flex flex-col gap-5">
      <SectionHead id={`${id}-h`} title={tr("سجل التدقيق", "Audit log")} body={tr("كل تغيير في الخادم: من فعله، ومتى. اضغط سطراً لتفاصيله، أو اسماً لترى ما يخصه.", "Every change in the server: who made it, and when. Click a line for its details, or a name to see only theirs.")}>
        {shown.length > 0 && (
          <button type="button" onClick={download} className="flex h-9 items-center gap-1.5 rounded-lg border border-line px-3 text-sm font-medium hover:bg-card-2">
            <Download size={15} aria-hidden="true" />
            {tr("نزّل CSV", "Download CSV")}
          </button>
        )}
      </SectionHead>

      {all.length > 0 && (
        <div className="flex flex-col gap-3 rounded-xl border border-line bg-card-2/60 p-3">
          <div className="flex flex-wrap items-center gap-2">
            <label className="relative min-w-48 flex-1">
              <span className="sr-only">{tr("ابحث في السجل", "Search the log")}</span>
              <Search size={15} aria-hidden="true" className="pointer-events-none absolute start-2.5 top-1/2 -translate-y-1/2 text-faint" />
              <input
                type="search"
                value={filter.q ?? ""}
                onChange={(e) => set({ q: e.target.value || undefined })}
                placeholder={tr("ابحث: اسم قناة، دور، شخص…", "Search: a channel, a role, a person…")}
                className="h-9 w-full rounded-lg border border-line bg-card ps-8 pe-2 text-sm"
              />
            </label>
            <label className="flex items-center gap-1.5 text-sm">
              <span className="text-muted">{tr("من", "By")}</span>
              <select aria-label={tr("من فعله", "Who did it")} value={filter.actor ?? ""} onChange={(e) => set({ actor: e.target.value ? Number(e.target.value) : undefined })} className={SELECT}>
                <option value="">{tr("الجميع", "Anyone")}</option>
                {actors.map((uid) => (
                  <option key={uid} value={uid}>
                    {nameOf(uid)}
                  </option>
                ))}
              </select>
            </label>
            {targets.length > 0 && (
              <label className="flex items-center gap-1.5 text-sm">
                <span className="text-muted">{tr("على", "About")}</span>
                <select aria-label={tr("على من", "Done to")} value={filter.about ?? ""} onChange={(e) => set({ about: e.target.value ? Number(e.target.value) : undefined })} className={SELECT}>
                  <option value="">{tr("أي أحد", "Anyone")}</option>
                  {targets.map((uid) => (
                    <option key={uid} value={uid}>
                      {nameOf(uid)}
                    </option>
                  ))}
                </select>
              </label>
            )}
            <label className="flex items-center gap-1.5 text-sm">
              <span className="text-muted">{tr("متى", "When")}</span>
              <select aria-label={tr("متى", "When")} value={filter.days ?? ""} onChange={(e) => set({ days: e.target.value ? Number(e.target.value) : undefined })} className={SELECT}>
                <option value="">{tr("كل الوقت", "Any time")}</option>
                <option value="1">{tr("آخر 24 ساعة", "Last 24 hours")}</option>
                <option value="7">{tr("آخر 7 أيام", "Last 7 days")}</option>
                <option value="30">{tr("آخر 30 يوماً", "Last 30 days")}</option>
              </select>
            </label>
          </div>
          <div role="group" aria-label={tr("نوع التغيير", "Kind of change")} className="flex flex-wrap items-center gap-1.5">
            {[undefined, ...AUDIT_KINDS].map((k) => {
              const count = k ? beforeKind.filter((e) => auditKind(e.action) === k).length : beforeKind.length;
              if (k && count === 0 && kind !== k) return null;
              const on = kind === k;
              return (
                <button
                  key={k ?? "all"}
                  type="button"
                  aria-pressed={on}
                  onClick={() => set({ kind: k })}
                  className={cn("flex h-8 items-center gap-1.5 rounded-lg border px-2.5 text-sm transition-colors", on ? "border-text bg-text text-card" : "border-line bg-card hover:border-line-strong")}
                >
                  {k ? kindName[k] : tr("الكل", "All")}
                  <span className={cn("rounded px-1 text-xs tabular-nums", on ? "bg-card/20" : "bg-chip text-muted")}>{num(count)}</span>
                </button>
              );
            })}
            {filtered && (
              <button type="button" onClick={() => setFilter({})} className="ms-auto flex h-8 items-center gap-1 rounded-lg px-2 text-sm font-medium text-muted hover:bg-chip hover:text-text">
                <X size={14} aria-hidden="true" />
                {tr("امسح المرشحات", "Clear filters")}
              </button>
            )}
          </div>
        </div>
      )}

      {load.state.status === "error" && <ErrorBox error={load.state.error} onRetry={load.reload} />}
      {!load.data && load.state.status !== "error" && <Skeleton className="h-40 rounded-xl" />}
      {load.data && all.length === 0 && <p className="rounded-xl border border-dashed border-line p-6 text-center text-sm text-muted">{tr("لا شيء في السجل بعد.", "Nothing in the log yet.")}</p>}
      {all.length > 0 && shown.length === 0 && (
        <p className="rounded-xl border border-dashed border-line p-6 text-center text-sm text-muted">
          {tr("لا شيء يطابق المرشحات.", "Nothing matches the filters.")}{" "}
          <button type="button" onClick={() => setFilter({})} className="font-medium text-accent hover:underline">
            {tr("امسحها", "Clear them")}
          </button>
        </p>
      )}
      {filtered && shown.length > 0 && <p className="-mt-2 text-xs text-muted">{tr(`${num(shown.length)} من ${num(all.length)}`, `${num(shown.length)} of ${num(all.length)}`)}</p>}

      {days.length > 0 && (
        <div ref={top} className="flex flex-col gap-5">
          {days.map((d) => (
            <div key={d.key} className="flex flex-col gap-2">
              <h3 className="sticky top-0 z-10 bg-card py-1 text-xs font-bold tracking-wide text-muted uppercase">
                {d.name} <span className="font-normal">· {num(dayCount.get(d.key) ?? d.lines.length)}</span>
              </h3>
              <ol className="flex flex-col divide-y divide-line rounded-xl border border-line">
                {d.lines.map((e) => {
                  const Icon = ICONS[e.action];
                  const who = doer(e);
                  const actor = people.get(who);
                  const expanded = open === e.id;
                  return (
                    <li key={e.id}>
                      <div
                        role="button"
                        tabIndex={0}
                        aria-expanded={expanded}
                        onClick={() => setOpen(expanded ? null : e.id)}
                        onKeyDown={(ev) => (ev.key === "Enter" || ev.key === " ") && (ev.preventDefault(), setOpen(expanded ? null : e.id))}
                        className="flex cursor-pointer items-center gap-3 px-4 py-3 transition-colors hover:bg-card-2"
                      >
                        <span className="relative shrink-0">
                          {actor ? <Avatar user={actor} size="md" /> : <span className="block size-9 rounded-full bg-chip" />}
                          <span className={cn("absolute -end-1 -bottom-1 flex size-5 items-center justify-center rounded-full border-2 border-card", TONE[auditTone(e.action)])}>
                            <Icon size={11} aria-hidden={true} />
                          </span>
                        </span>
                        <span dir="auto" className="min-w-0 flex-1 text-sm">
                          <Person uid={who} onPick={() => set({ actor: who === e.actor_id ? who : undefined, about: who === e.actor_id ? undefined : who })} /> {what(e)}
                        </span>
                        <time dateTime={e.at} title={dateTime(e.at)} className="shrink-0 text-xs text-muted tabular-nums">
                          {d.name === tr("اليوم", "Today") ? ago(e.at) : clock(e.at)}
                        </time>
                        <ChevronDown size={15} aria-hidden="true" className={cn("shrink-0 text-faint transition-transform", expanded && "rotate-180")} />
                      </div>
                      {expanded && (
                        <dl className="grid grid-cols-[auto_1fr] gap-x-6 gap-y-1.5 border-t border-line bg-card-2/60 px-4 py-3 ps-16 text-sm">
                          <dt className="text-muted">{tr("النوع", "Kind")}</dt>
                          <dd>
                            <button type="button" onClick={() => set({ kind: auditKind(e.action) })} className="hover:underline">
                              {kindName[auditKind(e.action)]}
                            </button>
                          </dd>
                          <dt className="text-muted">{tr("الوقت", "Time")}</dt>
                          <dd className="tabular-nums">{dateTime(e.at)}</dd>
                          <dt className="text-muted">{tr("فعله", "Done by")}</dt>
                          <dd>
                            <Person uid={e.actor_id} onPick={() => set({ actor: e.actor_id })} />
                          </dd>
                          {e.user_id !== undefined && (
                            <>
                              <dt className="text-muted">{tr("على", "About")}</dt>
                              <dd>
                                <Person uid={e.user_id} onPick={() => set({ about: e.user_id })} />
                              </dd>
                            </>
                          )}
                          {e.target && (
                            <>
                              <dt className="text-muted">{tr("التفاصيل", "Details")}</dt>
                              <dd dir="auto" className="break-words">
                                {e.action === "access_changed" ? accessName(e.target) : e.target}
                              </dd>
                            </>
                          )}
                        </dl>
                      )}
                    </li>
                  );
                })}
              </ol>
            </div>
          ))}
        </div>
      )}
      {pager}
    </section>
  );
}
