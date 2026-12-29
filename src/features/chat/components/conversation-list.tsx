import { Bell, BellOff, CheckCheck, ExternalLink, Megaphone, Pin, PinOff, UsersRound } from "lucide-react";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import type { User } from "@/shared/api/types";
import { useFmt } from "@/shared/lib/i18n";
import { cn } from "@/shared/lib/utils";
import { EmojiText, errorText, usePaged, useToast } from "@/shared/ui";
import { chatApi } from "../api";
import { useDrafts } from "../drafts";
import { chatTitle, isMuted, onTop } from "../rules";
import { MOST_ON_TOP, putOnTop, useTopChats } from "../top-chats";
import type { Conversation } from "../types";
import { messageSummary } from "../voice";
import { listTime } from "../when";
import { ChatFace } from "./chat-face";
import { ChatMenu, type MenuItem, type Spot, spotAt, spotUnder } from "./chat-menu";

/** A finger held on a row this long opens its menu. */
const HOLD_MS = 480;
const ICON = 17;

/**
 * The person's chats, like Telegram's list: the ones they put on top, then the newest first. Each whole row opens its
 * chat (click anywhere) and says who wrote the last message and when, what was being written there and not sent, and how
 * many new messages wait. The right button, or a finger held on it, opens its menu.
 *
 * In pages of 20 (everywhere in pages, 19 December 2026): `list` comes already searched and filtered by the chat page,
 * so the search looks through every chat, and the pages split what it found. `onOpen`: the list is in a small window,
 * which opens the pressed chat itself; its page then stays out of the address.
 */
