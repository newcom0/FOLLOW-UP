import { useCallback, useLayoutEffect, useMemo, useRef, useState } from "react";
import { cn } from "@/shared/lib/utils";
import { ToastContext, type ToastTone } from "./use-toast";

interface Toast {
  id: number;
  text: string;
  tone: ToastTone;
}

/** Short messages at the bottom of the screen ("Saved", "Sent for approval"). Screen readers hear them too. */
export function ToastProvider({ children }: { children: React.ReactNode }) {
  const [toasts, setToasts] = useState<Toast[]>([]);

  const show = useCallback((text: string, tone: ToastTone = "success") => {
    const id = Date.now() + Math.random();
    setToasts((list) => [...list.slice(-2), { id, text, tone }]);
    setTimeout(() => setToasts((list) => list.filter((t) => t.id !== id)), 4000);
  }, []);

  const value = useMemo(() => show, [show]);

  // Over everything: a window is in the browser's top layer, with a dark layer under it, and what was put there last is
  // on top. So each new message puts them there again; else it was read through the dark (Yasser, 29 December 2026).
  const box = useRef<HTMLDivElement>(null);
  const newest = toasts.at(-1)?.id;
  useLayoutEffect(() => {
    const el = box.current;
    if (!el?.showPopover) return;
    if (el.matches(":popover-open")) el.hidePopover();
    // Only while it says something: an empty one left open would look like an open window to the Escape key.
    if (newest !== undefined) el.showPopover();
  }, [newest]);

  return (
    <ToastContext.Provider value={value}>
      {children}
      <div ref={box} popover="manual" role="status" aria-live="polite" className="pointer-events-none fixed inset-x-0 top-auto m-0 w-full max-w-none overflow-visible border-0 bg-transparent py-0 bottom-[calc(5.5rem+env(safe-area-inset-bottom))] z-50 md:bottom-[calc(1rem+env(safe-area-inset-bottom))] flex flex-col items-center gap-2 px-4">
        {toasts.map((t) => (
          <p
            key={t.id}
            className={cn(
              "rounded-xl px-4 py-2.5 text-sm font-medium shadow-lg",
              t.tone === "success" && "bg-text text-bg",
              t.tone === "danger" && "bg-danger text-card",
              t.tone === "info" && "bg-accent text-on-accent",
            )}
          >
            {t.text}
          </p>
        ))}
      </div>
    </ToastContext.Provider>
  );
}

