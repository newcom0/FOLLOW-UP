import { ArrowDown } from "lucide-react";
import Link from "next/link";
import { Fragment, useEffect, useLayoutEffect, useRef, useState } from "react";
import type { User } from "@/shared/api/types";
import { cn } from "@/shared/lib/utils";
import { useFmt } from "@/shared/lib/i18n";
import { isSpecial } from "@/shared/lib/special";
import { usePoll } from "@/shared/lib/poll";
import { useLoad } from "@/shared/lib/use-load";
import { Button, Dialog, ErrorBox, errorText, Field, LoadingBlock, Skeleton, Textarea } from "@/shared/ui";
import { editMinutesLeft, withinEditWindow } from "@/shared/lib/edit-window";
import { chatApi } from "../api";
import type { ChatKey, Message } from "../types";
import { CHAT_LIMITS, canWriteInDirect, localDay, sameRun, seenBy, startsDay, timeBreak } from "../rules";
import { Composer } from "./composer";
import { MessageItem } from "./message-item";
import { PinNotice } from "./pin-notice";
import { PinsDialog } from "./pins-dialog";
import { messageSummary } from "../voice";

/** How many messages a chat opens with. */
export const PAGE = 30;
/** How many older ones come in each time you scroll to the top (the client, 22 November 2026: "10 by 10"). */
export const OLDER = 10;
const POLL_MS = 3000;
/** Pages to load at most when a reply points to an older message (30 × 20 = the 600 messages before the shown ones). */
const MAX_JUMP_PAGES = 20;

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
 * - It opens with the newest messages only; scrolling to the top loads the older ones, a page at a time, and the
 *   message you were reading stays where it was.
 * - Other people's messages appear by themselves: the chat asks the server for the newest page every few seconds while
 *   it is shown.
 * - A new message brings the list to the bottom when you are already there (or wrote it); while you read older ones it
 *   waits under a "new messages" button.
 * - Only this list scrolls, never the page around it (sending a message used to move the whole page).
 * - Opening the chat (and every new message while it is open) marks it as read.
 */