export function ConversationList({ list, people, me, active, onOpen }: { list: Conversation[]; people: Map<number, User>; me: number; active?: string; onOpen?: (href: string) => void }) {
  const { tr, lang, dateTime, num } = useFmt();
  const toast = useToast();
  const topChats = useTopChats(me);
  const draft = useDrafts(me);
  const { items, page, pager, top } = usePaged(onTop(list, topChats), { label: tr("صفحات المحادثات", "Chat pages"), param: onOpen ? null : "chats-page", size: onOpen ? 10 : 20 });
  const [menu, setMenu] = useState<{ key: string; spot: Spot } | null>(null);
  // A finger held on a row: the press that ends it isn't a press.
  const hold = useRef<{ timer?: number; opened: boolean }>({ opened: false });
  // The list scrolls inside its own box, which the hook's "back to the top" (the window) doesn't move: a new page
  // brings the box back to the list's first row here.
  const box = useRef<HTMLUListElement | null>(null);
  const shownPage = useRef(page);
  useEffect(() => {
    if (shownPage.current === page) return;
    shownPage.current = page;
    box.current?.scrollIntoView({ block: "nearest" });
  }, [page]);
  useEffect(() => {
    const held = hold.current;
    return () => window.clearTimeout(held.timer);
  }, []);

  const firstName = (id: number) => {
    const u = people.get(id);
    return u ? (lang === "en" && u.name_en ? u.name_en : u.name).split(" ")[0] : "";
  };
  const change = (work: Promise<unknown>, said?: string) =>
    void work.then(
      () => said && toast(said),
      (e) => toast(errorText(e, tr), "danger"),
    );

  const menuOf = (c: Conversation): MenuItem[] => {
    const pinned = topChats.includes(c.key);
    const items: (MenuItem | false)[] = [
      { key: "tab", label: tr("افتح في لسان جديد", "Open in a new tab"), icon: <ExternalLink size={ICON} />, run: () => window.open(`/chat/${c.key}`, "_blank", "noopener") },
      {
        key: "pin",
        label: pinned ? tr("أنزلها من الأعلى", "Unpin from the top") : tr("ثبّتها في الأعلى", "Pin to the top"),
        icon: pinned ? <PinOff size={ICON} /> : <Pin size={ICON} />,
        run: () => (!pinned && topChats.length >= MOST_ON_TOP ? toast(tr(`يمكن تثبيت ${MOST_ON_TOP} محادثات. أنزل واحدة أولاً.`, `Up to ${MOST_ON_TOP} chats can be pinned. Unpin one first.`), "info") : putOnTop(me, c.key, !pinned)),
      },
      c.unread > 0 && { key: "read", label: tr("اجعلها مقروءة", "Mark as read"), icon: <CheckCheck size={ICON} />, run: () => change(chatApi.markRead(c.key)) },
      isMuted(c)
        ? { key: "mute", label: tr("ألغِ الكتم", "Unmute"), icon: <Bell size={ICON} />, run: () => change(chatApi.mute(c.key, null), tr("أُلغي كتم المحادثة", "Chat unmuted")) }
        : { key: "mute", label: tr("اكتم المحادثة", "Mute the chat"), icon: <BellOff size={ICON} />, run: () => change(chatApi.mute(c.key, "always"), tr("كُتمت المحادثة", "Chat muted")) },
    ];
    return items.filter((x) => !!x);
  };

  return (
    <>
      <ul
        ref={(el) => {
          top(el);
          box.current = el;
        }}
        className="flex flex-col p-1.5"
      >
        {items.map((c) => {
          const title = chatTitle(c, people, me, lang);
          const last = c.last_message;
          const pinned = topChats.includes(c.key);
          const muted = isMuted(c);
          const unsent = c.key === active ? undefined : draft(c.key);
          // Whose words they are: mine, or (among several people) their writer's.
          const writer = !last || c.kind === "broadcast" ? "" : last.author_id === me ? tr("أنت", "You") : c.kind === "direct" ? "" : firstName(last.author_id);
          return (
            <li key={c.key} data-own-menu="">
              <Link
                // Opening a chat keeps the list on its page (the address of the chat would otherwise drop it, back to page 1).
                href={`/chat/${c.key}${page > 1 && !onOpen ? `?chats-page=${page}` : ""}`}
                onClick={(e) => {
                  if (hold.current.opened) {
                    hold.current.opened = false;
                    e.preventDefault();
                    return;
                  }
                  if (!onOpen || e.metaKey || e.ctrlKey || e.shiftKey) return;
                  e.preventDefault();
                  onOpen(`/chat/${c.key}`);
                }}
                onContextMenu={(e) => {
                  e.preventDefault();
                  window.clearTimeout(hold.current.timer);
                  if (hold.current.opened) return;
                  // The keyboard's menu key has no place of its own.
                  setMenu({ key: c.key, spot: e.clientX || e.clientY ? spotAt(e) : spotUnder(e.currentTarget) });
                }}
                onPointerDown={(e) => {
                  hold.current.opened = false;
                  if (e.pointerType !== "touch") return;
                  const spot = spotAt(e);
                  hold.current.timer = window.setTimeout(() => {
                    hold.current.opened = true;
                    navigator.vibrate?.(12);
                    setMenu({ key: c.key, spot });
                  }, HOLD_MS);
                }}
                onPointerMove={(e) => {
                  if (e.pointerType === "touch" && Math.abs(e.movementX) + Math.abs(e.movementY) > 6) window.clearTimeout(hold.current.timer);
                }}
                onPointerUp={() => window.clearTimeout(hold.current.timer)}
                onPointerCancel={() => window.clearTimeout(hold.current.timer)}
                aria-current={c.key === active ? "page" : undefined}
                className="cl-row"
              >
                <ChatFace chat={c} people={people} me={me} />
                <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                  <span className="flex items-center gap-1.5">
                    {(c.kind === "group" || c.kind === "broadcast") &&
                      (c.kind === "group" ? <UsersRound size={14} aria-hidden="true" className="shrink-0 text-muted" /> : <Megaphone size={14} aria-hidden="true" className="shrink-0 text-muted rtl:-scale-x-100" />)}
                    <span dir="auto" className="min-w-0 truncate text-[15px] leading-6 font-semibold">
                      {title}
                    </span>
                    {c.kind === "broadcast" && <span className="sr-only">{tr(" (قناة بث)", " (broadcast channel)")}</span>}
                    {muted && (
                      <span className="shrink-0 text-muted" title={tr("مكتومة", "Muted")}>
                        <BellOff size={13} aria-hidden="true" />
                        <span className="sr-only">{tr("مكتومة", "Muted")}</span>
                      </span>
                    )}
                    {last && (
                      <time dateTime={last.created_at} title={dateTime(last.created_at)} className="ms-auto shrink-0 text-xs text-muted tabular-nums">
                        {listTime(last.created_at, lang)}
                      </time>
                    )}
                  </span>
                  <span className="flex min-h-5 items-center gap-2">
                    {/* The words run their own way, so their beginning always shows, whatever the page's language. */}
                    <span className="flex min-w-0 flex-1 gap-1 text-[13.5px] text-muted">
                      {unsent ? <b className="shrink-0 font-semibold text-text">{tr("مسودّة:", "Draft:")}</b> : writer && <span className="shrink-0 font-medium text-text">{writer}:</span>}
                      <span dir="auto" className="truncate">
                        <EmojiText text={unsent || (last ? messageSummary(last, tr) : tr("لا رسائل بعد", "No messages yet"))} />
                      </span>
                    </span>
                    {c.unread > 0 ? (
                      <span className={cn("cl-count", muted && "is-quiet")}>
                        {num(c.unread)}
                        <span className="sr-only">{tr(" رسائل جديدة", " new messages")}</span>
                      </span>
                    ) : (
                      pinned && (
                        <span className="shrink-0 text-muted" title={tr("مثبّتة في الأعلى", "Pinned to the top")}>
                          <Pin size={14} aria-hidden="true" className="rotate-45" />
                          <span className="sr-only">{tr("مثبّتة في الأعلى", "Pinned to the top")}</span>
                        </span>
                      )
                    )}
                  </span>
                </span>
              </Link>
              {menu?.key === c.key && <ChatMenu spot={menu.spot} label={tr(`خيارات المحادثة: ${title}`, `Chat options: ${title}`)} items={menuOf(c)} onClose={() => setMenu(null)} />}
            </li>
          );
        })}
      </ul>
      {/* Empty (no pager when all fits on one page): no space under the list. */}
      <div className="px-3 pb-3 empty:hidden">{pager}</div>
    </>
  );
}
