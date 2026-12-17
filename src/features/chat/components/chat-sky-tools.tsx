"use client";

import { MessageSquarePlus, Radio, Search, UsersRound } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";
import type { User } from "@/shared/api/types";
import { useFmt } from "@/shared/lib/i18n";
import { cn } from "@/shared/lib/utils";
import { EmojiText } from "@/shared/ui";
import { chatTitle, isMuted } from "../rules";
import type { ChatKind, Conversation } from "../types";
import { messageSummary } from "../voice";

/** How many of the latest chats the panel lists under its tools when nothing is searched. */
const LATEST = 6;

/**
 * The chat tools on a computer, as one glass instrument panel beside the chats' planets (Yasser, 17 December 2026:
 * "make it better, implement it in this new design"): how many chats and how many new messages as a big readout, the
 * three ways to start (each with its name, not a bare icon), a slim search line, the kinds as lit tabs that wrap
 * instead of scrolling, and under them the latest chats with their last message, so the panel's space is used and a
 * chat can be opened without finding its planet. Every row opens its chat (click anywhere).
 */
export function ChatSkyTools({
  list,
  shown,
  filters,
  only,
  onOnly,
  search,
  onSearch,
  onGroup,
  onDirect,
  onBroadcasts,
  people,
  me,
  active,
  empty,
}: {
  list: Conversation[] | undefined;
  shown: Conversation[] | undefined;
  filters: { kind: ChatKind | "all"; label: string }[];
  only: ChatKind | "all";
  onOnly: (k: ChatKind | "all") => void;
  search: string;
  onSearch: (s: string) => void;
  onGroup?: () => void;
  onDirect: () => void;
  onBroadcasts?: () => void;
  people: Map<number, User>;
  me: number;
  active?: string;
  /** What shows when nothing matches, or while loading (the page's own words). */
  empty: ReactNode;
}) {
  const { tr, num, ago, lang } = useFmt();
  const unread = (list ?? []).reduce((n, c) => n + (isMuted(c) ? 0 : c.unread), 0);
  const searching = !!search.trim() || only !== "all";
  const rows = shown ? (searching ? shown : shown.slice(0, LATEST)) : [];

  return (
    <div className="chat-tools flex min-h-0 flex-col">
      <div className="flex items-end justify-between gap-3 px-4 pt-4 pb-3">
        <div className="flex flex-col">
          <span className="gx-kicker">{tr("المحادثات", "Chats")}</span>
          <span className="flex items-baseline gap-2">
            <span className="gx-stat-value num">{list ? num(list.length) : "–"}</span>
            <span className="text-sm text-muted">{tr("محادثة", list?.length === 1 ? "chat" : "chats")}</span>
          </span>
        </div>
        {unread > 0 && (
          <span className="chat-tools-new">
            <span aria-hidden="true" className="chat-tools-dot" />
            {tr(`${num(unread)} جديدة`, `${num(unread)} new`)}
          </span>
        )}
      </div>

      <div className="grid grid-cols-3 gap-1.5 px-3 pb-3">
        {onGroup && (
          <ToolButton onClick={onGroup} icon={<UsersRound size={17} aria-hidden="true" />} label={tr("مجموعة", "Group")} hint={tr("مجموعة جديدة", "New group")} />
        )}
        <ToolButton onClick={onDirect} icon={<MessageSquarePlus size={17} aria-hidden="true" />} label={tr("خاصة", "Private")} hint={tr("محادثة خاصة جديدة", "New private chat")} />
        {onBroadcasts && <ToolButton onClick={onBroadcasts} icon={<Radio size={17} aria-hidden="true" />} label={tr("البث", "Broadcast")} hint={tr("قنوات البث", "Broadcast channels")} />}
      </div>

      {list && list.length > 0 && (
        <>
          <label className="chat-tools-search mx-4">
            <span className="sr-only">{tr("ابحث في المحادثات", "Search the chats")}</span>
            <Search size={15} aria-hidden="true" className="shrink-0 text-faint" />
            <input
              type="search"
              dir="auto"
              value={search}
              onChange={(e) => onSearch(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Escape") onSearch("");
              }}
              placeholder={tr("ابحث باسم أو كلمة", "Search a name or a word")}
              className="h-10 min-w-0 flex-1 bg-transparent text-sm outline-none placeholder:text-faint"
            />
          </label>
          {filters.length > 2 && (
            <div role="group" aria-label={tr("نوع المحادثة", "Kind of chat")} className="gx-tabs mx-3 flex-wrap border-b-0">
              {filters.map((f) => (
                <button key={f.kind} type="button" aria-pressed={only === f.kind} onClick={() => onOnly(f.kind)} className="gx-tab px-2.5 py-2 text-[13px]">
                  {f.label}
                </button>
              ))}
            </div>
          )}
        </>
      )}

      <div className="min-h-0 flex-1 overflow-y-auto px-2 pt-2 pb-2">
        {rows.length > 0 && (
          <>
            <p className="gx-kicker px-2 pb-1">{searching ? tr("النتائج", "Results") : tr("آخر المحادثات", "Latest chats")}</p>
            <ul className="flex flex-col">
              {rows.map((c) => {
                const last = c.last_message;
                const muted = isMuted(c);
                return (
                  <li key={c.key}>
                    <Link href={`/chat/${c.key}`} aria-current={c.key === active ? "page" : undefined} className="chat-tools-row">
                      <span className="flex items-baseline gap-2">
                        <span dir="auto" className={cn("min-w-0 flex-1 truncate text-sm", c.unread && !muted ? "font-semibold text-text" : "font-medium")}>
                          {chatTitle(c, people, me, lang)}
                        </span>
                        {last && <span className="shrink-0 text-[11px] text-faint">{ago(last.created_at)}</span>}
                      </span>
                      <span className="flex items-center gap-2">
                        <span dir="auto" className="min-w-0 flex-1 truncate text-xs text-muted">
                          <EmojiText text={last ? messageSummary(last, tr) : tr("لا رسائل بعد", "No messages yet")} />
                        </span>
                        {c.unread > 0 && (
                          <span className={cn("chat-tools-count num", muted && "is-muted")}>
                            {num(c.unread)}
                            <span className="sr-only">{tr(" رسائل جديدة", " new messages")}</span>
                          </span>
                        )}
                      </span>
                    </Link>
                  </li>
                );
              })}
            </ul>
          </>
        )}
        {empty}
      </div>
    </div>
  );
}

function ToolButton({ onClick, icon, label, hint }: { onClick: () => void; icon: ReactNode; label: string; hint: string }) {
  return (
    <button type="button" onClick={onClick} title={hint} aria-label={hint} className="chat-tools-btn">
      {icon}
      <span aria-hidden="true">{label}</span>
    </button>
  );
}
