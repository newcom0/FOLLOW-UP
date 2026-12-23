import { X } from "lucide-react";
import { useContext, useEffect, useId, useLayoutEffect, useMemo, useRef } from "react";
import { useFmt } from "@/shared/lib/i18n";
import { cn } from "@/shared/lib/utils";
import { DialogAnchorContext, placeBeside, type DialogAnchor } from "./dialog-anchor";

/**
 * A modal window, on the browser's own <dialog>: it keeps the keyboard inside while open, closes on Escape,
 * and gives focus back to what opened it. `open` controls it; `onClose` runs on Escape, ✕ or a click outside.
 * On the Nodes map it opens beside the node it belongs to (dialog-anchor.tsx), except the widest ones and on a phone.
 */
export function Dialog({
  open,
  onClose,
  title,
  children,
  footer,
  className,
}: {
  open: boolean;
  onClose: () => void;
  title: React.ReactNode;
  children: React.ReactNode;
  footer?: React.ReactNode;
  className?: string;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const { tr } = useFmt();
  const anchor = useContext(DialogAnchorContext);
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
      const { x, y } = placeBeside(at, { w: d.offsetWidth, h: d.offsetHeight }, { w: window.innerWidth, h: window.innerHeight }, near.over);
      d.style.setProperty("--x", `${x}px`);
      d.style.setProperty("--y", `${y}px`);
    };
    put();
    near.tie?.(d);
    const sized = new ResizeObserver(put);
    sized.observe(d);
    window.addEventListener("resize", put);
    // It opens on its first empty line, ready to write (its ✕ is the first button otherwise).
    if (!near.over) d.querySelector<HTMLElement>("input:not([type='hidden'], [type='file'], [type='checkbox'], [type='radio']), textarea")?.focus();
    return () => {
      sized.disconnect();
      window.removeEventListener("resize", put);
      near.tie?.(null);
    };
  }, [open, near]);
  // A window opened from this one opens over it.
  const inner = useMemo<DialogAnchor | null>(() => near && { el: () => ref.current, over: true }, [near]);
  // On the map a press beside a form that is being filled in does not throw it away: Escape and ✕ do.
  const touched = useRef(false);
  useEffect(() => {
    if (open) touched.current = false;
  }, [open]);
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
      // Escape: let React decide (it sets open=false), so the state and the window never disagree.
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      // A click on the dark area around the window (the <dialog> itself, not its content) closes it.
      onClick={(e) => {
        if (e.target === e.currentTarget && !(near && touched.current)) onClose();
      }}
      onInput={() => (touched.current = true)}
      className={cn(
        "m-auto w-[calc(100%-2rem)] max-w-lg rounded-2xl border border-line bg-card p-0 text-text shadow-xl backdrop:bg-black/40",
        className,
      )}
    >
      {open && (
        <div className="flex max-h-[85dvh] flex-col">
          <div className="flex items-center justify-between gap-3 border-b border-line px-5 py-4">
            <h2 id={titleId} className="text-lg font-semibold">
              {title}
            </h2>
            <button type="button" onClick={onClose} aria-label={tr("إغلاق", "Close")} className="rounded-full p-1.5 text-muted hover:bg-chip hover:text-text">
              <X size={18} aria-hidden="true" />
            </button>
          </div>
          <DialogAnchorContext value={inner}>
            <div className="overflow-y-auto px-5 py-4">{children}</div>
            {footer && <div className="flex flex-wrap justify-end gap-2 border-t border-line px-5 py-3">{footer}</div>}
          </DialogAnchorContext>
        </div>
      )}
    </dialog>
  );
}
