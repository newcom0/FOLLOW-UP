import { arN, W } from "@/shared/lib/count-words";
import { ArrowLeft, FolderKanban, MessagesSquare, UserRound, UsersRound } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import type { Role, User } from "@/shared/api/types";
import { personHref } from "@/shared/lib/access";
import { useFmt } from "@/shared/lib/i18n";
import { roleName } from "@/shared/lib/site";
import { cn } from "@/shared/lib/utils";
import { Avatar, Dialog, errorText, LinkedText, MaybeLink, usePaged, useToast } from "@/shared/ui";
import { chatApi } from "../api";
import { ChatShared, type SharedKind } from "./chat-shared";
import { canStartDirect, parseKey } from "../rules";
import type { Conversation } from "../types";
import { useManagedProjects } from "@/shared/lib/managed-projects";

type Tab = "members" | SharedKind;

// Who comes first in the list: the people who lead, then the rest.
const ORDER: Role[] = ["ceo", "pm", "monitor", "lead", "employee", "viewer", "admin"];

/**
 * The chat's details, opened from its header (its name or the faces): what kind of chat it is, the way to its project,
 * team or person, and four tabs: every member with their job (a row opens their page when the reader may see it), and
 * what was shared in the chat (pictures, files, links), from everyone or from one person. A person's picture in a
 * message opens it on their pictures, like WhatsApp and Telegram.
 */
