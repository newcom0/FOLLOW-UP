// Pull a message to the left to answer it, a twin of the website's hook. There the row carries `--pull` and the styles
// move what is in it; here what moves is moved itself, without drawing the message again. While a message is pulled the
// chat under it stays where it is.
import { useRef } from "react";
import { tap } from "@/shared/phone/haptics";
import type { usePull as webPull } from "@web/features/chat/components/use-pull";

/** As on the website: so far answers it, so far it follows. */
const ENOUGH = 52, FURTHEST = 76, BACK_MS = 200;
type Box = HTMLElement & { setNativeProps?(p: object): void; getScrollResponder?: unknown };

const moved = (el: Element | null, style: object) => (el as Box | null)?.setNativeProps?.({ style });
function put(row: HTMLElement, x: number, ready: boolean) {
  moved(row.querySelector(".cm-wrap"), { transform: [{ translateX: x }] });
  // The sign: it comes with the message, and grows when letting go would answer.
  const size = ready ? 1.12 : 0.7 + 0.3 * Math.min(1, -x / ENOUGH);
  moved(row.querySelector(".cm-pull"), { opacity: x ? (ready ? 1 : 0.7) : 0, transform: [{ translateY: "-50%" }, { scale: size }] });
}
/** The list doesn't move with the finger as long as a message does. */
function holdList(row: HTMLElement, held: boolean) {
  for (let up = row.parentElement as Box | null; up; up = up.parentElement as Box | null) if (up.getScrollResponder) return up.setNativeProps?.({ scrollEnabled: !held });
}

export const usePull: typeof webPull = (onPull) => {
  const drag = useRef<{ id: number; x: number; y: number; by: number; on: boolean; ready: boolean } | null>(null);
  if (!onPull) return {} as ReturnType<typeof webPull>;
  const back = (row: HTMLElement, from: number) => {
    holdList(row, false);
    const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches, start = performance.now();
    const step = () => {
      const part = calm ? 1 : Math.min(1, (performance.now() - start) / BACK_MS);
      if (drag.current?.on) return;
      put(row, part < 1 ? from * (1 - part) ** 3 : 0, false);
      if (part < 1) requestAnimationFrame(step);
    };
    step();
  };
  return {
    onPointerDown: (e) => {
      if (e.pointerType !== "touch" || !e.isPrimary || (e.target as Element).closest("[role=slider], dialog, .cm-out")) return;
      drag.current = { id: e.pointerId, x: e.clientX, y: e.clientY, by: 0, on: false, ready: false };
    },
    onPointerMove: (e) => {
      const d = drag.current;
      if (!d || d.id !== e.pointerId) return;
      const dx = e.clientX - d.x, dy = Math.abs(e.clientY - d.y);
      if (!d.on) {
        if (dy > 12 && dy > Math.abs(dx)) drag.current = null; // scrolling
        if (dx > -14 || Math.abs(dx) < dy * 1.4) return;
        d.on = true;
        holdList(e.currentTarget, true);
      }
      const by = Math.round(Math.max(-FURTHEST, Math.min(0, dx + 14))), ready = -by >= ENOUGH;
      if (by === d.by) return;
      if (ready && !d.ready) tap();
      d.ready = ready;
      d.by = by;
      put(e.currentTarget, by, ready);
    },
    onPointerUp: (e) => {
      const d = drag.current;
      drag.current = null;
      if (!d?.on) return;
      back(e.currentTarget, d.by);
      if (d.ready) onPull();
    },
    onPointerCancel: (e) => {
      const d = drag.current;
      drag.current = null;
      if (d?.on) back(e.currentTarget, d.by);
    },
  };
};
