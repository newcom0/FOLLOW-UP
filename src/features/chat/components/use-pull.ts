import { useRef } from "react";

/** How far a message is pulled before letting go answers it, and the furthest it follows the finger (CSS pixels). */
const ENOUGH = 52;
const FURTHEST = 76;

/**
 * Pull a message to the left with a finger to answer it, like Telegram on a phone. The message follows the finger (its
 * row carries `--pull`, drawn in app/chat.css), a sign lights when it is far enough, and letting go answers. Only a
 * finger: a mouse selects text. Up and down still scroll (touch-action: pan-y on the row).
 */
export function usePull(onPull?: () => void) {
  const drag = useRef<{ id: number; x: number; y: number; on: boolean; ready: boolean } | null>(null);
  const put = (row: HTMLElement, dx: number, ready: boolean) => {
    if (dx) row.style.setProperty("--pull", `${dx}px`);
    else row.style.removeProperty("--pull");
    row.toggleAttribute("data-pulling", dx !== 0);
    row.toggleAttribute("data-ready", ready);
  };
  if (!onPull) return {};
  return {
    onPointerDown: (e: React.PointerEvent<HTMLElement>) => {
      const t = e.target as Element;
      // The sound's line and the windows a message opens have their own drags.
      if (e.pointerType !== "touch" || !e.isPrimary || t.closest("[role=slider], dialog, .cm-out")) return;
      drag.current = { id: e.pointerId, x: e.clientX, y: e.clientY, on: false, ready: false };
    },
    onPointerMove: (e: React.PointerEvent<HTMLElement>) => {
      const d = drag.current;
      if (!d || d.id !== e.pointerId) return;
      const dx = e.clientX - d.x;
      const dy = Math.abs(e.clientY - d.y);
      if (!d.on) {
        if (dy > 12 && dy > Math.abs(dx)) drag.current = null; // scrolling
        if (dx > -14 || Math.abs(dx) < dy * 1.4) return;
        d.on = true;
        e.currentTarget.setPointerCapture(e.pointerId);
      }
      const by = Math.max(-FURTHEST, Math.min(0, dx + 14));
      const ready = -by >= ENOUGH;
      if (ready && !d.ready) navigator.vibrate?.(10);
      d.ready = ready;
      put(e.currentTarget, by, ready);
    },
    onPointerUp: (e: React.PointerEvent<HTMLElement>) => {
      const d = drag.current;
      drag.current = null;
      if (!d?.on) return;
      put(e.currentTarget, 0, false);
      if (d.ready) onPull();
    },
    onPointerCancel: (e: React.PointerEvent<HTMLElement>) => {
      drag.current = null;
      put(e.currentTarget, 0, false);
    },
  };
}
