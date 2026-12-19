"use client";
import { EyeOff } from "lucide-react";
import { useRef } from "react";
import { cn } from "@/shared/lib/utils";

/**
 * A row a finger can swipe away, to either side (TSK-1148, 19 December 2026: "swipe the notification from right to
 * left and hide it"). Only touch and pen swipe it: a mouse clicks and selects as usual, and the page needs a button for
 * the same job (a swipe can't be done with a keyboard). Up and down still scroll the page (touch-action: pan-y).
 *
 * The row follows the finger; let go past about a third of its width and it slides out, then `onSwipe` runs. A swipe
 * is never also a tap: the click that follows it is swallowed, so the row's link doesn't open.
 */
export function SwipeAway({ onSwipe, label, children, className }: { onSwipe: () => void; label: string; children: React.ReactNode; className?: string }) {
  const row = useRef<HTMLDivElement>(null);
  const drag = useRef<{ id: number; x: number; y: number; dx: number; on: boolean } | null>(null);
  const swiped = useRef(false);

  const move = (dx: number, still = false) => {
    const el = row.current;
    if (!el) return;
    el.style.transition = still ? "none" : "transform 180ms ease, opacity 180ms ease";
    el.style.transform = dx ? `translateX(${dx}px)` : "";
    el.style.opacity = dx ? String(Math.max(0.35, 1 - Math.abs(dx) / el.offsetWidth)) : "";
    // What is under the row shows only while it moves: a see-through row (the galaxy design's glass) would show it always.
    const under = el.previousElementSibling as HTMLElement | null;
    if (under) under.style.opacity = dx ? "1" : "0";
  };

  return (
    <div className={cn("relative overflow-hidden rounded-lg", className)}>
      {/* What a swipe does, seen under the row while it moves. */}
      <div aria-hidden="true" style={{ opacity: 0 }} className="absolute inset-0 flex items-center justify-between rounded-lg bg-chip px-4 text-xs font-medium text-muted">
        <span className="flex items-center gap-1.5">
          <EyeOff size={14} />
          {label}
        </span>
        <span className="flex items-center gap-1.5">
          {label}
          <EyeOff size={14} />
        </span>
      </div>
      <div
        ref={row}
        className="relative touch-pan-y bg-card"
        onPointerDown={(e) => {
          swiped.current = false;
          if (e.pointerType === "mouse") return;
          drag.current = { id: e.pointerId, x: e.clientX, y: e.clientY, dx: 0, on: false };
        }}
        onPointerMove={(e) => {
          const d = drag.current;
          if (!d || d.id !== e.pointerId) return;
          const dx = e.clientX - d.x;
          const dy = e.clientY - d.y;
          if (!d.on) {
            if (Math.abs(dy) > 10 && Math.abs(dy) > Math.abs(dx)) return void (drag.current = null); // scrolling
            if (Math.abs(dx) < 10) return;
            d.on = true;
            swiped.current = true;
            try {
              e.currentTarget.setPointerCapture(e.pointerId);
            } catch {
              // a pointer the browser no longer knows: the row still follows the moves it gets
            }
          }
          d.dx = dx;
          move(dx, true);
        }}
        onPointerUp={(e) => {
          const d = drag.current;
          drag.current = null;
          if (!d?.on) return;
          const width = e.currentTarget.offsetWidth;
          if (Math.abs(d.dx) < Math.min(120, width * 0.35)) return move(0);
          const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
          move(Math.sign(d.dx) * width, still);
          window.setTimeout(onSwipe, still ? 0 : 180);
        }}
        onPointerCancel={() => {
          if (drag.current?.on) move(0);
          drag.current = null;
        }}
        onClickCapture={(e) => {
          if (!swiped.current) return;
          e.preventDefault();
          e.stopPropagation();
          swiped.current = false;
        }}
      >
        {children}
      </div>
    </div>
  );
}
