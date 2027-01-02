import { Ban, Check, Eye, FileX, Forward, MoreHorizontal, Paperclip, Pin, Reply, SmilePlus } from "lucide-react";
import { useState } from "react";
import { ImageViewer } from "@/features/attachments";
import type { User } from "@/shared/api/types";
import { readableName } from "@/shared/lib/file-name";
import { useFmt } from "@/shared/lib/i18n";
import { stableUrl } from "@/shared/lib/stable-url";
import { cn } from "@/shared/lib/utils";
import { Avatar, Dialog, PersonName, SpecialBadge } from "@/shared/ui";
import { nudgeOf, nudgeWord, withoutMark } from "../nudge";
import { type FileState, missingFile, onlyEmojiWith } from "../rules";
import type { Message } from "../types";
import { messageSummary } from "../voice";
import { clockOf } from "../when";
import { spotAt, spotUnder } from "./chat-menu";
import { useServerEmoji } from "./custom-emoji";
import { EmojiPanel } from "./emoji-picker";
import { filesOf, MessageFiles, MessagePictures } from "./message-files";
import { type MessageActions, MessageMenu, type Pressed } from "./message-menu";
import { MessageText } from "./message-text";
import { NudgeRing } from "./nudge-ring";
import { PersonCardButton } from "./person-card";
import { ReactionChip } from "./reaction-chip";
import { type Seen, SeenDialog, Ticks } from "./seen-mark";
import { TextFilePreview } from "./text-file-preview";
import { usePull } from "./use-pull";
import { VoiceNote } from "./voice-note";

const NO_NAMES = new Set<string>();
/** Pressing one of these does its own thing, not the message's. */
const OWN_PRESS = "a, button, input, audio, [role=slider], dialog, .cm-out";

/** A press by a finger (a click says so itself in most browsers). */
const byFinger = (e: React.MouseEvent) => {
  const kind = (e.nativeEvent as PointerEvent).pointerType;
  return kind ? kind === "touch" : matchMedia("(pointer: coarse)").matches;
};

/**
 * One message, a bubble like Telegram's (27 December 2026): mine on the right in the look's own colour, the others' on
 * the left, in Arabic and English alike. One bubble holds everything: the writer's name (a group), the message it
 * answers (a press goes to it), the pictures from edge to edge, the text, and the time with its ticks at the end of the
 * last line. The bubbles of a run join, and the last one has a tail.
 *
 * Its menu opens with the right button, the ⋯ button, or a tap on a phone. Double-clicking beside the text answers it,
 * and so does pulling it to the left with a finger. A broadcast channel's `post` is the same, on a wide card.
 */
