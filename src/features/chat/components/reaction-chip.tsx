import { useEffect, useRef, useState } from "react";
import type { User } from "@/shared/api/types";
import { useFmt } from "@/shared/lib/i18n";
import { cn } from "@/shared/lib/utils";
import { Avatar, PersonName } from "@/shared/ui";
import { AnyEmoji } from "./custom-emoji";
import type { Reaction } from "../types";

const HOVER_OPEN = 280;
const HOVER_CLOSE = 160;
const LONG_PRESS = 450;

/**
 * One emoji under a message, with how many reacted with it. A press adds or takes away one's own reaction. Who reacted
 * (the client, 29 November 2026: "when I put the mouse on a react emoji it shows me who, name and pic; on mobile press
 * and hold"): a card with each person's picture and name (the name opens their page) shows while the mouse rests on
 * the emoji, while the keyboard is on it, or after a long press on a phone (then a tap anywhere else closes it).
 */
export function ReactionChip({ reaction, me, people, faces, disabled, onToggle }: { reaction: Reaction; me: number; people: Map<number, User>; /** Up to three people show by their pictures, more by their number (a group). */ faces?: boolean; disabled: boolean; onToggle: () => void }) {
  const { tr, lang, num } = useFmt();
  const [open, setOpen] = useState(false);
  const [below, setBelow] = useState(false);
  const box = useRef<HTMLLIElement>(null);
  const timer = useRef<number | undefined>(undefined);
  const pressed = useRef(false);
  const byTouch = useRef(false);
  const [flip, setFlip] = useState(false);
  const mine = reaction.user_ids.includes(me);
  const nameOf = (u?: User) => (u ? (lang === "en" && u.name_en ? u.name_en : u.name) : "-");
  const names = reaction.user_ids.map((id) => (id === me ? tr("أنت", "you") : nameOf(people.get(id)))).join(tr("، ", ", "));

  const clear = () => window.clearTimeout(timer.current);
  const show = () => {
    // Below the emoji when there is no room above it inside the scrolling list of messages (the first ones).
    const el = box.current;
    if (el) {
      let scroller: HTMLElement | null = el.parentElement;
      while (scroller && !/(auto|scroll)/.test(getComputedStyle(scroller).overflowY)) scroller = scroller.parentElement;
      const room = scroller ? scroller.getBoundingClientRect() : { top: 0, left: 0, right: window.innerWidth };
      const chip = el.getBoundingClientRect();
      setBelow(chip.top - room.top < 230);
      // The card (240px) grows from the chip toward the reading end; when that side has no room inside the chat
      // (a message on the far side), it grows the other way instead of being cut off (Yasser, 19 December 2026).
      const rtl = getComputedStyle(el).direction === "rtl";
      setFlip(rtl ? chip.right - 240 < room.left : chip.left + 240 > room.right);
    }
    setOpen(true);
  };
  useEffect(() => clear, []);

  // Opened by a long press: a tap anywhere else, or Escape, closes it.
  useEffect(() => {
    if (!open || !byTouch.current) return;
    const away = (e: PointerEvent) => {
      if (!box.current?.contains(e.target as Node)) setOpen(false);
    };
    const esc = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      e.preventDefault(); // this card only, not the window under it
      setOpen(false);
    };
    document.addEventListener("pointerdown", away);
    document.addEventListener("keydown", esc);
    return () => {
      document.removeEventListener("pointerdown", away);
      document.removeEventListener("keydown", esc);
    };
  }, [open]);

  return (
    <li
      ref={box}
      className="relative"
      onPointerEnter={(e) => {
        if (e.pointerType !== "mouse") return;
        byTouch.current = false;
        clear();
        timer.current = window.setTimeout(show, HOVER_OPEN);
      }}
      onPointerLeave={(e) => {
        if (e.pointerType !== "mouse") return;
        clear();
        timer.current = window.setTimeout(() => setOpen(false), HOVER_CLOSE);
      }}
    >
      <button
        type="button"
        onClick={(e) => {
          // The end of a long press isn't a press: the card stays open, the reaction stays as it was.
          if (pressed.current) {
            e.preventDefault();
            pressed.current = false;
            return;
          }
          onToggle();
        }}
        onPointerDown={(e) => {
          if (e.pointerType === "mouse") return;
          pressed.current = false;
          clear();
          timer.current = window.setTimeout(() => {
            pressed.current = true;
            byTouch.current = true;
            navigator.vibrate?.(12);
            show();
          }, LONG_PRESS);
        }}
        onPointerUp={(e) => e.pointerType !== "mouse" && clear()}
        // Scrolling the chat (or the finger moving away) is not a long press.
        onPointerCancel={clear}
        onContextMenu={(e) => e.preventDefault()}
        onFocus={(e) => e.currentTarget.matches(":focus-visible") && show()}
        onBlur={(e) => {
          if (!byTouch.current && !box.current?.contains(e.relatedTarget as Node)) setOpen(false);
        }}
        disabled={disabled}
        aria-pressed={mine}
        aria-expanded={open}
        aria-label={tr(`${reaction.emoji} ${num(reaction.user_ids.length)}: ${names}`, `${reaction.emoji} ${reaction.user_ids.length}: ${names}`)}
        className={cn(
          "relative flex h-7 touch-manipulation items-center gap-1.5 rounded-full px-2 transition-colors select-none [-webkit-touch-callout:none] pointer-coarse:before:absolute pointer-coarse:before:-inset-x-0.5 pointer-coarse:before:-inset-y-1.5",
          mine ? "bg-accent text-on-accent" : "bg-chip text-text hover:bg-text/15",
        )}
      >
        <span aria-hidden="true" className="flex text-[15px] leading-none">
          <AnyEmoji emoji={reaction.emoji} className="size-[18px] align-baseline" />
        </span>
        {faces && reaction.user_ids.length <= 3 ? (
          <span aria-hidden="true" className="-me-1 flex -space-x-1.5 rtl:space-x-reverse">
            {reaction.user_ids.map((id) => {
              const u = people.get(id);
              return u && <Avatar key={id} user={u} size="sm" className="size-5 text-[9px]" />;
            })}
          </span>
        ) : (
          <span aria-hidden="true" className="text-xs font-semibold tabular-nums">
            {num(reaction.user_ids.length)}
          </span>
        )}
      </button>

      {open && (
        <div
          role="group"
          aria-label={tr(`من تفاعل بـ ${reaction.emoji}`, `Who reacted ${reaction.emoji}`)}
          className={cn(
            // cm-out: its own colours, not my bubble's (app/chat.css).
            "cm-out absolute z-40 flex w-60 max-w-[calc(100vw-2rem)] flex-col rounded-xl border border-line bg-pop py-1.5 text-text shadow-xl",
            flip ? "end-0" : "start-0",
            below ? "top-full mt-1.5" : "bottom-full mb-1.5",
          )}
        >
          <p className="flex items-center gap-2 border-b border-line px-3 pt-1 pb-2 text-xs text-muted">
            <span aria-hidden="true" className="flex text-xl leading-none">
              <AnyEmoji emoji={reaction.emoji} className="size-6 align-baseline" />
            </span>
            {tr(`عدد المتفاعلين: ${num(reaction.user_ids.length)}`, `${reaction.user_ids.length} reacted`)}
          </p>
          <ul className="flex max-h-60 flex-col overflow-y-auto px-1 pt-1">
            {/* Me first, then the others in the order they reacted. */}
            {[...reaction.user_ids].sort((a, b) => Number(b === me) - Number(a === me)).map((id) => {
              const u = people.get(id);
              return (
                <li key={id} className="relative flex items-center gap-2.5 rounded-lg px-2 py-1.5 text-sm hover:bg-chip">
                  {u ? <Avatar user={u} size="sm" className="size-7" /> : <span className="size-7 rounded-full bg-chip" />}
                  <span className="min-w-0 flex-1 truncate font-medium">{u ? <PersonName person={u} cover /> : "-"}</span>
                  {id === me && <span className="shrink-0 text-xs text-muted">{tr("أنت", "You")}</span>}
                </li>
              );
            })}
          </ul>
        </div>
      )}
    </li>
  );
}
