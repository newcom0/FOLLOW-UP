"use client";

import { Pin, Search, Settings } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import type { User } from "@/shared/api/types";
import { useFmt } from "@/shared/lib/i18n";
import { IconButton } from "@/shared/ui";
import { canDeleteForEveryone, canPinMessages, canPostInBroadcast, chatTitle, serverCan } from "../rules";
import type { Conversation, Server } from "../types";
import { BroadcastActions, BroadcastReadOnlyBar } from "./broadcasts/broadcast-bar";
import { ChatFace } from "./chat-face";
import { ChatInfo } from "./chat-info";
import { ChatStatus, KIND } from "./chat-status";
import { ServerEmojiProvider } from "./custom-emoji";
import { GroupActions } from "./group-actions";
import { MuteButton } from "./mute-button";
import { PersonCardProvider } from "./person-card";
import { ChannelDialog } from "./servers/channel-dialog";
import { rememberChannel } from "./servers/server-rail";
import { Thread } from "./thread";

const nothing = () => {};

/**
 * One whole conversation in a window that already says its name (the Nodes map): who is in it, its tools (pins, mute,
 * manage, leave) on one line, then the same messages and writing box as the chat page (thread.tsx). It fills the window,
 * and on a phone the writing box stands on the keyboard. Give it `key={chat.key}`. Whatever it saves loads the lists
 * again by itself (shared/lib/live.ts).
 */
export function ConversationPane({ chat, server, people, me }: { chat: Conversation; /** The server its channel is in. */ server?: Server; people: Map<number, User>; me: User }) {
  const { tr, lang, num } = useFmt();
  const [info, setInfo] = useState<{ tab?: "members" | "media"; from?: number } | null>(null);
  const [pinsOpen, setPinsOpen] = useState(false);
  const [searching, setSearching] = useState(false);
  const [editing, setEditing] = useState(false);
  const channel = server?.channels.find((c) => c.key === chat.key);
  const title = chatTitle(chat, people, me.id, lang);
  const users = [...people.values()];
  const members = chat.member_ids.flatMap((id) => people.get(id) ?? []);
  const kind = tr(...KIND[chat.kind]);

  const serverId = server?.id;
  useEffect(() => {
    if (serverId) rememberChannel(serverId, chat.key);
  }, [serverId, chat.key]);

  return (
    // overflow-hidden: the emoji panel fits itself to this box (emoji-picker.tsx).
    <KeyboardRoom className="flex min-h-0 flex-1 flex-col overflow-hidden">
      {/* Away while a phone's keyboard is up: the messages need the little room left. */}
      <div className="flex min-h-12 items-center gap-0.5 border-b border-line ps-3 pe-2 pb-1.5 in-data-typing:hidden">
        <button
          type="button"
          onClick={() => setInfo({})}
          aria-label={tr(`معلومات المحادثة وأعضاؤها: ${title}`, `About this chat and its members: ${title}`)}
          className="me-auto flex min-h-10 min-w-0 items-center gap-2 rounded-full px-2 text-start text-[13px] text-muted transition-colors hover:bg-chip hover:text-text"
        >
          <ChatFace chat={chat} people={people} me={me.id} className="size-9" />
          <span className="min-w-0 truncate">{channel?.topic ? <bdi>{channel.topic}</bdi> : <ChatStatus chat={chat} people={people} me={me.id} />}</span>
        </button>
        {chat.can?.includes("search") && (
          <IconButton label={tr("ابحث في المحادثة", "Search in the chat")} aria-pressed={searching} onClick={() => setSearching(!searching)} className="bg-transparent">
            <Search size={18} aria-hidden="true" />
          </IconButton>
        )}
        {/* Only when the server can pin: it then sends the number, 0 included. */}
        {chat.pins !== undefined && (
          <IconButton label={chat.pins ? tr(`الرسائل المثبّتة: ${num(chat.pins)}`, `Pinned messages: ${chat.pins}`) : tr("الرسائل المثبّتة", "Pinned messages")} onClick={() => setPinsOpen(true)} className="bg-transparent">
            <Pin size={18} aria-hidden="true" />
          </IconButton>
        )}
        <MuteButton chat={chat} onChanged={nothing} />
        {chat.kind === "group" && <GroupActions group={chat} people={users} me={me} />}
        {chat.kind === "broadcast" && <BroadcastActions channel={chat} me={me} people={people} onChanged={nothing} />}
        {channel && server && serverCan(server, "manage_channels") && (
          <IconButton label={tr(`إعدادات #${channel.name}`, `#${channel.name} settings`)} onClick={() => setEditing(true)} className="bg-transparent">
            <Settings size={18} aria-hidden="true" />
          </IconButton>
        )}
      </div>

      <PersonCardProvider direct={chat.kind === "direct"} onShowFrom={(id) => setInfo({ tab: "media", from: id })}>
        <ServerEmojiProvider server={server}>
          <Thread
            chatKey={chat.key}
            people={people}
            members={members}
            me={me}
            unread={chat.unread}
            can={chat.can}
            search={chat.can?.includes("search") ? { open: searching, setOpen: setSearching } : undefined}
            canDeleteAll={server ? serverCan(server, "manage_messages") : canDeleteForEveryone(me, chat)}
            onShowFrom={(id) => setInfo({ tab: "media", from: id })}
            placeholder={channel ? tr(`اكتب في #${channel.name}`, `Message #${channel.name}`) : chat.kind === "broadcast" ? tr(`انشر في ${title}`, `Post in ${title}`) : undefined}
            posts={chat.kind === "broadcast"}
            pins={
              chat.pins === undefined
                ? undefined
                : { count: chat.pins, can: server ? serverCan(server, "manage_messages") : canPinMessages(me, chat), open: pinsOpen, setOpen: setPinsOpen, onChanged: nothing }
            }
            readOnlyBar={chat.kind === "broadcast" && !canPostInBroadcast(me, chat) ? <BroadcastReadOnlyBar channel={chat} onChanged={nothing} /> : undefined}
          />
        </ServerEmojiProvider>
      </PersonCardProvider>

      {info && <ChatInfo start={info} onClose={() => setInfo(null)} chat={chat} title={title} kindLabel={kind} people={people} me={me} />}
      {server && channel && <ChannelDialog open={editing} onClose={() => setEditing(false)} server={server} channel={channel} people={people} onSaved={nothing} />}
    </KeyboardRoom>
  );
}

/** Keeps what is at the bottom of a phone's window above the keyboard: the browser lays the keyboard over the page. */
function KeyboardRoom({ className, children }: { className: string; children: React.ReactNode }) {
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const seen = window.visualViewport;
    if (!seen) return;
    const window_ = box.current?.closest("[data-map-window]");
    const put = () => {
      const el = box.current;
      if (!el) return;
      // Zoomed in with two fingers is not a keyboard.
      const covered = seen.scale > 1.05 ? 0 : window.innerHeight - seen.height - seen.offsetTop;
      el.style.paddingBlockEnd = covered > 80 ? `${Math.round(covered)}px` : "";
      el.toggleAttribute("data-typing", covered > 80);
      // The window it is in on the map takes the whole height then (app/nodes.css).
      el.closest("[data-map-window]")?.toggleAttribute("data-keys", covered > 80);
    };
    put();
    seen.addEventListener("resize", put);
    seen.addEventListener("scroll", put);
    return () => {
      seen.removeEventListener("resize", put);
      seen.removeEventListener("scroll", put);
      window_?.removeAttribute("data-keys");
    };
  }, []);
  return (
    <div ref={box} className={className}>
      {children}
    </div>
  );
}
