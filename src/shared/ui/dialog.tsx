import { X } from "lucide-react";
import { useContext, useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from "react";
import { useFmt } from "@/shared/lib/i18n";
import { cn } from "@/shared/lib/utils";
import { Button } from "./button";
import { DialogAnchorContext, placeBeside, type DialogAnchor } from "./dialog-anchor";
import { useWindowSlots, WindowSlotsProvider } from "./window-parts";

/**
 * A modal window, on the browser's own <dialog>: it keeps the keyboard inside while open, closes on Escape,
 * and gives focus back to what opened it. `open` controls it; `onClose` runs on Escape, ✕ or a click outside.
 * Its order is every window's (window-parts.tsx): title, what is in it, and its buttons at the foot, the main one first.
 * On the Nodes map it opens beside the node it belongs to (dialog-anchor.tsx), except the widest ones and on a phone.
 */
export function Dialog({
  open,
  onClose,
  title,
  children,
  footer,
  className,
  kept = false,
  unsaved = false,
}: {
  open: boolean;
  onClose: () => void;
  title: React.ReactNode;
  children: React.ReactNode;
  footer?: React.ReactNode;
  className?: string;
  /** What is written in it is still there when it opens again: closing it asks nothing. */
  kept?: boolean;
  /** Something in it is not saved yet: closing it asks first, wherever it was opened (on the map a window sees that itself). */
  unsaved?: boolean;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const body = useRef<HTMLDivElement>(null);
  const titleId = useId();
  const { tr } = useFmt();
  const anchor = useContext(DialogAnchorContext);
  const [slots, setLead, setTabs, setFoot] = useWindowSlots();
  const near = anchor && !/max-w-(3|4)xl/.test(className ?? "") ? anchor : null;

  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) d.showModal();
    if (!open && d.open) d.close();
  }, [open]);
  // Beside its node, and still there when it grows or the screen changes.
  useEffect(() => {
    const d = ref.current;
    if (!d || !open || !near) return;
    const put = () => {
      const at = window.innerWidth >= 768 ? near.el()?.getBoundingClientRect() : undefined;
      if (!at) return d.removeAttribute("data-near");
      d.dataset.near = near.over ? "over" : "beside";
      const room = near.over ? null : near.room?.();
      d.style.setProperty("--w", room ? `${room.right - room.left}px` : "32rem");
      const box = { w: d.offsetWidth, h: d.offsetHeight };
      const beside = placeBeside(at, box, { w: window.innerWidth, h: window.innerHeight }, near.over);
      // In its strip the map moves aside for it: half-way up, so it stays where it is while the map moves.
      const { x, y } = room ? { x: room.left, y: Math.max(10, (window.innerHeight - box.h) / 2) } : beside;
      d.style.setProperty("--x", `${x}px`);
      d.style.setProperty("--y", `${y}px`);
    };
    near.tie?.(d);
    put();
    const sized = new ResizeObserver(put);
    sized.observe(d);
    window.addEventListener("resize", put);
    // It opens on its first empty line, ready to write (its ✕ is the first button otherwise). A line further down than
    // the window shows would scroll what comes before it away: then its first choice.
    const inside = body.current;
    if (!near.over && inside) {
      const line = inside.querySelector<HTMLElement>("input:not([type='hidden'], [type='file'], [type='checkbox'], [type='radio']), textarea");
      const seen = line && line.getBoundingClientRect().bottom <= inside.getBoundingClientRect().bottom;
      (seen ? line : inside.querySelector<HTMLElement>("button, input, select, textarea, a[href]"))?.focus({ preventScroll: true });
      inside.scrollTop = 0;
    }
    return () => {
      sized.disconnect();
      window.removeEventListener("resize", put);
      near.tie?.(null);
    };
  }, [open, near]);
  // A window opened from this one opens over it.
  const inner = useMemo<DialogAnchor | null>(() => near && { el: () => ref.current, over: true }, [near]);
  // On the map nothing that was written is thrown away without asking: Escape and ✕ ask once, a press outside does nothing.
  const written = useRef(new Set<HTMLInputElement | HTMLTextAreaElement>());
  const [asks, setAsks] = useState(false);
  if (asks && !open) setAsks(false);
  useEffect(() => {
    if (open) written.current.clear();
  }, [open]);
  const holdsText = () => [...written.current].some((el) => el.isConnected && !!el.value.trim());
  const wouldLose = () => !kept && (unsaved || (!!near && holdsText()));
  const leave = () => {
    if (!asks && wouldLose()) setAsks(true);
    else onClose();
  };
  // Taken off the page while open: close it first, so the keyboard goes back to the button that opened it.
  useLayoutEffect(() => {
    const d = ref.current;
    return () => {
      if (d?.open) d.close();
    };
  }, []);

  return (
    // The click below is mouse-only on purpose: on a keyboard, Escape (onCancel) closes the window.
    // eslint-disable-next-line jsx-a11y/click-events-have-key-events, jsx-a11y/no-noninteractive-element-interactions
    <dialog
      ref={ref}
      aria-labelledby={titleId}
      // Escape: let React decide (it sets open=false), so the state and the window never disagree. Only this window's
      // own: a window opened from inside it (a PDF, a picture) and a file chooser closed without choosing say "cancel" too.
      onCancel={(e) => {
        if (e.target !== e.currentTarget) return;
        e.preventDefault();
        leave();
      }}
      // A click on the dark area around the window (the <dialog> itself, not its content) closes it.
      onClick={(e) => {
        if (e.target !== e.currentTarget) return;
        if (!wouldLose()) onClose();
        else if (unsaved) setAsks(true);
      }}
      onInput={(e) => {
        const el = e.target;
        if (el instanceof HTMLTextAreaElement || (el instanceof HTMLInputElement && ["text", "url", "email", "tel", "number"].includes(el.type))) written.current.add(el);
      }}
      className={cn(
        "m-auto w-[calc(100%-2rem)] max-w-lg rounded-2xl border border-line bg-card p-0 text-text shadow-xl backdrop:bg-black/40",
        className,
      )}
    >
      {open && (
        <div className="dlg">
          <div className="dlg-head">
            <h2 id={titleId}>
              {title}
            </h2>
            <button type="button" onClick={leave} aria-label={tr("إغلاق", "Close")} className="relative rounded-full p-1.5 text-muted before:absolute before:-inset-1.5 hover:bg-chip hover:text-text">
              <X size={18} aria-hidden="true" />
            </button>
          </div>
          <div ref={setLead} className="win-lead" />
          <div ref={setTabs} className="win-tabs-slot" />
          <DialogAnchorContext value={inner}>
            {/* Placed, so the labels that are only read out are inside it: they made the window itself scroll away. */}
            <div ref={body} className="dlg-body">
              <WindowSlotsProvider value={slots}>{children}</WindowSlotsProvider>
            </div>
            {asks ? (
              <div role="alert" className="dlg-foot">
                <p className="order-last basis-full text-sm font-medium">{tr("لم يُحفظ ما كتبته. تتركه؟", "What you wrote is not saved. Leave it?")}</p>
                <Button variant="secondary" onClick={onClose}>
                  {tr("اتركه", "Leave it")}
                </Button>
                <Button onClick={() => setAsks(false)}>
                  {tr("أكمل الكتابة", "Go on writing")}
                </Button>
              </div>
            ) : (
              footer && <div className="dlg-foot">{footer}</div>
            )}
            {/* What is inside may have a foot of its own (a list with one thing to do). */}
            <div ref={setFoot} className="win-foot" />
          </DialogAnchorContext>
        </div>
      )}
    </dialog>
  );
}
