import { Bell, BellOff, Check } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { useFmt } from "@/shared/lib/i18n";
import { cn } from "@/shared/lib/utils";
import { errorText, IconButton } from "@/shared/ui";
import { chatApi } from "../api";
import { isMuted } from "../rules";
import type { Conversation, MuteFor } from "../types";

/**
 * Mute a chat or a group for this person (the client, 29 November 2026): for 8 hours, a week, or always. A muted chat
 * makes no sound, shows no alert and sends no push for its messages; it still counts its unread messages in the list,
 * and an @mention still reaches the person. The bell button in the chat's header shows whether it is muted.
 */
export function MuteButton({ chat, onChanged }: { chat: Conversation; onChanged: () => void }) {
  const { tr, dateTime } = useFmt();
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  const box = useRef<HTMLDivElement>(null);
  const muted = isMuted(chat);

  // A press outside or Escape closes the menu (the focus goes back to the bell).
  useEffect(() => {
    if (!open) return;
    const away = (e: PointerEvent) => {
      if (!box.current?.contains(e.target as Node)) setOpen(false);
    };
    const esc = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      e.preventDefault(); // this menu only, not the window under it
      setOpen(false);
      box.current?.querySelector("button")?.focus();
    };
    document.addEventListener("pointerdown", away);
    document.addEventListener("keydown", esc);
    return () => {
      document.removeEventListener("pointerdown", away);
      document.removeEventListener("keydown", esc);
    };
  }, [open]);

  const choose = async (length: MuteFor) => {
    setBusy(true);
    setError(undefined);
    try {
      await chatApi.mute(chat.key, length);
      setOpen(false);
      onChanged();
    } catch (e) {
      setError(errorText(e, tr));
    } finally {
      setBusy(false);
    }
  };

  const OPTIONS: { length: Exclude<MuteFor, null>; label: string }[] = [
    { length: "8h", label: tr("8 ساعات", "8 hours") },
    { length: "1w", label: tr("أسبوع", "A week") },
    { length: "always", label: tr("دائماً", "Always") },
  ];

  return (
    <div ref={box} className="relative shrink-0">
      <IconButton
        label={muted ? tr("المحادثة مكتومة: غيّر أو ألغِ الكتم", "This chat is muted: change or unmute") : tr("اكتم المحادثة", "Mute this chat")}
        aria-expanded={open}
        aria-haspopup="menu"
        onClick={() => setOpen(!open)}
        className={cn("bg-transparent", muted && "text-accent")}
      >
        {muted ? <BellOff size={18} aria-hidden="true" /> : <Bell size={18} aria-hidden="true" />}
      </IconButton>
      {open && (
        <div role="menu" aria-label={tr("كتم المحادثة", "Mute the chat")} className="absolute end-0 top-full z-30 mt-1 flex w-56 flex-col rounded-xl border border-line bg-pop p-1 shadow-xl">
          <p className="px-2.5 pt-1.5 pb-1 text-xs text-muted">
            {muted
              ? chat.muted?.until
                ? tr(`مكتومة حتى ${dateTime(chat.muted.until)}`, `Muted until ${dateTime(chat.muted.until)}`)
                : tr("مكتومة دائماً", "Muted always")
              : tr("لا صوت ولا تنبيه لرسائلها، لمدة:", "No sound or alert for its messages, for:")}
          </p>
          {OPTIONS.map((o) => (
            <button
              key={o.length}
              type="button"
              role="menuitem"
              disabled={busy}
              onClick={() => choose(o.length)}
              className="flex items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-start text-sm hover:bg-chip disabled:opacity-60"
            >
              {muted ? tr(`اكتمها ${o.label}`, `Mute for ${o.label.toLowerCase()}`) : o.label}
              {muted && o.length === "always" && !chat.muted?.until && <Check size={14} aria-hidden="true" className="text-accent" />}
            </button>
          ))}
          {muted && (
            <button type="button" role="menuitem" disabled={busy} onClick={() => choose(null)} className="mt-1 flex items-center gap-2 rounded-lg border-t border-line px-2.5 py-2 text-start text-sm font-medium text-accent-ink hover:bg-chip disabled:opacity-60">
              <Bell size={14} aria-hidden="true" />
              {tr("ألغِ الكتم", "Unmute")}
            </button>
          )}
          <p className="px-2.5 pt-1 pb-1.5 text-[11px] leading-snug text-faint">{tr("يصلك ذكر اسمك (@) حتى في المحادثة المكتومة.", "An @mention still reaches you in a muted chat.")}</p>
          {error && (
            <p role="alert" className="px-2.5 pb-1.5 text-xs text-danger">
              {error}
            </p>
          )}
        </div>
      )}
    </div>
  );
}
