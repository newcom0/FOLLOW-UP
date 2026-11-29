import { Ban, Copy, FileText, MoreHorizontal, Plus, Reply, SmilePlus, Trash2 } from "lucide-react";
import { stableUrl } from "@/shared/lib/stable-url";
import { copyImage } from "@/shared/lib/clipboard";
import { Fragment, useEffect, useRef, useState } from "react";
import { ImageViewer, isImage } from "@/features/attachments";
import { CodeLink } from "@/features/search";
import { splitCodes } from "@/shared/lib/codes";
import type { User } from "@/shared/api/types";
import { useFmt } from "@/shared/lib/i18n";
import { cn } from "@/shared/lib/utils";
import { Avatar, Dialog, PersonName, Mention } from "@/shared/ui";
import { onlyEmoji, QUICK_REACTIONS, splitLinks, splitMentions } from "../rules";
import type { Message } from "../types";
import { messageSummary } from "../voice";
import { EmojiPanel } from "./emoji-picker";
import { VoiceNote } from "./voice-note";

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

const actionBtn = "flex h-7 items-center gap-1 rounded-md px-1.5 text-xs text-muted hover:bg-chip hover:text-text focus-visible:opacity-100";

/**
 * One message: who wrote it and when, the message it answers (a click jumps to it), the text with @mentions in colour,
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
  onShowFrom,
}: {
  m: Message;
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
  /** Show the pictures, files and links this person sent in the chat. */
  onShowFrom?: (authorId: number) => void;
}) {
  const { tr, lang, dateTime, num } = useFmt();
  const [reacting, setReacting] = useState(false);
  const [allEmoji, setAllEmoji] = useState(false);
  const [menu, setMenu] = useState(false);
  const [copied, setCopied] = useState(false);
  const actions = useRef<HTMLDivElement>(null);
  // The bar and the menu open above the message, or below it when the top of the list leaves no room (the first message).
  const [below, setBelow] = useState(false);
  const roomAbove = () => {
    const el = actions.current;
    const list = el?.closest(".overflow-y-auto");
    if (el && list) setBelow(el.getBoundingClientRect().top - list.getBoundingClientRect().top < 64);
  };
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
  const files = m.files.filter((f) => !f.voice && !isImage(f.mime));
  // Pictures show as a preview and open in the viewer (not a download).
  const pictures = m.files.filter((f) => !f.voice && isImage(f.mime));
  const [viewing, setViewing] = useState<number | null>(null);

  return (
    <li id={`msg-${m.id}`} className={cn("group flex gap-2.5 rounded-lg px-2 py-1.5 transition-colors duration-700 target:bg-accent-soft hover:bg-card-2", flash && "bg-accent-soft")}>
      {author &&
        (onShowFrom ? (
          // The picture opens what this person shared in the chat (pictures, files, links), like WhatsApp and Telegram.
          <button type="button" onClick={() => onShowFrom(m.author_id)} aria-label={tr(`مشاركات ${nameOf(m.author_id)} في المحادثة`, `What ${nameOf(m.author_id)} shared in this chat`)} className="self-start rounded-full transition-transform hover:scale-105">
            <Avatar user={author} size="sm" />
          </button>
        ) : (
          <Avatar user={author} size="sm" />
        ))}
      <div className="flex min-w-0 flex-1 flex-col gap-1">
        <p className="flex flex-wrap items-baseline gap-x-2 text-sm">
          <b className={cn("font-semibold", mine && "text-accent")}>{author ? <PersonName person={author} /> : nameOf(m.author_id)}</b>
          <time dateTime={m.created_at} className="text-xs text-faint">
            {dateTime(m.created_at)}
          </time>
        </p>
        {/* The quote of the message this one answers: pressing it shows that message (older ones load first). Only the
            list scrolls, not the page. */}
        {m.reply_to && (
          <button
            type="button"
            onClick={() => onJump?.(m.reply_to!)}
            className="flex max-w-full items-center gap-1.5 truncate rounded-md border-s-2 border-accent bg-chip px-2 py-1 text-start text-xs text-muted hover:text-text"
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
          <p className="flex items-center gap-1.5 text-sm text-muted italic">
            <Ban size={14} aria-hidden="true" />
            {tr("حُذفت هذه الرسالة", "This message was deleted")}
          </p>
        )}
        {m.body && (
          // A message of one to three emoji only is shown large, like in other chat apps.
          <p dir="auto" className={cn("break-words whitespace-pre-wrap", onlyEmoji(m.body) ? "text-4xl leading-tight" : "text-sm leading-relaxed")}>
            {splitMentions(m.body, mentionNames).map((part, i) =>
              typeof part === "string" ? (
                // Web addresses open in a new tab; the chat stays where it was.
                <Fragment key={i}>
                  {splitLinks(part).map((bit, j) =>
                  typeof bit === "string" ? (
                    // "TSK-104", "BUG-3", "PRJ-1" in the text open what they name.
                    splitCodes(bit).map((c, k) => (typeof c === "string" ? c : <CodeLink key={`${i}-${j}-${k}`} {...c} />))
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
          <ul className="flex flex-wrap gap-2" aria-label={tr("صور", "Pictures")}>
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
                  aria-label={tr(`اعرض الصورة ${f.name}`, `View the picture ${f.name}`)}
                  className="group block overflow-hidden rounded-xl border border-line bg-card-2 transition-colors hover:border-accent"
                >
                  {/* A user's file (a data: link in the demo, a short-lived link later): next/image can't optimise those. */}
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={stableUrl(f.url)}
                    alt=""
                    loading="lazy"
                    className={cn("block object-cover transition-transform duration-300 group-hover:scale-[1.02]", pictures.length === 1 ? "max-h-72 w-auto max-w-[min(18rem,70vw)]" : "size-32")}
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
        {files.length > 0 && (
          <ul className="flex flex-wrap gap-2">
            {files.map((f) => (
              <li key={f.id}>
                <a href={stableUrl(f.url)} download={f.name} className="flex items-center gap-2 rounded-lg border border-line bg-card p-1.5 pe-3 text-xs hover:border-accent">
                  <span aria-hidden="true" className="flex size-9 items-center justify-center rounded-md bg-chip text-muted">
                    <FileText size={16} />
                  </span>
                  <span dir="auto" className="max-w-40 truncate">
                    {f.name}
                  </span>
                </a>
              </li>
            ))}
          </ul>
        )}
        {!!m.reactions?.length && (
          <ul aria-label={tr("التفاعلات", "Reactions")} className="flex flex-wrap gap-1">
            {m.reactions.map((x) => {
              const minePick = x.user_ids.includes(me);
              const names = x.user_ids.map((id) => (id === me ? tr("أنت", "you") : nameOf(id))).join(tr("، ", ", "));
              return (
                <li key={x.emoji}>
                  <button
                    type="button"
                    onClick={() => react(minePick ? null : x.emoji)}
                    disabled={!onReact}
                    aria-pressed={minePick}
                    title={names}
                    aria-label={tr(`${x.emoji} ${num(x.user_ids.length)}: ${names}`, `${x.emoji} ${x.user_ids.length}: ${names}`)}
                    className={cn(
                      "flex h-7 items-center gap-1 rounded-full border px-2 transition-colors",
                      minePick ? "border-accent/60 bg-accent-soft text-accent-ink" : "border-line bg-card hover:border-accent/60",
                    )}
                  >
                    <span aria-hidden="true" className="text-[15px] leading-none">
                      {x.emoji}
                    </span>
                    <span aria-hidden="true" className="text-xs font-semibold tabular-nums">
                      {num(x.user_ids.length)}
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </div>
      <div ref={actions} className="relative flex shrink-0 items-start gap-0.5 self-start">
        {!m.deleted && (
          <button
            type="button"
            onClick={() => {
              setMenu(false);
              roomAbove();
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
          <div role="group" aria-label={tr("اختر تفاعلاً", "Pick a reaction")} className={cn("absolute end-0 z-20 flex items-center gap-0.5 rounded-full border border-line bg-card p-1 shadow-xl", below ? "top-full mt-1" : "bottom-full mb-1")}>
            {QUICK_REACTIONS.map((e) => (
              <button
                key={e}
                type="button"
                onClick={() => react(myReaction === e ? null : e)}
                aria-label={e}
                aria-pressed={myReaction === e}
                className={cn("flex size-9 items-center justify-center rounded-full text-xl transition-colors hover:bg-chip", myReaction === e && "bg-accent-soft")}
              >
                {e}
              </button>
            ))}
            <button type="button" onClick={() => setAllEmoji(true)} aria-label={tr("رمز آخر", "Another emoji")} className="flex size-9 items-center justify-center rounded-full text-muted hover:bg-chip hover:text-text">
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
            <span className="max-sm:sr-only">{tr("رد", "Reply")}</span>
          </button>
        )}
        <button
          type="button"
          onClick={() => {
            setReacting(false);
            roomAbove();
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
          <div role="menu" aria-label={tr("خيارات الرسالة", "Message options")} className={cn("absolute end-0 z-20 flex w-44 flex-col rounded-xl border border-line bg-card p-1 shadow-xl", below ? "top-full mt-1" : "bottom-full mb-1")}>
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
                className="flex items-center gap-2 rounded-lg px-2.5 py-2 text-start text-sm hover:bg-chip"
              >
                <Copy size={15} aria-hidden="true" className="text-muted" />
                {tr("انسخ النص", "Copy the text")}
              </button>
            )}
            <button
              type="button"
              role="menuitem"
              onClick={() => {
                setMenu(false);
                onDelete?.(m);
              }}
              className="flex items-center gap-2 rounded-lg px-2.5 py-2 text-start text-sm text-danger hover:bg-danger/10"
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
    </li>
  );
}
