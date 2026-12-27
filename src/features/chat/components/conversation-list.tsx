import { BellOff, FolderKanban, Megaphone, Users, UsersRound } from "lucide-react";
import Link from "next/link";
import { useEffect, useRef } from "react";
import type { User } from "@/shared/api/types";
import { useFmt } from "@/shared/lib/i18n";
import { cn } from "@/shared/lib/utils";
import { Avatar, EmojiText, usePaged } from "@/shared/ui";
import { chatTitle, isMuted } from "../rules";
import type { Conversation } from "../types";
import { messageSummary } from "../voice";

/**
 * The person's chats, the newest first. Each whole row opens its chat (click anywhere), with the last message and
 * how many new messages wait in it. In pages of 20 (everywhere in pages, 19 December 2026): `list` comes already
 * searched and filtered by the chat page, so the search looks through every chat, and the pages split what it found.
 * `onOpen`: the list is in a small window, which opens the pressed chat itself; its page then stays out of the address.
 */
export function ConversationList({ list, people, me, active, onOpen }: { list: Conversation[]; people: Map<number, User>; me: number; active?: string; onOpen?: (href: string) => void }) {
  const { tr, lang, ago, num } = useFmt();
  const { items, page, pager, top } = usePaged(list, { label: tr("صفحات المحادثات", "Chat pages"), param: onOpen ? null : "chats-page", size: onOpen ? 10 : 20 });
  // The list scrolls inside its own box, which the hook's "back to the top" (the window) doesn't move: a new page
  // brings the box back to the list's first row here.
  const box = useRef<HTMLUListElement | null>(null);
  const shownPage = useRef(page);
  useEffect(() => {
    if (shownPage.current === page) return;
    shownPage.current = page;
    box.current?.scrollIntoView({ block: "nearest" });
  }, [page]);

  return (
    <>
      <ul
        ref={(el) => {
          top(el);
          box.current = el;
        }}
        className="flex flex-col gap-0.5 p-1.5"
      >
        {items.map((c) => {
          const title = chatTitle(c, people, me, lang);
          const last = c.last_message;
          const other = c.kind === "direct" ? people.get(c.member_ids.find((id) => id !== me) ?? me) : undefined;
          const preview = last ? messageSummary(last, tr) : tr("لا رسائل بعد", "No messages yet");
          return (
            <li key={c.key}>
              <Link
                // Opening a chat keeps the list on its page (the address of the chat would otherwise drop it, back to page 1).
                href={`/chat/${c.key}${page > 1 && !onOpen ? `?chats-page=${page}` : ""}`}
                onClick={(e) => {
                  if (!onOpen || e.metaKey || e.ctrlKey || e.shiftKey) return;
                  e.preventDefault();
                  onOpen(`/chat/${c.key}`);
                }}
                aria-current={c.key === active ? "page" : undefined}
                className={cn("flex items-center gap-2.5 rounded-xl px-2.5 py-2 transition-colors hover:bg-card-2", c.key === active && "bg-accent-soft hover:bg-accent-soft")}
              >
                {other ? (
                  // The name is already the row's text: the picture is only for the eye.
                  <span aria-hidden="true">
                    <Avatar user={other} size="lg" presence />
                  </span>
                ) : c.kind === "broadcast" ? (
                  // A broadcast channel: a rounded square (not a circle), like a channel's badge, with a megaphone.
                  <span aria-hidden="true" className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-accent-soft text-accent-ink ring-1 ring-accent/15">
                    <Megaphone size={18} />
                  </span>
                ) : c.kind === "group" ? (
                  <span aria-hidden="true" className="flex size-10 shrink-0 items-center justify-center rounded-full bg-accent-soft text-accent">
                    <UsersRound size={18} />
                  </span>
                ) : (
                  <span aria-hidden="true" className="flex size-10 shrink-0 items-center justify-center rounded-full bg-chip text-muted">
                    {c.kind === "project" ? <FolderKanban size={18} /> : <Users size={18} />}
                  </span>
                )}
                <span className="flex min-w-0 flex-1 flex-col">
                  <span className="flex items-baseline gap-2">
                    <span dir="auto" className={cn("min-w-0 flex-1 truncate text-sm", c.unread ? "font-semibold" : "font-medium")}>
                      {title}
                    </span>
                    {c.kind === "group" && (
                      <span className="inline-flex shrink-0 items-center gap-0.5 self-center text-[11px] text-muted">
                        <UsersRound size={11} aria-hidden="true" />
                        {num(c.member_ids.length)}
                        <span className="sr-only">{tr(" أعضاء في المجموعة", " group members")}</span>
                      </span>
                    )}
                    {c.kind === "broadcast" && <span className="sr-only">{tr(" (قناة بث)", " (broadcast channel)")}</span>}
                    {isMuted(c) && (
                      <span className="shrink-0 self-center text-faint" title={tr("مكتومة", "Muted")}>
                        <BellOff size={12} aria-hidden="true" />
                        <span className="sr-only">{tr("مكتومة", "Muted")}</span>
                      </span>
                    )}
                    {last && <span className="shrink-0 text-[11px] text-faint">{ago(last.created_at)}</span>}
                  </span>
                  <span className="flex items-center gap-2">
                    <span dir="auto" className={cn("flex-1 truncate text-xs", c.unread ? "text-text" : "text-muted")}>
                      <EmojiText text={preview} />
                    </span>
                    {c.unread > 0 && (
                      <span className={cn("rounded-full px-1.5 text-[11px] leading-5 font-semibold", isMuted(c) ? "bg-chip text-muted" : "bg-accent text-on-accent")}>
                        {num(c.unread)}
                        <span className="sr-only">{tr(" رسائل جديدة", " new messages")}</span>
                      </span>
                    )}
                  </span>
                </span>
              </Link>
            </li>
          );
        })}
      </ul>
      {/* Empty (no pager when all fits on one page): no space under the list. */}
      <div className="px-3 pb-3 empty:hidden">{pager}</div>
    </>
  );
}
