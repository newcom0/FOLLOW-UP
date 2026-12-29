import { CheckCheck, CheckCircle2, Copy, ExternalLink, Forward, Image as ImageIcon, Link2, PencilLine, Pin, PinOff, Plus, Reply, Trash2 } from "lucide-react";
import { copyImage } from "@/shared/lib/clipboard";
import { useFmt } from "@/shared/lib/i18n";
import { stableUrl } from "@/shared/lib/stable-url";
import { cn } from "@/shared/lib/utils";
import { Emoji, useToast } from "@/shared/ui";
import { withoutMark } from "../nudge";
import { QUICK_REACTIONS } from "../rules";
import type { Message } from "../types";
import { ChatMenu, type MenuItem, type Spot } from "./chat-menu";
import { filesOf } from "./message-files";

/** What this person may do with a message; one that is missing isn't offered. */
export interface MessageActions {
  reply?: (m: Message) => void;
  /** With an emoji, or null to take one's own reaction away. */
  react?: (m: Message, emoji: string | null) => void;
  edit?: (m: Message) => void;
  pin?: (m: Message) => void;
  forward?: (m: Message) => void;
  select?: (m: Message) => void;
  /** Asks how first: for me, or for everyone. */
  remove?: (m: Message) => void;
}

/** What was pressed: where, and the link, picture or chosen words under it. */
export interface Pressed {
  spot: Spot;
  link?: string;
  picture?: string;
  words?: string;
  /** The smile button: only the reactions. */
  only?: "react";
}

const ICON = 17;

/** A message's menu, like Telegram's: the quick reactions on top, then everything one can do with it. */
export function MessageMenu({ m, me, act, at, onClose, onOtherEmoji }: { m: Message; me: number; act: MessageActions; at: Pressed; onClose: () => void; onOtherEmoji: () => void }) {
  const { tr } = useFmt();
  const toast = useToast();
  const myReaction = m.reactions?.find((x) => x.user_ids.includes(me))?.emoji;
  const live = !m.deleted;
  const copy = (text: string, said: string) => () => void navigator.clipboard?.writeText(text).then(() => toast(said), () => {});
  const pictures = live ? filesOf(m).pictures : [];
  const picture = at.picture ?? (pictures.length === 1 ? stableUrl(pictures[0].url) : undefined);

  const items: (MenuItem | false | undefined)[] = [
    live && act.reply && { key: "reply", label: tr("ردّ", "Reply"), icon: <Reply size={ICON} className="rtl:-scale-x-100" />, run: () => act.reply!(m) },
    at.link !== undefined && { key: "open", label: tr("افتح في لسان جديد", "Open in a new tab"), icon: <ExternalLink size={ICON} />, run: () => window.open(at.link, "_blank", "noopener") },
    at.link !== undefined && { key: "link", label: tr("انسخ الرابط", "Copy the link"), icon: <Link2 size={ICON} />, run: copy(at.link, tr("نُسخ الرابط", "Link copied")) },
    !!at.words && { key: "words", label: tr("انسخ المحدّد", "Copy the selected text"), icon: <Copy size={ICON} />, run: copy(at.words, tr("نُسخ النص", "Text copied")) },
    live && !at.words && !!m.body && { key: "copy", label: tr("انسخ النص", "Copy the text"), icon: <Copy size={ICON} />, run: copy(withoutMark(m.body), tr("نُسخ النص", "Text copied")) },
    !!picture && {
      key: "picture",
      label: tr("انسخ الصورة", "Copy the picture"),
      icon: <ImageIcon size={ICON} />,
      run: () => void copyImage(picture).then(() => toast(tr("نُسخت الصورة", "Picture copied")), () => toast(tr("تعذّر نسخ الصورة", "Couldn't copy the picture"))),
    },
    live && act.edit && { key: "edit", label: tr("عدّل الرسالة…", "Edit the message…"), icon: <PencilLine size={ICON} />, run: () => act.edit!(m) },
    live && act.pin && {
      key: "pin",
      label: m.pinned ? tr("ألغِ التثبيت", "Unpin") : tr("ثبّت الرسالة…", "Pin the message…"),
      icon: m.pinned ? <PinOff size={ICON} /> : <Pin size={ICON} />,
      run: () => act.pin!(m),
    },
    live && act.forward && { key: "forward", label: tr("حوّل الرسالة…", "Forward the message…"), icon: <Forward size={ICON} className="rtl:-scale-x-100" />, run: () => act.forward!(m) },
    act.select && { key: "select", label: tr("حدّد", "Select"), icon: <CheckCircle2 size={ICON} />, run: () => act.select!(m) },
    act.remove && { key: "delete", label: tr("احذف الرسالة…", "Delete the message…"), icon: <Trash2 size={ICON} />, danger: true, run: () => act.remove!(m) },
  ];

  return (
    <ChatMenu spot={at.spot} label={tr("خيارات الرسالة", "Message options")} items={at.only ? [] : items.filter((x) => !!x)} onClose={onClose}>
      {live && act.react && (
        <div role="group" aria-label={tr("اختر تفاعلاً", "Pick a reaction")} className="cm-quick">
          {QUICK_REACTIONS.map((e) => (
            <button
              key={e}
              type="button"
              onClick={() => {
                onClose();
                act.react!(m, myReaction === e ? null : e);
              }}
              aria-label={e}
              aria-pressed={myReaction === e}
            >
              <Emoji emoji={e} className="size-6 align-baseline" />
            </button>
          ))}
          <button
            type="button"
            onClick={() => {
              onClose();
              onOtherEmoji();
            }}
            aria-label={tr("رمز آخر", "Another emoji")}
          >
            <Plus size={18} aria-hidden="true" />
          </button>
        </div>
      )}
    </ChatMenu>
  );
}

/** Choosing several messages: the bar that stands in the writing box's place. */
export function SelectBar({ count, onCancel, onCopy, onForward, onDelete }: { count: number; onCancel: () => void; onCopy?: () => void; onForward?: () => void; onDelete?: () => void }) {
  const { tr, num } = useFmt();
  const button = "flex h-11 items-center gap-2 rounded-xl px-3 text-sm font-medium transition-colors hover:bg-chip disabled:pointer-events-none disabled:opacity-40";
  return (
    <div role="toolbar" aria-label={tr("الرسائل المحدّدة", "Selected messages")} className="flex min-h-16 items-center gap-1 border-t border-line bg-card px-2">
      <p role="status" className="flex min-w-0 flex-1 items-center gap-2 px-2 text-sm font-semibold">
        <CheckCheck size={17} aria-hidden="true" className="shrink-0 text-muted" />
        {tr(`المحدّدة: ${num(count)}`, `${count} selected`)}
      </p>
      {onCopy && (
        <button type="button" onClick={onCopy} disabled={!count} className={button}>
          <Copy size={17} aria-hidden="true" />
          <span className="max-sm:sr-only">{tr("انسخ", "Copy")}</span>
        </button>
      )}
      {onForward && (
        <button type="button" onClick={onForward} disabled={!count} className={button}>
          <Forward size={17} aria-hidden="true" className="rtl:-scale-x-100" />
          <span className="max-sm:sr-only">{tr("حوّل", "Forward")}</span>
        </button>
      )}
      {onDelete && (
        <button type="button" onClick={onDelete} disabled={!count} className={cn(button, "text-danger")}>
          <Trash2 size={17} aria-hidden="true" />
          <span className="max-sm:sr-only">{tr("احذف", "Delete")}</span>
        </button>
      )}
      <button type="button" onClick={onCancel} className={button}>
        {tr("إلغاء", "Cancel")}
      </button>
    </div>
  );
}