export function Thread({
  chatKey,
  people,
  members,
  me,
  canDeleteAll = false,
  onShowFrom,
  placeholder,
  readOnlyBar,
  posts = false,
  pins,
  keepDraft,
}: {
  chatKey: ChatKey;
  people: Map<number, User>;
  members: User[];
  me: User;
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
  /** A broadcast channel: its messages show as posts, like a Telegram channel, with a date above each day's first. */
  posts?: boolean;
  /**
   * Pinned messages (docs/backend.md section 11g), when the server has them: whether this person may pin, and the window
   * with the list, which the chat's header opens too. `onChanged`: the number of pins changed.
   */
  pins?: { can: boolean; open: boolean; setOpen: (open: boolean) => void; onChanged: () => void };
  /** Text not sent yet stays when the chat is closed and opened again (a window on the Nodes map). */
  keepDraft?: boolean;
}) {
  const { tr, lang, day, dateTime } = useFmt();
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
  const outbox: Outbox = {
    add: (m) => setPending((list) => [...list, m]),
    done: (temp, real) => {
      if (temp !== null) setShownAs((keys) => ({ ...keys, [real.id]: temp }));
      setSent((list) => [...list.filter((m) => m.id !== real.id), real]);
      if (temp !== null) setPending((list) => list.filter((m) => m.id !== temp));
    },
    drop: (temp, reply) => {
      setPending((list) => list.filter((m) => m.id !== temp));
      if (reply) setReplyTo(reply);
    },
  };
  // A message changed here (a reaction, deleted for everyone): shown at once, until the next refresh brings the server's
  // copy. `done`: the server has answered, so the next refresh has it.
  const [patched, setPatched] = useState<Record<number, { m: Message; done: boolean }>>({});
  // Deleted for me: gone from this list at once.
  const [gone, setGone] = useState<number[]>([]);
  const [deleting, setDeleting] = useState<Message | null>(null);
  const [editing, setEditing] = useState<{ m: Message; text: string; error?: string } | null>(null);
  // My own message within the hour after sending it: I may edit it, and delete it for everyone (14 December 2026).
  const ownInHour = (m: Message) => m.author_id === me.id && m.id > 0 && !m.deleted && withinEditWindow(m.created_at);
  const mayDeleteAll = (m: Message) => canDeleteAll || ownInHour(m);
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
  const hideForMe = async (m: Message) => {
    setDeleting(null);
    setGone((list) => [...list, m.id]);
    try {
      await chatApi.hideMessage(m.id);
    } catch (e) {
      setGone((list) => list.filter((id) => id !== m.id));
      setProblem(errorText(e, tr));
    }
  };
  const saveEdit = async () => {
    if (!editing) return;
    if (!editing.text.trim()) return setEditing({ ...editing, error: tr("اكتب نص الرسالة.", "Write the message.") });
    try {
      put(await chatApi.editMessage(editing.m.id, editing.text));
      setEditing(null);
    } catch (e) {
      setEditing({ ...editing, error: errorText(e, tr) });
    }
  };
  const deleteForAll = async (m: Message) => {
    setDeleting(null);
    try {
      put(await chatApi.deleteMessage(m.id));
    } catch (e) {
      setProblem(errorText(e, tr));
    }
  };
  // Pinning asks first (everyone in the chat sees a line about it); unpinning is quiet and easy to undo, so it doesn't.
  const [pinning, setPinning] = useState<Message | null>(null);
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
  const hasOlder = !!latest && !noOlder && (older.length > 0 || latest.length >= PAGE);
  const lastId = messages?.at(-1)?.id;
  // A line about a pin is not a message: the list stays where the reader is.
  // The last thing someone wrote: a pin's line after it isn't a new message, and doesn't hide one.
  const lastWritten = messages?.findLast((m) => !m.notice)?.id;
  const lastNotice = !!messages?.at(-1)?.notice;
  const lastMine = messages?.at(-1)?.author_id === me.id && !lastNotice;
  const hasList = !!messages?.length;

  const box = useRef<HTMLDivElement>(null);
  const list = useRef<HTMLOListElement>(null);
  const atBottom = useRef(true);
  const shownFor = useRef<string | null>(null);
  const seenLast = useRef<number | undefined>(undefined);
  // Where the reader was before older messages were added on top: put back after they are drawn.
  const keepPlace = useRef<{ height: number; top: number } | null>(null);
  const [unseen, setUnseen] = useState(0);

  const scrollToBottom = (smooth = false) => {
    const el = box.current;
    if (!el) return;
    el.scrollTo({ top: el.scrollHeight, behavior: smooth ? "smooth" : "auto" });
    atBottom.current = true;
    setUnseen(0);
  };

  // Another chat, or a new message: go to the bottom (when you are there, or it is yours) and mark it read.
  useEffect(() => {
    if (!loaded) return;
    const fresh = shownFor.current !== chatKey;
    const before = seenLast.current;
    shownFor.current = chatKey;
    seenLast.current = lastWritten;
    if (fresh || atBottom.current || lastMine) {
      const el = box.current;
      if (el) el.scrollTop = el.scrollHeight;
      atBottom.current = true;
      setUnseen(0);
    } else if (lastWritten !== before) {
      setUnseen((n) => n + 1);
    }
    chatApi.markRead(chatKey).catch(() => {});
  }, [chatKey, lastId, lastWritten, loaded, lastMine]);

  // Pictures and voice messages get their height a moment later: stay at the bottom if that is where you were.
  useEffect(() => {
    const el = box.current;
    const ol = list.current;
    if (!el || !ol || typeof ResizeObserver === "undefined") return;
    const watch = new ResizeObserver(() => {
      if (atBottom.current && !keepPlace.current) el.scrollTop = el.scrollHeight;
    });
    watch.observe(ol);
    // In a window of the map the room itself shrinks, when a phone's keyboard comes up.
    if (keepDraft) watch.observe(el);
    return () => watch.disconnect();
    // The list exists once there is a first message.
  }, [hasList, keepDraft]);

  // Older messages were added above: keep the one you were reading in the same place.
  useLayoutEffect(() => {
    const el = box.current;
    const place = keepPlace.current;
    if (!el || !place) return;
    el.scrollTop = el.scrollHeight - place.height + place.top;
    keepPlace.current = null;
  }, [older]);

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

  return (
    <div className="relative flex min-h-0 flex-1 flex-col">
      <div
        ref={box}
        onScroll={(e) => {
          const el = e.currentTarget;
          atBottom.current = el.scrollHeight - el.scrollTop - el.clientHeight < 120;
          if (atBottom.current && unseen) setUnseen(0);
          // Near the top: the next 10 older messages come in.
          if (el.scrollTop < 160 && hasOlder && !loadingOlder) void loadOlder();
        }}
        className={cn("relative min-h-0 flex-1 overflow-y-auto overscroll-contain", posts ? "channel-wall py-2" : "px-2 py-3")}
      >
        {load.state.status === "loading" && (
          <LoadingBlock className="flex flex-col gap-3 p-2">
            {[0, 1, 2].map((i) => (
              <Skeleton key={i} className="h-14 rounded-lg" />
            ))}
          </LoadingBlock>
        )}
        {load.state.status === "error" && <ErrorBox error={load.state.error} onRetry={load.reload} backHref="/chat" />}
        {messages && messages.length === 0 && (
          <p className="p-6 text-center text-sm text-muted">{readOnlyBar ? tr("لم يُنشر شيء هنا بعد.", "Nothing has been posted here yet.") : tr("لا رسائل بعد. ابدأ المحادثة.", "No messages yet. Start the conversation.")}</p>
        )}
        {hasOlder && (
          // Loads by itself near the top; the button is there for the keyboard and when the list is short.
          <div className="flex justify-center pb-2">
            <button type="button" onClick={() => void loadOlder()} disabled={loadingOlder} className="rounded-full border border-line bg-card px-3 py-1 text-xs text-muted hover:text-text disabled:opacity-60">
              {loadingOlder ? tr("جارٍ تحميل الرسائل الأقدم…", "Loading older messages…") : tr("اعرض الرسائل الأقدم", "Show older messages")}
            </button>
          </div>
        )}
        {messages && messages.length > 0 && (
          <ol ref={list} aria-label={tr("الرسائل", "Messages")} className="flex flex-col">
            {messages.map((m, i) => (
              <Fragment key={shownAs[m.id] ?? m.id}>
              {posts && startsDay(messages[i - 1], m) && (
                // The day, like Telegram's channels: a small pill that stays at the top while its posts scroll by.
                <li className="pointer-events-none sticky top-2 z-[2] flex justify-center py-2">
                  <span className="rounded-full bg-card px-3 py-1 text-xs font-medium text-muted shadow-sm ring-1 ring-line">{day(localDay(m.created_at))}</span>
                </li>
              )}
              {!posts && !m.notice && timeBreak(messages[i - 1], m) && (
                // The time in the middle, after a pause in the talk, like Instagram. A pin's line says its own time.
                <li className="flex justify-center pt-4 pb-1">
                  <time dateTime={m.created_at} className="text-[11px] font-medium text-faint tabular-nums">
                    {dateTime(m.created_at)}
                  </time>
                </li>
              )}
              {m.notice ? (
              <PinNotice m={m} people={people} onJump={jumpTo} onShowPins={pins && (() => pins.setOpen(true))} />
              ) : (
              <MessageItem
                post={posts}
                grouped={!messages[i - 1]?.notice && sameRun(messages[i - 1], m) && (posts || !timeBreak(messages[i - 1], m))}
                last={!messages[i + 1] || !!messages[i + 1].notice || !sameRun(m, messages[i + 1]) || (!posts && timeBreak(m, messages[i + 1]))}
                names={!chatKey.startsWith("d-")}
                m={m}
                replied={m.reply_to ? byId.get(m.reply_to) : undefined}
                people={people}
                mine={m.author_id === me.id}
                me={me.id}
                onReply={m.id > 0 && !readOnlyBar ? setReplyTo : undefined}
                onReact={m.id > 0 ? react : undefined}
                onDelete={m.id > 0 ? setDeleting : undefined}
                onEdit={ownInHour(m) && m.body && !readOnlyBar ? (x) => setEditing({ m: x, text: x.body }) : undefined}
                onPin={pins?.can && m.id > 0 ? (x) => (x.pinned ? void setPin(x, false) : setPinning(x)) : undefined}
                onShowFrom={onShowFrom}
                seen={readers && m.author_id === me.id && m.id > 0 && !m.deleted ? seenBy(readers, m.id) : undefined}
                onJump={jumpTo}
                flash={flash === m.id}
              />
              )}
              </Fragment>
            ))}
          </ol>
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
      {/* Delete: for me (it stays for the others), or, for the group's manager, for everyone (it shows as deleted). */}
      <Dialog
        open={!!deleting}
        onClose={() => setDeleting(null)}
        title={tr("حذف الرسالة", "Delete the message")}
        footer={
          deleting && (
            <>
              <Button variant="ghost" onClick={() => setDeleting(null)}>
                {tr("إلغاء", "Cancel")}
              </Button>
              <Button variant="secondary" onClick={() => hideForMe(deleting)}>
                {tr("احذف عندي", "Delete for me")}
              </Button>
              {mayDeleteAll(deleting) && !deleting.deleted && (
                <Button onClick={() => deleteForAll(deleting)} className="bg-danger text-white hover:bg-danger/90">
                  {tr("احذف للجميع", "Delete for everyone")}
                </Button>
              )}
            </>
          )
        }
      >
        <p className="text-sm leading-relaxed text-muted">
          {deleting && mayDeleteAll(deleting) && !deleting.deleted
            ? tr(
                "«احذف عندي» يخفيها من محادثتك فقط. «احذف للجميع» يحذف نصها وملفاتها عند كل الأعضاء، وتبقى مكانها عبارة «حُذفت»، ولا يمكن التراجع عن ذلك.",
                "Delete for me hides it from your chat only. Delete for everyone removes its text and files for every member, leaving \"deleted\" in its place, and can't be undone.",
              )
            : tr("ستختفي الرسالة من محادثتك فقط، وتبقى عند الآخرين.", "The message goes from your chat only; the others still see it.")}
        </p>
      </Dialog>
      <Dialog
        open={!!pinning}
        onClose={() => setPinning(null)}
        title={tr("تثبيت الرسالة", "Pin the message")}
        footer={
          pinning && (
            <>
              <Button variant="ghost" onClick={() => setPinning(null)}>
                {tr("إلغاء", "Cancel")}
              </Button>
              <Button onClick={() => setPin(pinning, true)}>{tr("ثبّتها", "Pin it")}</Button>
            </>
          )
        }
      >
        {pinning && (
          <div className="flex flex-col gap-3">
            <p className="text-sm leading-relaxed text-muted">
              {tr("ستظهر في قائمة الرسائل المثبّتة عند الجميع في هذه المحادثة، ويظهر سطر بأنك ثبّتها.", "It shows in the pinned messages for everyone in this chat, with a line saying you pinned it.")}
            </p>
            <blockquote className="rounded-xl border border-line bg-card-2 p-3 text-sm">
              <b className="font-semibold">{nameOf(pinning.author_id)}</b>
              <p dir="auto" className="line-clamp-4 break-words whitespace-pre-wrap">
                {messageSummary(pinning, tr)}
              </p>
            </blockquote>
          </div>
        )}
      </Dialog>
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
      {/* Edit my own message: within the hour after sending it. */}
      <Dialog
        open={!!editing}
        onClose={() => setEditing(null)}
        title={tr("تعديل الرسالة", "Edit the message")}
        footer={
          <>
            <Button variant="ghost" onClick={() => setEditing(null)}>
              {tr("إلغاء", "Cancel")}
            </Button>
            <Button onClick={saveEdit}>{tr("احفظ", "Save")}</Button>
          </>
        }
      >
        {editing && (
          <Field
            label={tr("النص", "Text")}
            htmlFor="edit-message"
            error={editing.error}
            hint={tr(`يمكنك تعديلها ${editMinutesLeft(editing.m.created_at)} دقيقة أخرى. يرى الأعضاء أنها عُدّلت.`, `You can change it for ${editMinutesLeft(editing.m.created_at)} more minutes. Members see that it was edited.`)}
          >
            <Textarea
              id="edit-message"
              dir="auto"
              rows={4}
              maxLength={CHAT_LIMITS.body}
              value={editing.text}
              onChange={(e) => setEditing({ ...editing, text: e.target.value, error: undefined })}
              onKeyDown={(e) => {
                if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) {
                  e.preventDefault();
                  saveEdit();
                }
              }}
            />
          </Field>
        )}
      </Dialog>
      {unseen > 0 && (
        <button
          type="button"
          onClick={() => scrollToBottom(true)}
          className="absolute bottom-20 left-1/2 z-10 flex -translate-x-1/2 items-center gap-1.5 rounded-full bg-accent px-3.5 py-1.5 text-sm font-medium text-on-accent shadow-card"
        >
          <ArrowDown size={15} aria-hidden="true" />
          {unseen === 1 ? tr("رسالة جديدة", "1 new message") : tr(`رسائل جديدة: ${unseen}`, `${unseen} new messages`)}
        </button>
      )}
      {readOnlyBar ?? (readOnly ? (
        <p className="border-t border-line bg-card-2 px-4 py-3 text-sm text-muted">
          {tr("لا يُراسَل المدير التنفيذي مباشرةً. ", "You don't message the CEO directly. ")}
          <Link href="/requests" className="font-medium text-accent-ink underline">
            {tr("أرسل طلباً بدلاً من ذلك", "Send a request instead")}
          </Link>
        </p>
      ) : (
        <Composer chatKey={chatKey} members={members} me={me} outbox={outbox} replyTo={replyTo} replyName={replyTo && nameOf(replyTo.author_id)} onCancelReply={() => setReplyTo(undefined)} placeholder={placeholder} keepDraft={keepDraft} />
      ))}
    </div>
  );
}
