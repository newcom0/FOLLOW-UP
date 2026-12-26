import { Ban, Copy, Eye, FileText, MoreHorizontal, Pin, PinOff, Plus, Reply, SmilePlus, PencilLine, Trash2 } from "lucide-react";
import { stableUrl } from "@/shared/lib/stable-url";
import { copyImage } from "@/shared/lib/clipboard";
import { Fragment, useEffect, useRef, useState } from "react";
import { FileLink, ImageViewer, isImage } from "@/features/attachments";
import { CodeLink } from "@/features/search";
import { splitCodes } from "@/shared/lib/codes";
import type { User } from "@/shared/api/types";
import { useFmt } from "@/shared/lib/i18n";
import { cn } from "@/shared/lib/utils";
import { Avatar, Dialog, Emoji, PersonName, Mention, SpecialBadge } from "@/shared/ui";
import { PersonCardButton } from "./person-card";
import { isTextFile, onlyEmojiWith, QUICK_REACTIONS, splitLinks, splitMentions } from "../rules";
import { RichEmojiText, useServerEmoji } from "./custom-emoji";
import { TextFilePreview } from "./text-file-preview";
import type { Message } from "../types";
import { messageSummary } from "../voice";
import { EmojiPanel } from "./emoji-picker";
import { popupPlace } from "./popup-place";
import { ReactionChip } from "./reaction-chip";
import { SeenMark } from "./seen-mark";
import { VoiceNote } from "./voice-note";
import { readableName } from "@/shared/lib/file-name";

const NO_NAMES = new Set<string>();

/** Closes a small menu on a press outside it or on Escape (the focus goes back to the button that opened it). */
function useDismiss(open: boolean, close: () => void, box: React.RefObject<HTMLElement | null>) {
  const done = useRef(close);
  useEffect(() => {
    done.current = close;
  });
  useEffect(() => {
    if (!open) return;
    const away = (e: PointerEvent) => {
      if (!box.current?.contains(e.target as Node)) done.current();
    };
    const esc = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      e.preventDefault();
      done.current();
      box.current?.querySelector<HTMLButtonElement>("button[aria-expanded]")?.focus();
    };
    document.addEventListener("pointerdown", away);
    document.addEventListener("keydown", esc);
    return () => {
      document.removeEventListener("pointerdown", away);
      document.removeEventListener("keydown", esc);
    };
  }, [open, box]);
}

const actionBtn = "flex h-7 items-center gap-1 rounded-md px-1.5 text-xs text-muted hover:bg-chip hover:text-text focus-visible:opacity-100 pointer-coarse:h-10 pointer-coarse:min-w-10 pointer-coarse:justify-center";
const menuItem = "flex items-center gap-2 rounded-lg px-2.5 py-2 pointer-coarse:py-2.5 text-start text-sm";
/** The small picture is easy to hit with a finger too. */
const pictureBtn = "relative shrink-0 rounded-full transition-transform hover:scale-105 pointer-coarse:before:absolute pointer-coarse:before:-inset-1.5";

/**
 * One message, as a row like Discord's: the picture and the name on the first message of a run, then only the text
 * (the time shows beside it when the mouse is on it). The parts: who wrote it and when, the message it answers (a click jumps to it), the text with @mentions in colour,
 * its voice recording (a player), its images and files, and the emoji people reacted with. Beside it: react (six quick
 * emoji, or any), "رد" to answer it, and more (copy the text, delete). The author's picture shows what they shared.
 */
