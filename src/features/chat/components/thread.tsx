import { ArrowDown } from "lucide-react";
import Link from "next/link";
import { Fragment, useEffect, useLayoutEffect, useRef, useState } from "react";
import type { User } from "@/shared/api/types";
import { withinEditWindow } from "@/shared/lib/edit-window";
import { useFmt } from "@/shared/lib/i18n";
import { usePoll } from "@/shared/lib/poll";
import { isSpecial } from "@/shared/lib/special";
import { useLoad } from "@/shared/lib/use-load";
import { cn } from "@/shared/lib/utils";
import { ErrorBox, errorText, LoadingBlock, Skeleton, useToast } from "@/shared/ui";
import { chatApi } from "../api";
import { nudgeOf } from "../nudge";
import { canWriteInDirect, CHAT_LIMITS, type FileState, firstUnread, sameRun, seenBy, startsDay } from "../rules";
import type { ChatKey, Conversation, Message } from "../types";
import { messageSummary } from "../voice";
import { dayName } from "../when";
import { Composer } from "./composer";
import { ForwardDialog } from "./forward-dialog";
import { DeleteDialog, PinDialog } from "./message-dialogs";
import { MessageItem } from "./message-item";
import { type MessageActions, SelectBar } from "./message-menu";
import { PinNotice } from "./pin-notice";
import { PinsDialog } from "./pins-dialog";
import { PinnedBar, SearchBar } from "./thread-bars";

/** How many messages a chat opens with. */
export const PAGE = 30;
/** How many older ones come in each time you scroll to the top (the client, 22 November 2026: "10 by 10"). */
export const OLDER = 10;
const POLL_MS = 3000;
/** Pages to load at most when a reply points to an older message (30 × 20 = the 600 messages before the shown ones). */
const MAX_JUMP_PAGES = 20;
/** The day stays at the top this long after the list stops moving. */
const DAY_STAYS_MS = 1200;

/**
 * What the box to write tells the list while a message is on its way, so it shows at once as sent (the client,
 * 25 November 2026: "when I send, show it already sent, without waiting").
 */
export interface Outbox {
  /** Show this message now (its id is a temporary negative number). */
  add(m: Message): void;
  /** The server has it: the real one takes the shown one's place, without moving (`temp` null: it wasn't shown early). */
  done(temp: number | null, real: Message): void;
  /** It wasn't sent: take it away (the box gets the text back, with the error); `reply` is what it answered. */
  drop(temp: number, reply?: Message): void;
  /** A message's file is on its way from here, or didn't get through (null: neither). */
  file(id: number, state: FileState | null): void;
  /** This message was deleted here meanwhile. */
  isGone(id: number): boolean;
}

/** Older pages and the newest one together, each message once, oldest first. */
function merge(older: Message[], latest: Message[]) {
  const byId = new Map<number, Message>();
  for (const m of older) byId.set(m.id, m);
  for (const m of latest) byId.set(m.id, m);
  return [...byId.values()].sort((a, b) => a.id - b.id);
}

/**
 * One chat's messages, the oldest at the top and the box to write at the bottom.
 * - It opens with the newest messages only, at the first one not read yet; scrolling to the top loads the older ones, a
 *   page at a time, and the message you were reading stays where it was.
 * - Other people's messages appear by themselves: the chat asks the server for the newest page every few seconds while
 *   it is shown.
 * - A new message brings the list to the bottom when you are already there (or wrote it); while you read older ones it
 *   waits under a round button with how many there are.
 * - Only this list scrolls, never the page around it (sending a message used to move the whole page).
 * - Opening the chat (and every new message while it is open) marks it as read.
 * - Several messages can be chosen, to copy, pass on or delete together; the words of the chat can be searched.
 */
