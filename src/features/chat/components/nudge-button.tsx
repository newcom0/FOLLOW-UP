import { Vibrate } from "lucide-react";
import { useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import type { User } from "@/shared/api/types";
import { useFmt } from "@/shared/lib/i18n";
import { cn } from "@/shared/lib/utils";
import { Button, emojiSrc, errorText, IconButton, useToast } from "@/shared/ui";
import { chatApi } from "../api";
import { nudgeBody, NUDGES } from "../nudge";
import { startWait, useNudgeWait } from "../nudge-wait";
import { NudgePanel } from "./nudge-panel";

/**
 * Escape or a press outside closes the panel; Escape gives the focus back to the button. It is no taller than the room in
 * the window it stands in (what doesn't fit scrolls). `over`: it opens upwards.
 */
function usePanel(over = false) {
  const [open, setOpen] = useState(false);
  const button = useRef<HTMLDivElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  const id = useId();
  useEffect(() => {
    if (!open) return;
    const away = (e: PointerEvent) => {
      const t = e.target as Node;
      if (!panel.current?.contains(t) && !button.current?.contains(t)) setOpen(false);
    };
    const esc = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      e.preventDefault();
      setOpen(false);
      button.current?.querySelector("button")?.focus();
    };
    document.addEventListener("pointerdown", away);
    document.addEventListener("keydown", esc);
    return () => {
      document.removeEventListener("pointerdown", away);
      document.removeEventListener("keydown", esc);
    };
  }, [open]);
  useLayoutEffect(() => {
    const p = panel.current;
    const box = p?.parentElement?.closest(over ? ".overflow-hidden" : "dialog, [data-map-window]")?.getBoundingClientRect();
    if (!open || !p || !box) return;
    const at = p.getBoundingClientRect();
    p.style.maxHeight = `${over ? Math.max(140, at.bottom - box.top - 4) : Math.max(240, box.bottom - at.top - 10)}px`;
  }, [open, over]);
  return { open, setOpen, button, panel, id };
}

/** The panel's pictures, asked for when the pointer or the keyboard reaches its button, so they are there with their words. */
const warm = () => {
  for (const { emoji } of NUDGES) new Image().src = emojiSrc(emoji);
};

const useName = () => {
  const { lang } = useFmt();
  return (u: User) => (lang === "en" && u.name_en ? u.name_en : u.name);
};

/** In the message box of a private chat: the panel opens over the box, like the emoji's. `onPick` sends it there. */
export function NudgeButton({ person, onPick }: { person: User; onPick: (emoji: string) => void }) {
  const { tr } = useFmt();
  const name = useName()(person);
  const waiting = useNudgeWait(person.id);
  const { open, setOpen, button, panel, id } = usePanel(true);

  return (
    <div ref={button} onPointerEnter={warm} onFocus={warm} className="shrink-0">
      <IconButton
        label={waiting ? tr("أُرسل التنبيه. انتظر قليلاً قبل تنبيه آخر", "Nudge sent. Wait a little before another") : tr(`نبّه ${name}`, `Nudge ${name}`)}
        aria-expanded={open}
        aria-controls={open ? id : undefined}
        aria-disabled={waiting || undefined}
        onClick={() => !waiting && setOpen(!open)}
        className={cn("size-11 bg-transparent max-sm:w-10 aria-disabled:cursor-default aria-disabled:opacity-40", open && "text-accent")}
      >
        <Vibrate size={21} aria-hidden="true" />
      </IconButton>
      {open && (
        <div ref={panel} id={id} role="dialog" aria-label={tr(`نبّه ${name}`, `Nudge ${name}`)} className="absolute end-0 bottom-full z-20 mb-2 w-[min(21rem,calc(100vw-2rem))] overflow-y-auto overscroll-contain rounded-2xl border border-line bg-pop shadow-xl">
          <NudgePanel
            person={person}
            onPick={(e) => {
              setOpen(false);
              onPick(e);
            }}
          />
        </div>
      )}
    </div>
  );
}

/**
 * On someone's profile, beside the button that opens their chat: nudges them without leaving the page. The panel stands
 * under the buttons, in the page itself, so no window cuts it.
 */
export function NudgePerson({ person }: { person: User }) {
  const { tr } = useFmt();
  const toast = useToast();
  const name = useName()(person);
  const waiting = useNudgeWait(person.id);
  const { open, setOpen, button, panel, id } = usePanel();

  const send = async (emoji: string) => {
    setOpen(false);
    const takeBack = startWait(person.id);
    try {
      const chat = await chatApi.startDirect(person.id);
      await chatApi.send(chat.key, { body: nudgeBody(emoji) });
      toast(tr(`أُرسل التنبيه إلى ${name} ${emoji}`, `${name} was nudged ${emoji}`));
    } catch (e) {
      takeBack();
      toast(errorText(e, tr), "danger");
    }
  };

  return (
    <>
      <div ref={button} onPointerEnter={warm} onFocus={warm}>
        <Button variant="secondary" aria-expanded={open} aria-controls={open ? id : undefined} disabled={waiting} onClick={() => setOpen(!open)}>
          <Vibrate size={16} aria-hidden="true" />
          {waiting ? tr("أُرسل التنبيه", "Nudged") : tr("تنبيه", "Nudge")}
        </Button>
      </div>
      {open && (
        <div ref={panel} id={id} role="dialog" aria-label={tr(`نبّه ${name}`, `Nudge ${name}`)} className="w-full max-w-[21rem] basis-full overflow-y-auto overscroll-contain rounded-2xl border border-line bg-pop">
          <NudgePanel person={person} onPick={(e) => void send(e)} />
        </div>
      )}
    </>
  );
}