export function ChatInfo({
  onClose,
  chat,
  title,
  kindLabel,
  people,
  me,
  start,
}: {
  onClose: () => void;
  chat: Conversation;
  title: string;
  kindLabel: string;
  people: Map<number, User>;
  me: User;
  /** The tab it opens on, and the person whose things it shows (from a picture in a message). */
  start?: { tab?: Tab; from?: number };
}) {
  const { tr, lang } = useFmt();
  const managed = useManagedProjects();
  const router = useRouter();
  const toast = useToast();
  // "Message": opens (or starts) the private chat with a member, from a group's member list.
  const [starting, setStarting] = useState<number>();
  const message = async (u: User) => {
    setStarting(u.id);
    try {
      const c = await chatApi.startDirect(u.id);
      onClose();
      router.push(`/chat/${c.key}`);
    } catch (e) {
      toast(errorText(e, tr), "danger");
    } finally {
      setStarting(undefined);
    }
  };
  const [tab, setTab] = useState<Tab>(start?.tab ?? "members");
  const [from, setFrom] = useState<number | undefined>(start?.from);
  const TABS: { key: Tab; label: string }[] = [
    { key: "members", label: tr("الأعضاء", "Members") },
    { key: "media", label: tr("الصور", "Pictures") },
    { key: "files", label: tr("الملفات", "Files") },
    { key: "links", label: tr("الروابط", "Links") },
  ];
  const members = chat.member_ids
    .flatMap((id) => people.get(id) ?? [])
    .sort((a, b) => Number(b.id === me.id) - Number(a.id === me.id) || ORDER.indexOf(a.role) - ORDER.indexOf(b.role) || a.name.localeCompare(b.name, "ar"));
  // The members in pages of 20 (a big group or a broadcast channel has many); inside a window, so not in the address.
  const { items: pageMembers, page, pager, top } = usePaged(members, { label: tr("صفحات الأعضاء", "Member pages"), param: null, size: 20 });
  const id = parseKey(chat.key)?.id;
  const other = chat.kind === "direct" ? members.find((u) => u.id !== me.id) : undefined;
  const otherHref = other ? personHref(me, other, managed) : undefined;
  const place =
    chat.kind === "project" && id
      ? { href: `/projects/${id}`, label: tr("افتح المشروع", "Open the project"), icon: FolderKanban }
      : chat.kind === "team" && id
        ? { href: `/teams/${id}`, label: tr("صفحة الفريق", "The team's page"), icon: UsersRound }
        : other && otherHref
          ? { href: otherHref, label: tr("صفحة الشخص", "Their page"), icon: UserRound }
          : null;

  return (
    <Dialog open onClose={onClose} title={tr("معلومات المحادثة", "About this chat")}>
      <div className="flex flex-col gap-5">
        <div className="flex items-center gap-3">
          <span aria-hidden="true" className="flex size-12 shrink-0 items-center justify-center rounded-2xl bg-accent-soft text-accent-ink">
            <MessagesSquare size={22} />
          </span>
          <div className="flex min-w-0 flex-1 flex-col">
            <span dir="auto" className="truncate text-lg font-semibold">
              {title}
            </span>
            <span className="text-sm text-muted">
              {kindLabel} · {tr(`${arN(members.length, W.member)}`, `${members.length} members`)}
            </span>
          </div>
          {place && (
            <Link href={place.href} onClick={onClose} className="flex shrink-0 items-center gap-1.5 rounded-full border border-line px-3 py-1.5 text-sm hover:border-accent hover:text-accent-ink">
              <place.icon size={15} aria-hidden="true" />
              {place.label}
              <ArrowLeft size={14} aria-hidden="true" className="ltr:rotate-180" />
            </Link>
          )}
        </div>

        {chat.kind === "broadcast" && chat.description && (
          <p dir="auto" className="-mt-2 text-sm leading-relaxed text-muted">
            <LinkedText text={chat.description} />
          </p>
        )}

        <div role="tablist" aria-label={tr("أقسام المحادثة", "Chat sections")} className="flex gap-1 rounded-xl bg-chip p-1">
          {TABS.map((t) => (
            <button
              key={t.key}
              type="button"
              role="tab"
              id={`chat-tab-${t.key}`}
              aria-selected={tab === t.key}
              aria-controls="chat-tab-panel"
              onClick={() => setTab(t.key)}
              className={cn("flex-1 rounded-lg px-2 py-1.5 text-sm font-medium transition-colors", tab === t.key ? "bg-card text-text shadow-sm" : "text-muted hover:text-text")}
            >
              {t.label}
            </button>
          ))}
        </div>

        <section id="chat-tab-panel" role="tabpanel" aria-labelledby={`chat-tab-${tab}`} className="flex min-h-48 flex-col gap-3">
          {tab !== "members" && members.length > 2 && (
            <label className="flex items-center gap-2 text-sm">
              <span className="text-muted">{tr("من:", "From:")}</span>
              <select value={from ?? ""} onChange={(e) => setFrom(e.target.value ? Number(e.target.value) : undefined)} className="h-9 flex-1 rounded-lg border border-line bg-card px-2 text-sm outline-none focus:border-accent">
                <option value="">{tr("الجميع", "Everyone")}</option>
                {members.map((u) => (
                  <option key={u.id} value={u.id}>
                    {u.id === me.id ? tr("أنا", "Me") : lang === "en" && u.name_en ? u.name_en : u.name}
                  </option>
                ))}
              </select>
            </label>
          )}
          {tab !== "members" && <ChatShared chatKey={chat.key} kind={tab} from={from} people={people} />}
          {tab === "members" && (
          // Keyed by the page: a new page starts at the top of the scrolling box.
          <ul key={page} ref={top} className="flex max-h-[50vh] flex-col overflow-y-auto rounded-xl border border-line">
            {pageMembers.map((u) => {
              const name = lang === "en" && u.name_en ? u.name_en : u.name;
              const href = personHref(me, u, managed);
              return (
                // The whole row opens the person's page (when the reader may see it).
                <li key={u.id} className="relative flex items-center gap-3 border-b border-line px-3 py-2.5 last:border-b-0 hover:bg-card-2">
                  <Avatar user={u} />
                  <span className="flex min-w-0 flex-1 flex-col">
                    <span className="flex items-center gap-2 truncate text-sm font-medium">
                      <MaybeLink href={href} cover>
                        {name}
                      </MaybeLink>
                      {u.id === me.id && <span className="text-xs font-normal text-muted">{tr("(أنت)", "(you)")}</span>}
                    </span>
                    <span className="truncate text-xs text-muted">
                      {roleName(u, lang)}
                      {u.title ? ` · ${u.title}` : ""}
                    </span>
                  </span>
                  {chat.kind === "group" && chat.created_by === u.id && <span className="shrink-0 rounded-md bg-chip px-2 py-0.5 text-xs text-muted">{tr("مدير المجموعة", "Group manager")}</span>}
                  {chat.kind === "broadcast" && (chat.created_by === u.id || chat.admin_ids?.includes(u.id)) && (
                    <span className="shrink-0 rounded-md bg-chip px-2 py-0.5 text-xs text-muted">{chat.created_by === u.id ? tr("صاحب القناة", "Owner") : tr("مشرف", "Admin")}</span>
                  )}
                  {/* Above the row's link: a private message to this member (not in a private chat, not to oneself). */}
                  {chat.kind !== "direct" && u.id !== me.id && u.active && canStartDirect(me, u) && (
                    <button
                      type="button"
                      onClick={() => message(u)}
                      disabled={starting !== undefined}
                      aria-label={tr(`راسل ${name}`, `Message ${name}`)}
                      title={tr("رسالة خاصة", "Private message")}
                      className="relative z-10 inline-flex size-9 shrink-0 items-center justify-center rounded-full text-muted transition-colors hover:bg-chip hover:text-accent-ink disabled:opacity-50"
                    >
                      <MessagesSquare size={16} aria-hidden="true" />
                    </button>
                  )}
                </li>
              );
            })}
          </ul>
          )}
          {tab === "members" && pager}
        </section>
      </div>
    </Dialog>
  );
}
