import { FolderPlus, Gavel, Hash, ImageIcon, KeyRound, LogIn, LogOut, Pencil, Shield, Smile, SmilePlus, Trash2, UserCheck, UserMinus, UserPlus, UserX } from "lucide-react";
import { useId, useState } from "react";
import type { User } from "@/shared/api/types";
import { useFmt } from "@/shared/lib/i18n";
import { useLoad } from "@/shared/lib/use-load";
import { Avatar, ErrorBox, Skeleton } from "@/shared/ui";
import { chatApi } from "../../../api";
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

/** The audit log, like Discord's: who did what in the server, newest first, filtered by person or kind. */
export function AuditSection({ server, people }: { server: Server; people: Map<number, User> }) {
  const { tr, ago, lang } = useFmt();
  const id = useId();
  const load = useLoad(() => chatApi.serverAudit(server.id), [server]);
  const [who, setWho] = useState<number | "all">("all");
  const nameOf = (uid: number | undefined) => {
    const u = uid === undefined ? undefined : people.get(uid);
    return u ? (lang === "en" && u.name_en ? u.name_en : u.name) : tr("شخص", "someone");
  };
  const accessName = (a: string | undefined) => ({ invite: tr("بالدعوة فقط", "invite only"), apply: tr("طلب الانضمام", "apply to join"), open: tr("مفتوح للجميع", "discoverable") })[a as ServerAccess] ?? a;

  /** One line in plain words: "Ahmed created the channel #design". */
  const sentence = (e: ServerAuditEntry) => {
    const a = nameOf(e.actor_id);
    const t = e.target ?? "";
    const u = nameOf(e.user_id);
    const words: Record<ServerAuditAction, [string, string]> = {
      server_updated: [`${a} عدّل الخادم`, `${a} updated the server`],
      icon_changed: [`${a} غيّر صورة الخادم`, `${a} changed the server icon`],
      access_changed: [`${a} جعل الدخول: ${accessName(t)}`, `${a} set access to ${accessName(t)}`],
      category_created: [`${a} أنشأ الفئة ${t}`, `${a} created the category ${t}`],
      category_updated: [`${a} عدّل الفئة ${t}`, `${a} updated the category ${t}`],
      category_deleted: [`${a} حذف الفئة ${t}`, `${a} deleted the category ${t}`],
      channel_created: [`${a} أنشأ القناة ${t}`, `${a} created the channel ${t}`],
      channel_updated: [`${a} عدّل القناة ${t}`, `${a} updated the channel ${t}`],
      channel_deleted: [`${a} حذف القناة ${t}`, `${a} deleted the channel ${t}`],
      role_created: [`${a} أنشأ الدور ${t}`, `${a} created the role ${t}`],
      role_updated: [`${a} عدّل الدور ${t}`, `${a} updated the role ${t}`],
      role_deleted: [`${a} حذف الدور ${t}`, `${a} deleted the role ${t}`],
      emoji_created: [`${a} رفع الرمز ${t}`, `${a} uploaded the emoji ${t}`],
      emoji_updated: [`${a} غيّر اسم الرمز ${t}`, `${a} renamed the emoji ${t}`],
      emoji_deleted: [`${a} حذف الرمز ${t}`, `${a} deleted the emoji ${t}`],
      member_roles_changed: [t ? `${a} جعل أدوار ${u}: ${t}` : `${a} نزع أدوار ${u}`, t ? `${a} set ${u}'s roles: ${t}` : `${a} took ${u}'s roles`],
      member_added: [`${a} أضاف ${u}`, `${a} added ${u}`],
      member_joined: [`${u} دخل الخادم`, `${u} joined the server`],
      member_left: [`${u} غادر الخادم`, `${u} left the server`],
      member_kicked: [`${a} طرد ${u}`, `${a} kicked ${u}`],
      member_banned: [t ? `${a} حظر ${u}: ${t}` : `${a} حظر ${u}`, t ? `${a} banned ${u}: ${t}` : `${a} banned ${u}`],
      member_unbanned: [`${a} رفع الحظر عن ${u}`, `${a} lifted ${u}'s ban`],
      request_approved: [`${a} قبل طلب ${u}`, `${a} accepted ${u}'s request`],
      request_denied: [`${a} رفض طلب ${u}`, `${a} denied ${u}'s request`],
    };
    return tr(...words[e.action]);
  };

  const actors = [...new Set((load.data ?? []).map((e) => e.actor_id))];
  const shown = (load.data ?? []).filter((e) => who === "all" || e.actor_id === who);

  return (
    <section aria-labelledby={`${id}-h`} className="flex flex-col gap-5">
      <SectionHead id={`${id}-h`} title={tr("سجل التدقيق", "Audit log")} body={tr("كل تغيير في الخادم: من فعله، ومتى.", "Every change in the server: who made it, and when.")}>
        {actors.length > 1 && (
          <label className="flex items-center gap-2 text-sm">
            <span className="text-muted">{tr("من", "By")}</span>
            <select value={who} onChange={(e) => setWho(e.target.value === "all" ? "all" : Number(e.target.value))} className="h-9 rounded-lg border border-line bg-card-2 px-2 text-sm">
              <option value="all">{tr("الجميع", "Everyone")}</option>
              {actors.map((uid) => (
                <option key={uid} value={uid}>
                  {nameOf(uid)}
                </option>
              ))}
            </select>
          </label>
        )}
      </SectionHead>
      {load.state.status === "error" && <ErrorBox error={load.state.error} onRetry={load.reload} />}
      {!load.data && load.state.status !== "error" && <Skeleton className="h-40 rounded-xl" />}
      {load.data && shown.length === 0 && <p className="rounded-xl border border-dashed border-line p-6 text-center text-sm text-muted">{tr("لا شيء في السجل بعد.", "Nothing in the log yet.")}</p>}
      {shown.length > 0 && (
        <ol className="flex flex-col divide-y divide-line rounded-xl border border-line">
          {shown.map((e) => {
            const Icon = ICONS[e.action];
            const actor = people.get(e.actor_id);
            return (
              <li key={e.id} className="flex items-center gap-3 px-4 py-3">
                <span className="relative shrink-0">
                  {actor ? <Avatar user={actor} size="md" /> : <span className="block size-9 rounded-full bg-chip" />}
                  <span className="absolute -end-1 -bottom-1 flex size-5 items-center justify-center rounded-full border-2 border-card bg-chip text-muted">
                    <Icon size={11} aria-hidden={true} />
                  </span>
                </span>
                <span dir="auto" className="min-w-0 flex-1 text-sm">
                  {sentence(e)}
                </span>
                <time dateTime={e.at} className="shrink-0 text-xs text-muted">
                  {ago(e.at)}
                </time>
              </li>
            );
          })}
        </ol>
      )}
    </section>
  );
}
