import { Clock3, Smile } from "lucide-react";
import { useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import { useFmt } from "@/shared/lib/i18n";
import { cn } from "@/shared/lib/utils";
import { Emoji, IconButton } from "@/shared/ui";
import { EMOJI_GROUPS, readRecent, saveRecent, withRecent } from "../emoji";
import { CustomEmoji, useServerEmoji } from "./custom-emoji";
import { ServerIcon } from "./servers/server-icon";

/**
 * The emoji button of the message box. It opens a panel above the box: the emoji used last on this device, then the
 * groups (faces, hands, hearts, work, nature, places), one tab each. A press puts the emoji where the cursor is and
 * keeps the panel open, so several can be added; Escape, the button again, or a press outside closes it.
 */
export function EmojiPicker({ onPick }: { onPick: (emoji: string) => void }) {
  const { tr } = useFmt();
  const [open, setOpen] = useState(false);
  const panel = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLDivElement>(null);
  const id = useId();

  // A press outside the panel (and its button) closes it, and so does Escape (the focus goes back to the button).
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

  // On a short phone screen the chat's box may not have the panel's full height above the message box: its emoji list
  // gets shorter (it scrolls), so the tabs stay inside the box and can be pressed.
  useLayoutEffect(() => {
    if (!open) return;
    const p = panel.current;
    const box = p?.parentElement?.closest(".overflow-hidden");
    const grid = p?.querySelector<HTMLElement>("[role=tabpanel]");
    if (!p || !box || !grid) return;
    const over = box.getBoundingClientRect().top + 4 - p.getBoundingClientRect().top;
    if (over > 0) grid.style.maxHeight = `${Math.max(96, grid.clientHeight - over)}px`;
  }, [open]);

  return (
    // The panel is placed against the message row (the nearest positioned box), so it fits on a phone too.
    <div ref={button} className="shrink-0">
      <IconButton label={tr("أضف رمزاً تعبيرياً", "Add an emoji")} aria-expanded={open} aria-controls={open ? id : undefined} onClick={() => setOpen(!open)} className={cn("size-10 bg-transparent", open && "bg-chip text-accent")}>
        <Smile size={19} aria-hidden="true" />
      </IconButton>
      {open && (
        <div ref={panel} id={id} role="dialog" aria-label={tr("الرموز التعبيرية", "Emoji")} className="absolute start-0 bottom-full z-20 mb-2 w-[min(21rem,calc(100vw-2rem))] overflow-hidden rounded-2xl border border-line bg-pop shadow-xl">
          <EmojiPanel onPick={onPick} />
        </div>
      )}
    </div>
  );
}

/**
 * The emoji themselves: the ones used last on this device first, then the groups, one tab each. Used by the message
 * box's picker and by "react with another emoji" under a message. In a server's channel, the server's own emoji come
 * right after the recent ones, under its picture, like Discord; picking one gives ":name:".
 */
export function EmojiPanel({ onPick }: { onPick: (emoji: string) => void }) {
  const { tr, lang } = useFmt();
  // Read once when the panel opens (it is drawn only while open).
  const [recent, setRecent] = useState<string[]>(readRecent);
  const shelf = useServerEmoji();
  const [group, setGroup] = useState<string>(() => (recent.length ? "recent" : shelf ? "server" : "faces"));

  const pick = (e: string) => {
    const next = withRecent(recent, e);
    saveRecent(next);
    setRecent(next);
    onPick(e);
  };

  const groups = [
    ...(recent.length ? [{ id: "recent", icon: "", ar: "المستخدمة مؤخراً", en: "Recently used", emoji: recent }] : []),
    ...(shelf ? [{ id: "server", icon: "", ar: shelf.server.name, en: shelf.server.name, emoji: [] }] : []),
    ...EMOJI_GROUPS,
  ];
  const shown = groups.find((g) => g.id === group) ?? groups[0];

  return (
    <>
      <div role="tablist" aria-label={tr("مجموعات الرموز", "Emoji groups")} className="flex gap-0.5 border-b border-line bg-card-2 px-1.5 pt-1.5">
        {groups.map((g) => (
          <button
            key={g.id}
            type="button"
            role="tab"
            aria-selected={g.id === shown.id}
            aria-label={lang === "en" ? g.en : g.ar}
            title={lang === "en" ? g.en : g.ar}
            onClick={() => setGroup(g.id)}
            className={cn("flex h-9 flex-1 items-center justify-center rounded-t-lg border-b-2 text-lg transition-colors", g.id === shown.id ? "border-accent bg-card" : "border-transparent opacity-70 hover:bg-card hover:opacity-100")}
          >
            {g.id === "recent" ? (
              <Clock3 size={16} aria-hidden="true" className="text-muted" />
            ) : g.id === "server" && shelf ? (
              <ServerIcon server={shelf.server} className="size-5 rounded-md text-[7px]" />
            ) : (
              <Emoji emoji={g.icon} className="size-5 align-baseline" />
            )}
          </button>
        ))}
      </div>
      <p className="px-3 pt-2 pb-1 text-xs font-medium text-muted">{lang === "en" ? shown.en : shown.ar}</p>
      <div role="tabpanel" aria-label={lang === "en" ? shown.en : shown.ar} className="grid max-h-56 grid-cols-8 gap-0.5 overflow-y-auto px-2 pb-2">
        {shown.id === "server" &&
          shelf?.list.map((e) => (
            <button key={e.id} type="button" onClick={() => onPick(`:${e.name}:`)} aria-label={`:${e.name}:`} title={`:${e.name}:`} className="flex aspect-square items-center justify-center rounded-lg transition-transform hover:scale-110 hover:bg-chip focus-visible:bg-chip">
              <CustomEmoji emoji={e} className="size-7 align-baseline" />
            </button>
          ))}
        {shown.emoji.map((e) => (
          <button key={e} type="button" onClick={() => pick(e)} aria-label={e} className="flex aspect-square items-center justify-center rounded-lg text-2xl leading-none transition-transform hover:scale-110 hover:bg-chip focus-visible:bg-chip">
            <Emoji emoji={e} className="size-7 align-baseline" />
          </button>
        ))}
      </div>
    </>
  );
}