export function Thread({
  chatKey,
  people,
  members,
  me,
  unread = 0,
  can,
  canDeleteAll = false,
  onShowFrom,
  placeholder,
  readOnlyBar,
  posts = false,
  pins,
  search,
}: {
  chatKey: ChatKey;
  people: Map<number, User>;
  members: User[];
  me: User;
  /** How many of the others' messages waited when the chat was opened (later changes are not looked at). */
  unread?: number;
  /** What the server can do here besides (docs/backend.md section 11h). */
  can?: Conversation["can"];
  /** This person manages the group: they may delete any message for everyone. */
  canDeleteAll?: boolean;
  /** Show what a person shared in this chat (their picture in a message). */
  onShowFrom?: (authorId: number) => void;
  /** The writing box's hint (a channel says "Message #general", like Discord). */
  placeholder?: string;
  /**
   * This person reads and reacts only (a broadcast channel they don't post in): this bar takes the writing box's
   * place, and messages can't be answered or edited.
   */
  readOnlyBar?: React.ReactNode;
  /** A broadcast channel: its messages show as posts, like a Telegram channel. */
  posts?: boolean;
  /**
   * Pinned messages (docs/backend.md section 11g), when the server has them: how many, whether this person may pin, and
   * the window with the list, which the chat's header opens too. `onChanged`: the number of pins changed.
   */
  pins?: { count: number; can: boolean; open: boolean; setOpen: (open: boolean) => void; onChanged: () => void };
  /** Searching in the chat, opened by a button in its header or Ctrl+F. */
  search?: { open: boolean; setOpen: (open: boolean) => void };
}) {
  const { tr, lang } = useFmt();
  const toast = useToast();
  const load = useLoad(() => chatApi.messages(chatKey, { limit: PAGE }), [chatKey]);
  usePoll(load.reload, POLL_MS);
  // A special member sees who has seen their messages (docs/backend.md section 11e): asked with the messages.
  const special = isSpecial(me);
  const reads = useLoad(() => (special ? chatApi.reads(chatKey) : Promise.resolve(null)), [chatKey, special]);
  usePoll(reads.reload, POLL_MS, special);
  // A deleted account can't read any more (section 14); in a private chat it is the only reader, so its "seen" stays.
  const readers = chatKey.startsWith("d-") ? reads.data : reads.data?.filter((r) => !people.get(r.user_id)?.deleted_at);
  const [older, setOlder] = useState<Message[]>([]);
  const [noOlder, setNoOlder] = useState(false);
  const [loadingOlder, setLoadingOlder] = useState(false);
  const [replyTo, setReplyTo] = useState<Message>();
  const [flash, setFlash] = useState<number | null>(null);
  // Sent from here: shown at once (pending), then the server's copy until the next refresh brings it (sent).
  const [pending, setPending] = useState<Message[]>([]);
  const [sent, setSent] = useState<Message[]>([]);
  // A sent message keeps the key it was shown with, so it isn't drawn again when the real one arrives.
  const [shownAs, setShownAs] = useState<Record<number, number>>({});
  // The first message not read yet when the chat was opened (null: none). Answering takes its line away.
  const [unreadAtOpen] = useState(unread);
  const [firstNew, setFirstNew] = useState<number | null>();
  // What the box to write knows of a message's file (the others only see how long ago it was written, rules.ts).
  const [fileStates, setFileStates] = useState<Record<number, FileState | null>>({});
  const outbox: Outbox = {
    add: (m) => {
      setPending((list) => [...list, m]);
      setFirstNew(null);
    },
    done: (temp, real) => {
      if (temp !== null) setShownAs((keys) => ({ ...keys, [real.id]: temp }));
      setSent((list) => [...list.filter((m) => m.id !== real.id), real]);
      if (temp !== null) setPending((list) => list.filter((m) => m.id !== temp));
    },
    drop: (temp, reply) => {
      setPending((list) => list.filter((m) => m.id !== temp));
      if (reply) setReplyTo(reply);
    },
    file: (id, state) => setFileStates((all) => ({ ...all, [id]: state })),
    isGone: (id) => gone.includes(id) || !!messages?.find((m) => m.id === id)?.deleted,
  };
  // A message changed here (a reaction, deleted for everyone): shown at once, until the next refresh brings the server's
  // copy. `done`: the server has answered, so the next refresh has it.
  const [patched, setPatched] = useState<Record<number, { m: Message; done: boolean }>>({});
  // Deleted for me: gone from this list at once.
  const [gone, setGone] = useState<number[]>([]);
  const [deleting, setDeleting] = useState<Message[] | null>(null);
  const [pinning, setPinning] = useState<Message | null>(null);
  const [forwarding, setForwarding] = useState<Message[] | null>(null);
  const [editing, setEditing] = useState<Message | null>(null);
  // Choosing messages: their ids, or null when not choosing.
  const [picked, setPicked] = useState<number[] | null>(null);
  // My own message within the hour after sending it: I may edit it, and delete it for everyone (14 December 2026).
  const ownInHour = (m: Message) => m.author_id === me.id && m.id > 0 && !m.deleted && withinEditWindow(m.created_at);
  const mayEdit = (m: Message) => ownInHour(m) && !!m.body && !m.forwarded && !readOnlyBar && !nudgeOf(m);
  const mayDeleteAll = (m: Message) => (canDeleteAll || ownInHour(m)) && !m.deleted;
  const [problem, setProblem] = useState<string>();
  const latest = load.data;
  const [seenLatest, setSeenLatest] = useState(latest);
  if (latest !== seenLatest) {
    setSeenLatest(latest);
    // With older pages above, a row that falls out of the newest page stays: it would be missing in the middle.
    const fell = seenLatest && latest?.length && (older.length || noOlder) ? seenLatest.filter((m) => m.id < latest[0].id && !older.some((o) => o.id === m.id)) : [];
    if (fell.length && fell.length === seenLatest?.length) {
      // None of the old page is in the new one (a tab hidden for long): what lies between isn't known, so older pages
      // are asked for again from the new one.
      setOlder([]);
      setNoOlder(false);
    } else if (fell.length) setOlder(merge(older, fell));
    setPatched((now) => Object.fromEntries(Object.entries(now).filter(([, v]) => !v.done)));
  }
  /** The server's copy of a changed message, put everywhere this list keeps one (older pages aren't refreshed). */
  const put = (m: Message) => {
    setOlder((list) => list.map((x) => (x.id === m.id ? m : x)));
    setSent((list) => list.map((x) => (x.id === m.id ? m : x)));
    setPatched((now) => ({ ...now, [m.id]: { m, done: true } }));
  };
  const react = async (m: Message, emoji: string | null) => {
    // At once: my reaction moves to the new emoji (or goes).
    const rest = (m.reactions ?? []).map((x) => ({ ...x, user_ids: x.user_ids.filter((id) => id !== me.id) })).filter((x) => x.user_ids.length);
    if (emoji) {
      const same = rest.find((x) => x.emoji === emoji);
      if (same) same.user_ids = [...same.user_ids, me.id];
      else rest.push({ emoji, user_ids: [me.id] });
    }
    setPatched((now) => ({ ...now, [m.id]: { m: { ...m, reactions: rest.length ? rest : undefined }, done: false } }));
    setProblem(undefined);
    try {
      put(await chatApi.react(m.id, emoji));
    } catch (e) {
      setPatched((now) => Object.fromEntries(Object.entries(now).filter(([id]) => Number(id) !== m.id)));
      setProblem(errorText(e, tr));
    }
  };
  const hideForMe = async (list: Message[]) => {
    setDeleting(null);
    setPicked(null);
    setGone((ids) => [...ids, ...list.map((m) => m.id)]);
    for (const m of list) {
      try {
        await chatApi.hideMessage(m.id);
      } catch (e) {
        setGone((ids) => ids.filter((id) => id !== m.id));
        setProblem(errorText(e, tr));
      }
    }
  };
  const deleteForAll = async (list: Message[]) => {
    setDeleting(null);
    setPicked(null);
    for (const m of list) {
      try {
        put(await chatApi.deleteMessage(m.id));
      } catch (e) {
        setProblem(errorText(e, tr));
      }
    }
  };
  const setPin = async (m: Message, on: boolean) => {
    setPinning(null);
    setProblem(undefined);
    try {
      put(await (on ? chatApi.pin(m.id) : chatApi.unpin(m.id)));
      load.reload();
      pins?.onChanged();
    } catch (e) {
      setProblem(errorText(e, tr));
    }
  };
  // The server's newest page wins over our own copy of a sent message (it may have its files by then). Both lists keep
  // each message's chat, so another chat opened meanwhile never shows them.
  const here = (m: Message) => m.chat === chatKey;
  const messages = latest
    ? [...merge(older, [...sent.filter(here), ...latest]), ...pending.filter(here)].filter((m) => !gone.includes(m.id)).map((m) => patched[m.id]?.m ?? m)
    : undefined;
  const loaded = messages !== undefined;
  if (messages && firstNew === undefined) setFirstNew(firstUnread(messages, unreadAtOpen, me.id) ?? null);
  const hasOlder = !!latest && !noOlder && (older.length > 0 || latest.length >= PAGE);
  const lastId = messages?.at(-1)?.id;
  // A line about a pin is not a message: the list stays where the reader is.
  // The last thing someone wrote: a pin's line after it isn't a new message, and doesn't hide one.
  const written = messages?.findLast((m) => !m.notice);
  const lastWritten = written?.id;
  const calledMe = !!written && written.author_id !== me.id && written.mentions.includes(me.id);
  const lastMine = messages?.at(-1)?.author_id === me.id && !messages?.at(-1)?.notice;
  const hasList = !!messages?.length;

  const box = useRef<HTMLDivElement>(null);
  const list = useRef<HTMLOListElement>(null);
  const dayNow = useRef<HTMLDivElement>(null);
  const dayGoes = useRef<number | undefined>(undefined);
  const atBottom = useRef(true);
  const shownFor = useRef<string | null>(null);
  const seenLast = useRef<number | undefined>(undefined);
  // Where the reader was before older messages were added on top: put back after they are drawn.
  const keepPlace = useRef<{ height: number; top: number } | null>(null);
  const [unseen, setUnseen] = useState(0);
  // Scrolled up from the last message: the round button that goes back to it shows.
  const [away, setAway] = useState(false);
  // New messages below that call me by name, the first one first.
  const [calls, setCalls] = useState<number[]>([]);

  const scrollToBottom = () => {
    const el = box.current;
    if (!el) return;
    el.scrollTo({ top: el.scrollHeight, behavior: "smooth" });
    atBottom.current = true;
    setUnseen(0);
    setCalls([]);
  };

  // Another chat, or a new message: go to the bottom (when you are there, or it is yours) and mark it read. A chat with
  // new messages opens at the first of them.
  const newHere = messages?.filter((m) => firstNew && m.id >= firstNew && m.author_id !== me.id && m.mentions.includes(me.id)).map((m) => m.id);
  const opening = useRef({ unread: unreadAtOpen, calls: newHere });
  useEffect(() => {
    opening.current.calls = newHere;
  });
  useEffect(() => {
    if (!loaded) return;
    const fresh = shownFor.current !== chatKey;
    const before = seenLast.current;
    shownFor.current = chatKey;
    seenLast.current = lastWritten;
    const el = box.current;
    const line = fresh ? el?.querySelector<HTMLElement>("[data-new-line]") : null;
    if (el && line && el.scrollHeight - line.offsetTop > el.clientHeight) {
      el.scrollTop = line.offsetTop - 44;
      atBottom.current = false;
      setAway(true);
      setUnseen(opening.current.unread);
      setCalls(opening.current.calls ?? []);
    } else if (fresh || atBottom.current || lastMine) {
      if (el) el.scrollTop = el.scrollHeight;
      atBottom.current = true;
      setUnseen(0);
    } else if (lastWritten !== before) {
      setUnseen((n) => n + 1);
      if (calledMe && lastWritten) setCalls((ids) => [...ids, lastWritten]);
    }
    chatApi.markRead(chatKey).catch(() => {});
  }, [chatKey, lastId, lastWritten, loaded, lastMine, calledMe]);

  // Pictures and voice messages get their height a moment later, and the room shrinks when a phone's keyboard comes up:
  // stay at the bottom if that is where you were.
  useEffect(() => {
    const el = box.current;
    const ol = list.current;
    if (!el || !ol || typeof ResizeObserver === "undefined") return;
    const watch = new ResizeObserver(() => {
      if (atBottom.current && !keepPlace.current) el.scrollTop = el.scrollHeight;
    });
    watch.observe(ol);
    watch.observe(el);
    return () => watch.disconnect();
    // The list exists once there is a first message.
  }, [hasList]);
  useEffect(() => () => window.clearTimeout(dayGoes.current), []);

  // Older messages were added above: keep the one you were reading in the same place.
  useLayoutEffect(() => {
    const el = box.current;
    const place = keepPlace.current;
    if (!el || !place) return;
    el.scrollTop = el.scrollHeight - place.height + place.top;
    keepPlace.current = null;
  }, [older]);

  /** The day being read, at the top while the list moves. Written on the page itself, so scrolling draws nothing again. */
  const tellDay = (el: HTMLElement) => {
    const pill = dayNow.current;
    if (!pill) return;
    let now: HTMLElement | undefined;
    let next: HTMLElement | undefined;
    for (const d of list.current?.querySelectorAll<HTMLElement>(":scope > [data-day]") ?? []) {
      if (d.offsetTop <= el.scrollTop + 4) now = d;
      else {
        next = d;
        break;
      }
    }
    // Not over the day's own line, nor over the next one coming up.
    const clear = !!now && now.offsetTop + 8 < el.scrollTop && (!next || next.offsetTop - el.scrollTop > 40);
    if (clear) pill.firstElementChild!.textContent = now!.dataset.day!;
    pill.toggleAttribute("data-on", clear);
    window.clearTimeout(dayGoes.current);
    dayGoes.current = window.setTimeout(() => pill.removeAttribute("data-on"), DAY_STAYS_MS);
  };

  /** One more page of older messages. Resolves with what came (an empty list when there are no more). */
  const loadOlder = async (): Promise<Message[]> => {
    const first = messages?.[0];
    if (!first || loadingOlder) return [];
    setLoadingOlder(true);
    try {
      const page = await chatApi.messages(chatKey, { before: first.id, limit: OLDER });
      if (page.length < OLDER) setNoOlder(true);
      if (page.length) {
        const el = box.current;
        if (el) keepPlace.current = { height: el.scrollHeight, top: el.scrollTop };
        setOlder((o) => [...page, ...o]);
      }
      return page;
    } catch {
      return [];
    } finally {
      setLoadingOlder(false);
    }
  };

  /** Show a message (a reply's original): load older pages until it is there, then bring it into view and light it. */
  const jumpTo = async (id: number) => {
    let have = messages?.some((m) => m.id === id);
    let oldest = messages?.[0]?.id;
    // Past its place without finding it: it was deleted for me.
    for (let i = 0; !have && oldest && oldest > id && i < MAX_JUMP_PAGES; i++) {
      let page: Message[];
      try {
        page = await chatApi.messages(chatKey, { before: oldest, limit: PAGE });
      } catch (e) {
        return setProblem(errorText(e, tr));
      }
      if (!page.length) break;
      if (page.length < PAGE) setNoOlder(true);
      setOlder((o) => [...page, ...o]);
      oldest = page[0].id;
      have = page.some((m) => m.id === id);
    }
    if (!have) return setProblem(tr("تعذّر الوصول إلى هذه الرسالة.", "Couldn't reach this message."));
    setFlash(id);
    // After the older messages are drawn: scroll only the list, so the page itself never moves.
    requestAnimationFrame(() => {
      const el = box.current;
      const target = el?.querySelector<HTMLElement>(`#msg-${id}`);
      if (!el || !target) return;
      atBottom.current = false;
      el.scrollTo({ top: target.offsetTop - el.clientHeight / 3, behavior: "smooth" });
    });
    setTimeout(() => setFlash((f) => (f === id ? null : f)), 2200);
  };

  const byId = new Map(messages?.map((m) => [m.id, m]));
  // A private chat with the CEO: you answer only once the CEO has written there (otherwise you send a request). Older
  // pages not loaded yet count as written: the other person can't write before the CEO, so any message means the CEO did.
  const other = members.find((u) => u.id !== me.id);
  const readOnly = !!other && members.length === 2 && chatKey.startsWith("d-") && !hasOlder && !canWriteInDirect(me, other, !!messages?.some((m) => m.author_id === other.id));
  const nameOf = (id: number) => {
    const u = people.get(id);
    return u ? (lang === "en" && u.name_en ? u.name_en : u.name) : "-";
  };

  // What can be answered here, for the keys of the writing box.
  const answerable = messages?.filter((m) => !m.notice && !m.deleted && m.id > 0) ?? [];
  /** Answer the message before the one being answered (from the last one up), or the one after it. */
  const stepReply = (by: -1 | 1) => {
    const at = replyTo ? answerable.findIndex((m) => m.id === replyTo.id) : answerable.length;
    const next = answerable[at + by];
    setReplyTo(next);
    if (next) void jumpTo(next.id);
  };
  const startReply = (m: Message) => {
    setEditing(null);
    setReplyTo(m);
  };
  const startEdit = (m: Message) => {
    setReplyTo(undefined);
    setEditing(m);
  };
  const chosen = picked && messages ? messages.filter((m) => picked.includes(m.id)) : [];
  const copyChosen = () => {
    const writers = new Set(chosen.map((m) => m.author_id)).size;
    const text = chosen.map((m) => (writers > 1 ? `${nameOf(m.author_id)}: ${messageSummary(m, tr)}` : messageSummary(m, tr))).join("\n");
    navigator.clipboard?.writeText(text).then(
      () => toast(tr("نُسخت الرسائل المحدّدة", "Selected messages copied")),
      () => {},
    );
    setPicked(null);
  };
  /** What this person may do with a message, as its menu shows it (one on its way: nothing yet). */
  const actionsOf = (m: Message): MessageActions =>
    m.id < 0
      ? {}
      : {
          reply: readOnlyBar || readOnly ? undefined : startReply,
          react,
          edit: mayEdit(m) ? startEdit : undefined,
          pin: pins?.can ? (x) => (x.pinned ? void setPin(x, false) : setPinning(x)) : undefined,
          forward: can?.includes("forward") ? (x) => setForwarding([x]) : undefined,
          select: (x) => setPicked([x.id]),
          remove: (x) => setDeleting([x]),
        };

  return (
    // Keys that work wherever the cursor is in the chat; the boxes and buttons in it are the real controls.
    // eslint-disable-next-line jsx-a11y/no-static-element-interactions
    <div
      className="relative flex min-h-0 flex-1 flex-col"
      onKeyDown={(e) => {
        if (search && (e.ctrlKey || e.metaKey) && !e.shiftKey && !e.altKey && e.code === "KeyF" && !search.open) {
          e.preventDefault();
          search.setOpen(true);
        } else if (e.key === "Escape" && picked && !e.defaultPrevented) {
          e.preventDefault();
          setPicked(null);
        }
      }}
    >
      {search?.open ? (
        <SearchBar chatKey={chatKey} onJump={jumpTo} onClose={() => search.setOpen(false)} />
      ) : (
        !!pins?.count && <PinnedBar chatKey={chatKey} count={pins.count} people={people} onJump={jumpTo} onList={() => pins.setOpen(true)} />
      )}
      <div className="cm-room flex min-h-0 flex-1 flex-col">
        <div ref={dayNow} aria-hidden="true" className="cm-day-now">
          <span className="cm-pill" />
        </div>
        <div
          ref={box}
          onScroll={(e) => {
            const el = e.currentTarget;
            const below = el.scrollHeight - el.scrollTop - el.clientHeight;
            atBottom.current = below < 120;
            if (away !== below > 240) setAway(below > 240);
            if (atBottom.current && unseen) setUnseen(0);
            if (atBottom.current && calls.length) setCalls([]);
            // Near the top: the next 10 older messages come in.
            if (el.scrollTop < 160 && hasOlder && !loadingOlder) void loadOlder();
            tellDay(el);
          }}
          className="relative flex min-h-0 flex-1 flex-col overflow-y-auto overscroll-contain *:shrink-0"
        >
          {load.state.status === "loading" && (
            <LoadingBlock className="mt-auto flex flex-col gap-2 p-4">
              {["w-52", "w-72 self-end", "w-64", "w-44 self-end"].map((w) => (
                <Skeleton key={w} className={cn("h-11 max-w-[75%] rounded-2xl", w)} />
              ))}
            </LoadingBlock>
          )}
          {load.state.status === "error" && <ErrorBox error={load.state.error} onRetry={load.reload} backHref="/chat" />}
          {messages && messages.length === 0 && (
            <p className="cm-pill m-auto max-w-72 px-4! py-2!">{readOnlyBar ? tr("لم يُنشر شيء هنا بعد.", "Nothing has been posted here yet.") : tr("لا رسائل بعد. ابدأ المحادثة.", "No messages yet. Start the conversation.")}</p>
          )}
          {hasOlder && (
            // Loads by itself near the top; the button is there for the keyboard and when the list is short.
            <div className="flex justify-center pt-3">
              <button type="button" onClick={() => void loadOlder()} disabled={loadingOlder} className="cm-pill hover:underline disabled:opacity-60">
                {loadingOlder ? tr("جارٍ تحميل الرسائل الأقدم…", "Loading older messages…") : tr("اعرض الرسائل الأقدم", "Show older messages")}
              </button>
            </div>
          )}
          {messages && messages.length > 0 && (
            // A short chat stands on the writing box, not at the top of an empty room.
            <ol ref={list} aria-label={tr("الرسائل", "Messages")} className="cm-list mt-auto">
              {messages.map((m, i) => {
                const before = messages[i - 1];
                const after = messages[i + 1];
                const newDay = startsDay(before, m);
                const joins = (a: Message | undefined, b: Message | undefined) => !!a && !!b && !a.notice && !b.notice && sameRun(a, b) && !startsDay(a, b) && b.id !== firstNew;
                return (
                  <Fragment key={shownAs[m.id] ?? m.id}>
                    {newDay && (
                      <li data-day={dayName(m.created_at, lang)} className="cm-line">
                        <time dateTime={m.created_at.slice(0, 10)} className="cm-pill">
                          {dayName(m.created_at, lang)}
                        </time>
                      </li>
                    )}
                    {firstNew === m.id && (
                      <li data-new-line="" className="cm-line is-new">
                        <p>{tr("رسائل غير مقروءة", "Unread messages")}</p>
                      </li>
                    )}
                    {m.notice ? (
                      <PinNotice m={m} people={people} onJump={jumpTo} onShowPins={pins && (() => pins.setOpen(true))} />
                    ) : (
                      <MessageItem
                        m={m}
                        replied={m.reply_to ? byId.get(m.reply_to) : undefined}
                        people={people}
                        me={me.id}
                        act={actionsOf(m)}
                        post={posts}
                        grouped={joins(before, m)}
                        last={!joins(m, after)}
                        names={!chatKey.startsWith("d-")}
                        flash={flash === m.id}
                        file={fileStates[m.id] ?? undefined}
                        seen={readers && m.author_id === me.id && m.id > 0 && !m.deleted ? seenBy(readers, m.id) : undefined}
                        checked={picked && m.id > 0 ? picked.includes(m.id) : undefined}
                        onCheck={() => setPicked((ids) => (ids?.includes(m.id) ? ids.filter((id) => id !== m.id) : [...(ids ?? []), m.id]))}
                        onJump={jumpTo}
                        onShowFrom={onShowFrom}
                      />
                    )}
                  </Fragment>
                );
              })}
            </ol>
          )}
        </div>
        {(away || unseen > 0) && (
          <div className="cm-jumps">
            {calls.length > 0 && (
              <button
                type="button"
                onClick={() => {
                  void jumpTo(calls[0]);
                  setCalls((ids) => ids.slice(1));
                }}
                aria-label={tr(`رسائل تذكرك: ${calls.length}`, `${calls.length} messages mention you`)}
                title={tr("رسالة تذكرك", "A message that mentions you")}
              >
                <span aria-hidden="true" className="text-lg font-semibold">
                  @
                </span>
                <b aria-hidden="true">{calls.length}</b>
              </button>
            )}
            <button
              type="button"
              onClick={scrollToBottom}
              aria-label={unseen === 1 ? tr("رسالة جديدة", "1 new message") : unseen ? tr(`رسائل جديدة: ${unseen}`, `${unseen} new messages`) : tr("إلى آخر الرسائل", "To the last message")}
              title={tr("إلى آخر الرسائل", "To the last message")}
            >
              <ArrowDown size={20} aria-hidden="true" />
              {unseen > 0 && <b aria-hidden="true">{unseen}</b>}
            </button>
          </div>
        )}
      </div>
      {problem && (
        <p role="alert" className="flex items-center justify-between gap-2 border-t border-line bg-danger/5 px-4 py-2 text-xs text-danger">
          {problem}
          <button type="button" onClick={() => setProblem(undefined)} className="font-medium underline">
            {tr("حسناً", "OK")}
          </button>
        </p>
      )}
      {deleting && <DeleteDialog list={deleting} forAll={deleting.every(mayDeleteAll)} onClose={() => setDeleting(null)} onHide={() => void hideForMe(deleting)} onDelete={() => void deleteForAll(deleting)} />}
      {pinning && <PinDialog m={pinning} people={people} onClose={() => setPinning(null)} onPin={() => void setPin(pinning, true)} />}
      {forwarding && (
        <ForwardDialog
          list={forwarding}
          people={people}
          me={me}
          onClose={() => setForwarding(null)}
          onDone={() => {
            setForwarding(null);
            setPicked(null);
            load.reload();
          }}
        />
      )}
      {pins?.open && (
        <PinsDialog
          chatKey={chatKey}
          people={people}
          canPin={pins.can}
          onClose={() => pins.setOpen(false)}
          onJump={(id) => {
            pins.setOpen(false);
            void jumpTo(id);
          }}
          onUnpinned={(m) => {
            put(m);
            pins.onChanged();
          }}
        />
      )}
      {picked && (
        <SelectBar
          count={chosen.length}
          onCancel={() => setPicked(null)}
          onCopy={copyChosen}
          onForward={can?.includes("forward") && chosen.length <= CHAT_LIMITS.forward && chosen.every((m) => !m.deleted) ? () => setForwarding(chosen) : undefined}
          onDelete={() => setDeleting(chosen)}
        />
      )}
      {/* Behind the bar of the chosen messages the box stays as it was, with what is written in it. */}
      <div className={cn("contents", picked && "[&>*]:hidden")}>
        {readOnlyBar ??
          (readOnly ? (
            <p className="border-t border-line bg-card-2 px-4 py-3 text-sm text-muted">
              {tr("لا يُراسَل المدير التنفيذي مباشرةً. ", "You don't message the CEO directly. ")}
              <Link href="/requests" className="font-medium text-accent-ink underline">
                {tr("أرسل طلباً بدلاً من ذلك", "Send a request instead")}
              </Link>
            </p>
          ) : (
            <Composer
              chatKey={chatKey}
              members={members}
              me={me}
              outbox={outbox}
              replyTo={replyTo}
              replyName={replyTo && nameOf(replyTo.author_id)}
              onCancelReply={() => setReplyTo(undefined)}
              editing={editing ?? undefined}
              onEdit={async (body) => {
                put(await chatApi.editMessage(editing!.id, body));
                setEditing(null);
              }}
              onCancelEdit={() => setEditing(null)}
              onEditLast={() => {
                const mine = answerable.findLast((m) => m.author_id === me.id);
                if (mine && mayEdit(mine)) startEdit(mine);
              }}
              onStepReply={stepReply}
              placeholder={placeholder}
            />
          ))}
      </div>
    </div>
  );
}