export function MessageItem({
  m,
  replied,
  people,
  me,
  act,
  grouped,
  last = true,
  names = false,
  post = false,
  flash,
  file,
  seen,
  checked,
  onCheck,
  onJump,
  onShowFrom,
}: {
  m: Message;
  /** The message this one answers, when it is loaded. */
  replied?: Message;
  people: Map<number, User>;
  /** The person reading. */
  me: number;
  act: MessageActions;
  /** The same person wrote the message just before, a short while ago: no name again, and the bubbles join (a run). */
  grouped?: boolean;
  /** The last message of its run: it has the tail, and the writer's picture beside it. */
  last?: boolean;
  /** Several people write here: the others' runs start with their name, and show their picture. */
  names?: boolean;
  /** A broadcast channel's post, like Telegram's channels (Yasser, 15 December 2026): a card in a calm column. */
  post?: boolean;
  /** Lit for a moment after a jump to it. */
  flash?: boolean;
  /** Its file is on its way from this box, or didn't get through. */
  file?: FileState;
  /** A special member's own message: who of the chat has seen it, and who hasn't yet. */
  seen?: Seen;
  /** While messages are being chosen: whether this one is. Pressing anywhere on the row changes it. */
  checked?: boolean;
  onCheck?: () => void;
  /** Show another message of this chat (a reply's original), loading older ones when needed. */
  onJump?: (id: number) => void;
  /** Show the pictures, files and links this person sent in the chat. */
  onShowFrom?: (authorId: number) => void;
}) {
  const { tr, lang, dateTime, num } = useFmt();
  // The page's direction, given back to the bubble (the row itself is laid out left to right).
  const pageDir = lang === "ar" ? "rtl" : "ltr";
  const mine = m.author_id === me;
  const choosing = checked !== undefined;
  const [menu, setMenu] = useState<Pressed | null>(null);
  const [allEmoji, setAllEmoji] = useState(false);
  const [viewing, setViewing] = useState<number | null>(null);
  const [whoSaw, setWhoSaw] = useState(false);
  const pull = usePull(act.reply && !choosing && !m.deleted ? () => act.reply!(m) : undefined);
  // In a server's channel: its own emoji (":lgtm:") are drawn too.
  const shelf = useServerEmoji();
  const nudge = nudgeOf(m);
  const big = !!m.body && !nudge && onlyEmojiWith(withoutMark(m.body), shelf?.byName ?? NO_NAMES);
  const { voices, pictures, texts, others } = filesOf(m);
  const author = people.get(m.author_id);
  const nameOf = (id: number) => {
    const u = people.get(id);
    return u ? (lang === "en" && u.name_en ? u.name_en : u.name) : "-";
  };
  const name = nameOf(m.author_id);
  const reacted = !!m.reactions?.length;
  // Nothing in it: its file is on its way, or never came. Who sends it from here knows which (`file`).
  const waits = missingFile(m) && (file ?? missingFile(m));
  const words = m.deleted || !!waits || (!!m.body && !big && !nudge);
  // Only a few emoji, large and with no bubble; only pictures, with the time written on them.
  const bare = big && !m.files.length && !m.reply_to && !m.forwarded && !post;
  const onlyPictures = pictures.length > 0 && pictures.length === m.files.length && !m.body && !reacted && !post;
  // The time stands at the end of the last line of words; with nothing written, or under reactions, on a line of its own.
  const inline = words && !reacted && !post;

  const openMenu = (e: React.MouseEvent) => {
    const el = e.target as Element;
    if (choosing || el.closest("dialog, .cm-out")) return;
    // A finger held on words chooses them, on a picture or a link shows the phone's own menu; a tap opens this one.
    if (e.type === "contextmenu" && byFinger(e)) return;
    e.preventDefault();
    const chosen = window.getSelection();
    setMenu({
      spot: spotAt(e),
      link: el.closest<HTMLAnchorElement>("a[href^='http']")?.href,
      picture: el.closest(".cm-pics button")?.querySelector("img")?.src,
      words: chosen && !chosen.isCollapsed && e.currentTarget.contains(chosen.anchorNode) ? chosen.toString().trim() : undefined,
    });
  };

  const meta = (
    // The outer one stands at the end of the words, whichever way they run; the inner one reads as the page does.
    <span title={dateTime(m.created_at)} className="cm-meta">
      <span dir={pageDir}>
        {m.pinned && (
          <span title={tr("مثبّتة", "Pinned")}>
            <Pin size={11} aria-hidden="true" />
            <span className="sr-only">{tr("مثبّتة", "Pinned")}</span>
          </span>
        )}
        {m.edited_at && !m.deleted && <span title={dateTime(m.edited_at)}>{tr("عُدّلت", "edited")}</span>}
        <time dateTime={m.created_at}>{clockOf(m.created_at, lang)}</time>
        {mine && !m.deleted && !post && waits !== "lost" && <Ticks pending={m.id < 0 || waits === "sending"} seen={seen} onOpen={() => setWhoSaw(true)} />}
      </span>
    </span>
  );

  return (
    // Everything a press on the row does is also on a real button: the ⋯ and reply buttons beside the bubble.
    // eslint-disable-next-line jsx-a11y/click-events-have-key-events, jsx-a11y/no-noninteractive-element-interactions
    <li
      id={`msg-${m.id}`}
      // Laid out left to right in both languages, so my bubbles are always on the right (Yasser, 19 December 2026: "the
      // sender always from the right and the other person from the left").
      dir="ltr"
      // The site's own right-click menu leaves this one to its own (shared/shell/site-menu.tsx).
      data-own-menu=""
      data-side={post ? "post" : mine ? "mine" : "theirs"}
      data-first={!grouped || undefined}
      data-last={last || undefined}
      data-flash={flash || undefined}
      data-choosing={choosing || undefined}
      data-checked={checked || undefined}
      data-open={!!menu || undefined}
      className="cm-row"
      {...pull}
      onContextMenu={openMenu}
      onClick={(e) => {
        const el = e.target as Element;
        if (!byFinger(e) || el.closest(OWN_PRESS) || !el.closest(".cm-bubble") || !window.getSelection()?.isCollapsed) return;
        openMenu(e);
      }}
      onDoubleClick={(e) => {
        const el = e.target as Element;
        // On the words it chooses a word, as anywhere.
        if (choosing || m.deleted || !act.reply || byFinger(e) || el.closest(`${OWN_PRESS}, .cm-text, pre`)) return;
        window.getSelection()?.removeAllRanges();
        act.reply(m);
      }}
    >
      {choosing && (
        <button type="button" role="checkbox" aria-checked={checked} aria-label={tr(`حدّد رسالة ${name}: ${messageSummary(m, tr)}`, `Select ${name}'s message: ${messageSummary(m, tr)}`)} onClick={onCheck} className="cm-check">
          <span aria-hidden="true">
            <Check size={14} strokeWidth={3} />
          </span>
        </button>
      )}

      {names && !mine && !post && (
        // The writer's picture beside the last message of a run; it opens their card, like Discord (in the chat page),
        // or what they shared here.
        <span className="cm-face">
          {last && author && (
            <PersonCardButton
              person={author}
              className="cm-face-button"
              fallback={
                onShowFrom ? (
                  <button type="button" onClick={() => onShowFrom(m.author_id)} aria-label={tr(`مشاركات ${name} في المحادثة`, `What ${name} shared in this chat`)} className="cm-face-button">
                    <Avatar user={author} size="sm" className="size-8" />
                  </button>
                ) : (
                  <Avatar user={author} size="sm" className="size-8" />
                )
              }
            >
              <Avatar user={author} size="sm" className="size-8" />
            </PersonCardButton>
          )}
        </span>
      )}

      <div data-pictures={(pictures.length > 0 && !post) || undefined} className="cm-wrap">
        <div dir={pageDir} data-bare={bare || undefined} className={cn("cm-bubble", post && "post-card")}>
          <p className={cn("cm-name", (grouped || post || mine || !names) && "sr-only")}>
            <b>
              {author ? (
                <PersonCardButton person={author} label={name} className="font-semibold hover:underline" fallback={<PersonName person={author} />}>
                  {name}
                </PersonCardButton>
              ) : (
                name
              )}
              {author && <SpecialBadge person={author} />}
            </b>
            {/* What the person does (Yasser, 14 December 2026: "so I know what they are"): in their card for the eye. */}
            {author?.title && (
              <span dir="auto" className="sr-only">
                {author.title}
              </span>
            )}
          </p>

          {m.forwarded && !m.deleted && (
            <p className="cm-forwarded">
              <Forward size={13} aria-hidden="true" className="shrink-0 rtl:-scale-x-100" />
              <span className="truncate">
                {tr("محوّلة من ", "Forwarded from ")}
                <bdi className="font-semibold">{nameOf(m.forwarded.author_id)}</bdi>
              </span>
            </p>
          )}

          {/* The message this one answers: a press shows it (older ones load first). */}
          {m.reply_to && (
            <button type="button" onClick={() => onJump?.(m.reply_to!)} aria-label={replied && `${nameOf(replied.author_id)}: ${messageSummary(replied, tr)}`} className="cm-quote">
              {replied ? (
                <>
                  <b>{nameOf(replied.author_id)}</b>
                  <bdi>{messageSummary(replied, tr)}</bdi>
                </>
              ) : (
                <span>{tr("ردّ على رسالة أقدم، اضغط لعرضها", "A reply to an older message: press to show it")}</span>
              )}
            </button>
          )}

          {pictures.length > 0 && <MessagePictures pictures={pictures} onView={setViewing} />}
          {voices.map((f) => (
            <VoiceNote
              key={f.id}
              id={f.id}
              src={stableUrl(f.url)}
              duration={f.voice!.duration_s}
              peaks={f.voice!.peaks}
              tone="bubble"
              heardBy={mine ? undefined : me}
              download={{ name: f.name, size: f.size }}
            />
          ))}
          {texts.map((f) => (
            <TextFilePreview key={f.id} file={f} url={stableUrl(f.url)} />
          ))}
          {others.length > 0 && <MessageFiles files={others} />}

          {m.deleted ? (
            <div className="cm-text is-deleted">
              <p>
                <Ban size={14} aria-hidden="true" className="me-1.5 inline align-[-0.15em]" />
                {tr("حُذفت هذه الرسالة", "This message was deleted")}
              </p>
              {inline && meta}
            </div>
          ) : waits ? (
            <div className="cm-text is-waiting">
              <p>
                {waits === "lost" ? <FileX size={14} aria-hidden="true" className="me-1.5 inline align-[-0.15em]" /> : <Paperclip size={14} aria-hidden="true" className="me-1.5 inline align-[-0.15em]" />}
                {waits === "lost" ? tr("لم يصل الملف", "The file did not arrive") : tr("يُرسل ملفاً…", "Sending a file…")}
              </p>
              {inline && meta}
            </div>
          ) : nudge ? (
            // "Look, I am talking to you": the emoji shakes in its ring, and its word is under it (nudge.ts).
            <div className="cm-nudge">
              <NudgeRing emoji={nudge} />
              <p>
                <span className="sr-only">{mine ? tr("تنبيه منك: ", "Your nudge: ") : tr("تنبيه لك: ", "A nudge for you: ")}</span>
                {nudgeWord(nudge, tr)}
              </p>
            </div>
          ) : big ? (
            // One to three emoji and nothing else: large. No letters to take a direction from, so it follows the page.
            <p className="text-4xl leading-tight">
              <MessageText m={m} people={people} />
            </p>
          ) : m.body ? (
            // The words' own direction (an English message in the Arabic site), which the time at their end follows.
            <div dir="auto" className="cm-text">
              <p>
                <MessageText m={m} people={people} />
              </p>
              {inline && meta}
            </div>
          ) : null}

          {(reacted || post || !inline) && (
            <div className={cn("cm-foot", onlyPictures && "is-over", voices.length > 0 && !words && !reacted && "is-beside")}>
              {reacted && (
                <ul aria-label={tr("التفاعلات", "Reactions")} className="flex flex-wrap gap-1">
                  {m.reactions!.map((x) => (
                    <ReactionChip key={x.emoji} reaction={x} me={me} people={people} faces={names && !post} disabled={!act.react} onToggle={() => act.react?.(m, x.user_ids.includes(me) ? null : x.emoji)} />
                  ))}
                </ul>
              )}
              {post ? (
                // The foot of a post, like Telegram's: who wrote it, how many have seen it (only special members get the
                // count, docs/backend.md 11e), and the time.
                <span className="flex min-w-0 flex-1 basis-40 items-center justify-end gap-2.5">
                  <span dir="auto" className="me-auto min-w-0 truncate text-xs text-muted">
                    {name}
                  </span>
                  {seen && seen.seen.length + seen.waiting.length > 0 && (
                    <span className="cm-meta" title={tr("المشاهدات", "Views")}>
                      <Eye size={13} aria-hidden="true" />
                      <span className="sr-only">{tr("المشاهدات:", "Views:")}</span>
                      {num(seen.seen.length)}
                    </span>
                  )}
                  {meta}
                </span>
              ) : (
                meta
              )}
            </div>
          )}
        </div>

        {/* On a computer, beside the bubble while the mouse is on the row. On a phone a tap opens the menu, which has all
            of this, so they are there for a screen reader only. */}
        {!choosing && (
          <div dir={pageDir} className="cm-tools">
            {!m.deleted && act.react && (
              <button type="button" onClick={(e) => setMenu({ spot: spotUnder(e.currentTarget), only: "react" })} aria-expanded={menu?.only === "react"} aria-label={tr(`تفاعل مع رسالة ${name}`, `React to ${name}'s message`)} title={tr("تفاعل", "React")}>
                <SmilePlus size={16} aria-hidden="true" />
              </button>
            )}
            {!m.deleted && act.reply && (
              <button type="button" onClick={() => act.reply!(m)} aria-label={tr(`ردّ على رسالة ${name}`, `Reply to ${name}`)} title={tr("ردّ", "Reply")}>
                <Reply size={16} aria-hidden="true" className="rtl:-scale-x-100" />
              </button>
            )}
            {act.remove && (
              <button type="button" onClick={(e) => setMenu({ spot: spotUnder(e.currentTarget) })} aria-haspopup="menu" aria-expanded={!!menu && !menu.only} aria-label={tr("خيارات الرسالة", "Message options")} title={tr("خيارات الرسالة", "Message options")}>
                <MoreHorizontal size={16} aria-hidden="true" />
              </button>
            )}
          </div>
        )}
      </div>

      {/* Shows as the message is pulled to the left with a finger. */}
      <span aria-hidden="true" className="cm-pull">
        <Reply size={17} className="-scale-x-100" />
      </span>

      {menu && <MessageMenu m={m} me={me} act={act} at={menu} onClose={() => setMenu(null)} onOtherEmoji={() => setAllEmoji(true)} />}
      {allEmoji && (
        <Dialog open onClose={() => setAllEmoji(false)} title={tr("تفاعل برمز", "React with an emoji")}>
          <div className="-mx-1 overflow-hidden rounded-xl border border-line">
            <EmojiPanel
              onPick={(e) => {
                setAllEmoji(false);
                act.react?.(m, e);
              }}
            />
          </div>
        </Dialog>
      )}
      {whoSaw && seen && <SeenDialog seen={seen} people={people} onClose={() => setWhoSaw(false)} />}
      {pictures.length > 0 && (
        <ImageViewer
          images={pictures.map((f) => ({ id: f.id, url: stableUrl(f.url), name: readableName(f.name), size: f.size, caption: `${name} · ${dateTime(m.created_at)}` }))}
          index={viewing}
          onIndex={setViewing}
          onClose={() => setViewing(null)}
        />
      )}
    </li>
  );
}