export function MessageItem({
  m,
  replied,
  people,
  mine,
  me,
  onReply,
  onJump,
  flash,
  onReact,
  onDelete,
  onEdit,
  onPin,
  onShowFrom,
  seen,
  grouped,
  last = true,
  names = false,
  post = false,
}: {
  m: Message;
  /**
   * A broadcast channel's post, like Telegram's channels (Yasser, 15 December 2026): a card in a calm column, the
   * picture on top, the writer's name, the views and the time at its foot. No picture or name row beside it.
   */
  post?: boolean;
  /** The same person's message just before, a short while ago: no name again, and the bubbles join (a run). */
  grouped?: boolean;
  /** The last message of its run: someone else's carries their small picture, like Instagram. */
  last?: boolean;
  /** A group chat: the others' runs start with their name (a chat of two doesn't need it). */
  names?: boolean;
  replied?: Message;
  people: Map<number, User>;
  mine: boolean;
  /** The person reading, for the "not listened yet" mark of voice messages from others. */
  me: number;
  /** Show another message of this chat (a reply's original), loading older ones when needed. */
  onJump?: (id: number) => void;
  /** Lit for a moment after a jump to it. */
  flash?: boolean;
  /** Missing while the message is still on its way: it can be answered once the server has it. */
  onReply?: (m: Message) => void;
  /** React with an emoji, or null to take one's reaction away (missing while the message is on its way). */
  onReact?: (m: Message, emoji: string | null) => void;
  /** Ask how to delete it: for me, or for everyone (missing while the message is on its way). */
  onDelete?: (m: Message) => void;
  /** Change its text: only on my own message, within the hour after sending it. */
  onEdit?: (m: Message) => void;
  /** Pin it, or unpin a pinned one (missing for whoever may not pin here). */
  onPin?: (m: Message) => void;
  /** Show the pictures, files and links this person sent in the chat. */
  onShowFrom?: (authorId: number) => void;
  /** A special member's own message: who of the chat has seen it, and who hasn't yet. */
  seen?: { seen: number[]; waiting: number[] };
}) {
  const { tr, lang, dateTime } = useFmt();
  // The page's direction, given back to a chat message's parts (the row itself is laid out left to right).
  const pageDir = lang === "ar" ? "rtl" : "ltr";
  const clock = (iso: string) => new Intl.DateTimeFormat(lang === "ar" ? "ar-IQ-u-nu-latn" : "en-GB", { hour: "2-digit", minute: "2-digit" }).format(new Date(iso));
  const [reacting, setReacting] = useState(false);
  const [allEmoji, setAllEmoji] = useState(false);
  // In a server's channel: its own emoji (":lgtm:") are drawn too.
  const shelf = useServerEmoji();
  const big = !!m.body && onlyEmojiWith(m.body, shelf?.byName ?? NO_NAMES);
  const [menu, setMenu] = useState(false);
  const [copied, setCopied] = useState(false);
  const actions = useRef<HTMLDivElement>(null);
  // The bar and the menu open above the message, or where the list has room for all of it (popup-place.ts).
  const [spot, setSpot] = useState({ below: false, lift: 0 });
  // Measured from its real height as it opens (before it is painted): the menu has more rows for some people than others.
  // From the top of what it is placed on: the whole row of a chat message, or a post's own bar.
  const place = (popup: HTMLDivElement | null) => {
    const on = popup?.offsetParent;
    const list = on?.closest(".overflow-y-auto");
    if (!popup || !on || !list) return;
    const at = popupPlace(on.getBoundingClientRect(), list.getBoundingClientRect(), popup.offsetHeight);
    setSpot((was) => (was.below === at.below && was.lift === at.lift ? was : at));
  };
  const popupSide = spot.below ? "top-full mt-1" : "bottom-full mb-1";
  const popupLift = spot.lift ? { transform: `translateY(${-spot.lift}px)` } : undefined;
  useDismiss(reacting || menu, () => {
    setReacting(false);
    setMenu(false);
  }, actions);
  const react = (emoji: string | null) => {
    setReacting(false);
    setAllEmoji(false);
    onReact?.(m, emoji);
  };
  const myReaction = m.reactions?.find((x) => x.user_ids.includes(me))?.emoji;
  const nameOf = (id: number) => {
    const u = people.get(id);
    return u ? (lang === "en" && u.name_en ? u.name_en : u.name) : "-";
  };
  const author = people.get(m.author_id);
  // Mentions are written with the Arabic name (as they were typed), so both names are looked for.
  const mentionNames = m.mentions.flatMap((id) => [people.get(id)?.name ?? "", people.get(id)?.name_en ?? ""]);
  const voices = m.files.filter((f) => f.voice);
  const texts = m.files.filter((f) => !f.voice && !isImage(f.mime) && isTextFile(f.name));
  const files = m.files.filter((f) => !f.voice && !isImage(f.mime) && !isTextFile(f.name));
  // Pictures show as a preview and open in the viewer (not a download).
  const pictures = m.files.filter((f) => !f.voice && isImage(f.mime));
  const [viewing, setViewing] = useState<number | null>(null);

  return (
    <li
      id={`msg-${m.id}`}
      // A chat message like Instagram's (Yasser, 19 December 2026: "the sender always from the right and the other
      // person from the left"): in Arabic and English alike, so the row is laid out left to right and its parts take
      // the page's direction back. Mine: a coloured bubble on the right. Theirs: a grey one on the left, with their
      // small picture beside the last of a run.
      dir={post ? undefined : "ltr"}
      className={cn(
        "group relative flex transition-colors duration-700",
        post ? "gap-3 px-3 py-1.5 md:px-6" : cn("items-end gap-2 px-3 md:px-5", mine && "flex-row-reverse"),
        !post && (grouped ? "mt-0.5" : "mt-3"),
        flash && !post && "bg-accent-soft",
      )}
    >
      {post || mine ? null : !last || !author ? (
        // The picture's place in a run: only its last message shows it.
        <span aria-hidden="true" className="w-7 shrink-0" />
      ) : (
        // The picture opens the person's card, like Discord (in the chat page); the card leads to what they shared here.
        // Outside it, the picture opens what they shared, like WhatsApp and Telegram.
        <PersonCardButton
          person={author}
          className={cn(pictureBtn, "mb-0.5")}
          fallback={
            onShowFrom ? (
              <button type="button" onClick={() => onShowFrom(m.author_id)} aria-label={tr(`مشاركات ${nameOf(m.author_id)} في المحادثة`, `What ${nameOf(m.author_id)} shared in this chat`)} className={pictureBtn}>
                <Avatar user={author} size="sm" className="size-7" />
              </button>
            ) : (
              <Avatar user={author} size="sm" className="size-7 shrink-0" />
            )
          }
        >
          <Avatar user={author} size="sm" className="size-7" />
        </PersonCardButton>
      )}
      <div className={cn(post ? "relative mx-auto flex w-full max-w-2xl items-start gap-2" : "contents")}>
      <div
        dir={post ? undefined : pageDir}
        className={cn(
          "flex min-w-0 flex-col gap-1",
          post && "flex-1",
          // The bubbles keep to their side: right for mine, left for the others' (in either language).
          !post && "max-w-[min(78%,36rem)]",
          // Shown from a pin or a reply: an edge round it, since the row's soft colour is hard to see on a light page.
          !post && flash && "rounded-[1.3rem] outline-2 outline-offset-2 outline-accent",
          !post && (mine === (pageDir === "rtl") ? "items-start" : "items-end"),
          post && "post-card gap-2 rounded-2xl rounded-es-md border border-line bg-card px-3.5 pt-3 pb-2 shadow-sm transition-[box-shadow,border-color] duration-700",
          // The side windows of the Nodes map take the box off cards (nodes.css): a post is a message, and keeps its own.
          post && "[.nd-win_&]:rounded-2xl! [.nd-win_&]:rounded-es-md! [.nd-win_&]:border! [.nd-win_&]:px-3.5!",
          post && flash && "border-accent shadow-[0_0_0_3px_var(--accent-soft)]",
        )}
      >
        <p className={cn("flex flex-wrap items-baseline gap-x-2", post ? "text-sm" : "px-3 text-xs text-muted", (grouped || post || mine || !names) && "sr-only")}>
          <b className={cn("inline-flex items-baseline gap-1 font-semibold", mine && "text-accent")}>
            {author ? (
              <PersonCardButton person={author} label={nameOf(m.author_id)} className="font-semibold hover:underline" fallback={<PersonName person={author} />}>
                {nameOf(m.author_id)}
              </PersonCardButton>
            ) : (
              nameOf(m.author_id)
            )}
            {author && <SpecialBadge person={author} />}
          </b>
          {/* What the person does, next to their name (Yasser, 14 December 2026: "so I know what they are"). */}
          {author?.title && (
            <span dir="auto" className={cn("text-xs text-muted", !post && "sr-only")}>
              {author.title}
            </span>
          )}
          <time dateTime={m.created_at} className={cn("text-xs text-faint", !post && "sr-only")}>
            {dateTime(m.created_at)}
          </time>
          {m.edited_at && !m.deleted && (
            <span title={dateTime(m.edited_at)} className={cn("text-xs text-faint", !post && "sr-only")}>
              {tr("(عُدّلت)", "(edited)")}
            </span>
          )}
        </p>
        {m.pinned && (
          <p className={cn("flex items-center gap-1 text-[11px] leading-4 text-muted", !post && "px-3")}>
            <Pin size={11} aria-hidden="true" />
            {tr("مثبّتة", "Pinned")}
          </p>
        )}
        {/* The quote of the message this one answers: pressing it shows that message (older ones load first). Only the
            list scrolls, not the page. */}
        {m.reply_to && (
          <button
            type="button"
            onClick={() => onJump?.(m.reply_to!)}
            className="flex max-w-full items-center gap-1.5 truncate rounded-md border-s-2 border-accent bg-chip px-2 py-1 text-start text-xs text-muted hover:text-text pointer-coarse:min-h-10"
          >
            <Reply size={12} aria-hidden="true" className="shrink-0 rtl:-scale-x-100" />
            <span className="truncate">
              {replied ? (
                <>
                  <b className="font-medium">{nameOf(replied.author_id)}:</b> <bdi>{messageSummary(replied, tr)}</bdi>
                </>
              ) : (
                tr("ردّ على رسالة أقدم، اضغط لعرضها", "A reply to an older message: press to show it")
              )}
            </span>
          </button>
        )}
        {m.deleted && (
          <p className={cn("flex items-center gap-1.5 text-sm text-muted italic", !post && "rounded-[1.3rem] border border-line px-3.5 py-2")}>
            <Ban size={14} aria-hidden="true" />
            {tr("حُذفت هذه الرسالة", "This message was deleted")}
          </p>
        )}
        {m.body && (
          // A message of one to three emoji only is shown large, like in other chat apps.
          // Only emoji: no letters to take a direction from, so it follows the page (on the right in Arabic).
          <p
            dir={big ? undefined : "auto"}
            title={post ? undefined : dateTime(m.created_at)}
            className={cn(
              "break-words whitespace-pre-wrap select-text",
              big
                ? "text-4xl leading-tight"
                : post
                  ? "text-[15px] leading-7"
                  : cn(
                      "rounded-[1.3rem] px-3.5 py-2 text-[15px] leading-relaxed",
                      mine ? "chat-mine" : "bg-chip text-text",
                      // A run's bubbles join on the sender's side, like Instagram.
                      mine ? [grouped && "rounded-tr-md", !last && "rounded-br-md"] : [grouped && "rounded-tl-md", !last && "rounded-bl-md"],
                    ),
            )}
          >
            {splitMentions(m.body, mentionNames).map((part, i) =>
              typeof part === "string" ? (
                // Web addresses open in a new tab; the chat stays where it was.
                <Fragment key={i}>
                  {splitLinks(part).map((bit, j) =>
                  typeof bit === "string" ? (
                    // "TSK-104", "BUG-3", "PRJ-1" in the text open what they name.
                    splitCodes(bit).map((c, k) => (typeof c === "string" ? <RichEmojiText key={`t-${i}-${j}-${k}`} text={c} /> : <CodeLink key={`${i}-${j}-${k}`} {...c} />))
                  ) : (
                    <a key={`${i}-${j}`} href={bit.href} target="_blank" rel="noopener noreferrer nofollow" dir="ltr" className="font-medium break-all text-accent-ink underline decoration-accent/40 underline-offset-2 hover:decoration-accent">
                      {bit.link}
                    </a>
                  ),
                  )}
                </Fragment>
              ) : (
                <Mention key={i} name={part.mention} people={people} />
              ),
            )}
          </p>
        )}
        {voices.map((f) => (
          <VoiceNote
            key={f.id}
            id={f.id}
            src={stableUrl(f.url)}
            duration={f.voice!.duration_s}
            peaks={f.voice!.peaks}
            tone={mine ? "mine" : "theirs"}
            heardBy={mine ? undefined : me}
            download={{ name: f.name, size: f.size }}
          />
        ))}
        {pictures.length > 0 && (
          <ul className={cn("flex flex-wrap gap-2", post && "-mx-1.5 gap-1 [&>li]:min-w-[30%] [&>li]:flex-1", post && m.body && "order-first", post && m.body && "-mt-1.5")} aria-label={tr("صور", "Pictures")}>
            {pictures.map((f, i) => (
              <li key={f.id}>
                <button
                  type="button"
                  onClick={() => setViewing(i)}
                  // Ctrl+C on a focused picture copies it, ready to paste with Ctrl+V.
                  onKeyDown={(e) => {
                    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "c") {
                      e.preventDefault();
                      copyImage(stableUrl(f.url)).catch(() => {});
                    }
                  }}
                  aria-label={tr(`اعرض الصورة ${readableName(f.name)}`, `View the picture ${readableName(f.name)}`)}
                  className={cn("group block overflow-hidden border-line bg-card-2 transition-colors hover:border-accent", post ? "w-full rounded-xl border-0" : "rounded-xl border")}
                >
                  {/* A user's file (a data: link in the demo, a short-lived link later): next/image can't optimise those. */}
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={stableUrl(f.url)}
                    alt=""
                    loading="lazy"
                    className={cn(
                      "block object-cover transition-transform duration-300 group-hover:scale-[1.02]",
                      post ? (pictures.length === 1 ? "max-h-[26rem] w-full" : "h-40 w-full") : pictures.length === 1 ? "max-h-72 w-auto max-w-[min(18rem,70vw)]" : "size-32",
                    )}
                  />
                </button>
              </li>
            ))}
          </ul>
        )}
        <ImageViewer
          images={pictures.map((f) => ({ id: f.id, url: stableUrl(f.url), name: f.name, size: f.size, caption: `${author ? (lang === "en" && author.name_en ? author.name_en : author.name) : nameOf(m.author_id)} · ${dateTime(m.created_at)}` }))}
          index={viewing}
          onIndex={setViewing}
          onClose={() => setViewing(null)}
        />
        {texts.map((f) => (
          <TextFilePreview key={f.id} file={f} url={stableUrl(f.url)} />
        ))}
        {files.length > 0 && (
          <ul className="flex flex-wrap gap-2">
            {files.map((f) => (
              <li key={f.id}>
                <FileLink file={f} url={stableUrl(f.url)} name={readableName(f.name)} className="flex items-center gap-2 rounded-lg border border-line bg-card p-1.5 pe-3 text-xs hover:border-accent">
                  <span aria-hidden="true" className="flex size-9 items-center justify-center rounded-md bg-chip text-muted">
                    <FileText size={16} />
                  </span>
                  <span dir="auto" className="max-w-40 truncate">
                    {readableName(f.name)}
                  </span>
                </FileLink>
              </li>
            ))}
          </ul>
        )}
        {!!m.reactions?.length && (
          <ul aria-label={tr("التفاعلات", "Reactions")} className={cn("flex flex-wrap gap-1", !post && "relative z-[1] -mt-2.5 px-2")}>
            {m.reactions.map((x) => (
              <ReactionChip key={x.emoji} reaction={x} me={me} people={people} disabled={!onReact} onToggle={() => react(x.user_ids.includes(me) ? null : x.emoji)} />
            ))}
          </ul>
        )}
        {post ? (
          // The foot of a post, like Telegram: who wrote it, how many have seen it (only special members get the
          // count, docs/backend.md 11e), whether it was edited, and the time.
          <p className="flex flex-wrap items-center justify-end gap-x-2 gap-y-1 text-[11px] leading-4 text-faint">
            <span dir="auto" className="me-auto truncate">
              {nameOf(m.author_id)}
            </span>
            {seen && seen.seen.length + seen.waiting.length > 0 && (
              <span className="inline-flex items-center gap-1 tabular-nums" title={tr("المشاهدات", "Views")}>
                <Eye size={12} aria-hidden="true" />
                <span className="sr-only">{tr("المشاهدات:", "Views:")}</span>
                {seen.seen.length}
              </span>
            )}
            {m.edited_at && !m.deleted && <span title={dateTime(m.edited_at)}>{tr("عُدّلت", "edited")}</span>}
            <time dateTime={m.created_at} title={dateTime(m.created_at)} className="tabular-nums">
              {clock(m.created_at)}
            </time>
          </p>
        ) : (
          <>
            {m.edited_at && !m.deleted && (
              <span aria-hidden="true" title={dateTime(m.edited_at)} className="px-3 text-[11px] text-faint">
                {tr("عُدّلت", "Edited")}
              </span>
            )}
            {seen && <SeenMark seen={seen} people={people} />}
          </>
        )}
      </div>
      {/* React, reply and more: on a computer a small bar on the message's corner when the mouse is on it, like Discord;
          on a phone always beside it. */}
      <div
        ref={actions}
        dir={post ? undefined : pageDir}
        className={cn(
          post
            ? [
                "relative flex shrink-0 items-start gap-0.5 self-start",
                "md:absolute md:z-10 md:rounded-lg md:border md:border-line md:bg-pop md:p-0.5 md:shadow-sm md:opacity-0 md:transition-opacity md:group-hover:opacity-100 md:group-focus-within:opacity-100",
                "md:-top-3 md:end-3",
              ]
            : // Beside the bubble, towards the middle, when the mouse is on it (like Instagram); on a phone always there.
              // Not "relative": its small menus are placed on the message's row, so they never leave the screen.
              "flex shrink-0 items-center gap-0.5 self-center transition-opacity pointer-coarse:-mx-2 pointer-coarse:gap-0 md:opacity-0 md:group-hover:opacity-100 md:group-focus-within:opacity-100",
          // In a narrow window of the Nodes map on a computer: only with the mouse on the message, as in the wide chat.
          "[.nd-win_&]:pointer-fine:opacity-0 [.nd-win_&]:pointer-fine:group-hover:opacity-100 [.nd-win_&]:pointer-fine:group-focus-within:opacity-100",
          // An open menu sits above the next message's bar too (in the narrow chat window it reaches over it).
          (reacting || menu) && "z-30 md:z-30 md:opacity-100 [.nd-win_&]:pointer-fine:opacity-100",
        )}
      >
        {!m.deleted && (
          <button
            type="button"
            onClick={() => {
              setMenu(false);
              setReacting(!reacting);
            }}
            disabled={!onReact}
            aria-expanded={reacting}
            aria-label={tr(`تفاعل مع رسالة ${nameOf(m.author_id)}`, `React to ${nameOf(m.author_id)}'s message`)}
            className={cn(actionBtn, !onReact && "invisible")}
          >
            <SmilePlus size={14} aria-hidden="true" />
          </button>
        )}
        {reacting && (
          <div ref={place} style={popupLift} role="group" aria-label={tr("اختر تفاعلاً", "Pick a reaction")} className={cn("absolute z-20", post ? "end-0" : mine ? "right-3 md:right-5" : "left-12 md:left-14", " flex items-center gap-0.5 rounded-full border border-line bg-pop p-1 shadow-xl pointer-coarse:gap-0", popupSide)}>
            {QUICK_REACTIONS.map((e) => (
              <button
                key={e}
                type="button"
                onClick={() => react(myReaction === e ? null : e)}
                aria-label={e}
                aria-pressed={myReaction === e}
                className={cn("flex size-9 items-center justify-center rounded-full text-xl transition-colors hover:bg-chip pointer-coarse:size-10", myReaction === e && "bg-accent-soft")}
              >
                <Emoji emoji={e} className="size-6 align-baseline" />
              </button>
            ))}
            <button type="button" onClick={() => setAllEmoji(true)} aria-label={tr("رمز آخر", "Another emoji")} className="flex size-9 items-center justify-center rounded-full text-muted hover:bg-chip hover:text-text pointer-coarse:size-10">
              <Plus size={17} aria-hidden="true" />
            </button>
          </div>
        )}
        {allEmoji && (
          <Dialog open onClose={() => setAllEmoji(false)} title={tr("تفاعل برمز", "React with an emoji")}>
            <div className="-mx-1 overflow-hidden rounded-xl border border-line">
              <EmojiPanel onPick={(e) => react(e)} />
            </div>
          </Dialog>
        )}
        {!m.deleted && (
          <button
            type="button"
            onClick={() => onReply?.(m)}
            // Kept in place while the message is on its way, so nothing moves when it arrives.
            disabled={!onReply}
            aria-label={tr(`ردّ على رسالة ${nameOf(m.author_id)}`, `Reply to ${nameOf(m.author_id)}`)}
            className={cn(actionBtn, "px-2", !onReply && "invisible")}
          >
            <Reply size={13} aria-hidden="true" className="rtl:-scale-x-100" />
            <span className="max-sm:sr-only md:sr-only">{tr("رد", "Reply")}</span>
          </button>
        )}
        <button
          type="button"
          onClick={() => {
            setReacting(false);
            setMenu(!menu);
          }}
          disabled={!onDelete}
          aria-expanded={menu}
          aria-haspopup="menu"
          aria-label={tr("خيارات الرسالة", "Message options")}
          className={cn(actionBtn, !onDelete && "invisible")}
        >
          <MoreHorizontal size={15} aria-hidden="true" />
        </button>
        {menu && (
          <div ref={place} style={popupLift} role="menu" aria-label={tr("خيارات الرسالة", "Message options")} className={cn("absolute z-20", post ? "end-0" : mine ? "right-3 md:right-5" : "left-12 md:left-14", " flex w-44 flex-col rounded-xl border border-line bg-pop p-1 shadow-xl", popupSide)}>
            {m.body && !m.deleted && (
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  navigator.clipboard?.writeText(m.body).then(
                    () => {
                      setCopied(true);
                      setTimeout(() => setCopied(false), 1500);
                    },
                    () => {},
                  );
                  setMenu(false);
                }}
                className={cn(menuItem, "hover:bg-chip")}
              >
                <Copy size={15} aria-hidden="true" className="text-muted" />
                {tr("انسخ النص", "Copy the text")}
              </button>
            )}
            {onEdit && m.body && !m.deleted && (
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  setMenu(false);
                  onEdit(m);
                }}
                className={cn(menuItem, "hover:bg-chip")}
              >
                <PencilLine size={15} aria-hidden="true" className="text-muted" />
                {tr("عدّل الرسالة…", "Edit the message…")}
              </button>
            )}
            {onPin && !m.deleted && (
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  setMenu(false);
                  onPin(m);
                }}
                className={cn(menuItem, "hover:bg-chip")}
              >
                {m.pinned ? <PinOff size={15} aria-hidden="true" className="text-muted" /> : <Pin size={15} aria-hidden="true" className="text-muted" />}
                {m.pinned ? tr("ألغِ التثبيت", "Unpin") : tr("ثبّت الرسالة…", "Pin the message…")}
              </button>
            )}
            <button
              type="button"
              role="menuitem"
              onClick={() => {
                setMenu(false);
                onDelete?.(m);
              }}
              className={cn(menuItem, "text-danger hover:bg-danger/10")}
            >
              <Trash2 size={15} aria-hidden="true" />
              {tr("احذف الرسالة…", "Delete the message…")}
            </button>
          </div>
        )}
        <span role="status" className="sr-only">
          {copied ? tr("نُسخ النص", "Text copied") : ""}
        </span>
      </div>
      </div>
    </li>
  );
}
