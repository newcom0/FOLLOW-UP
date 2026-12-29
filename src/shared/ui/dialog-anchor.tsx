"use client";

import { createContext } from "react";

/**
 * Where the site's windows (dialog.tsx) open: beside a node of the Nodes map (Yasser, 23 December 2026: "if I want to
 * make a new project it shows a small window near the node so I can do it here"). Without one they open in the middle of
 * the screen, as in the other two designs.
 */
export interface DialogAnchor {
  /** The node (or the window it is opened from) at this moment. */
  el: () => Element | null;
  /** Over the middle of it instead of beside it: a window opened from another window. */
  over?: boolean;
  /** The strip of the screen kept free for it, so it never stands on the node it belongs to; null: beside the node. */
  room?: () => { left: number; right: number } | null;
  /** Told which window belongs to it now, so room is made for it and an arm is drawn between them. */
  tie?: (dialog: Element | null) => void;
}

export const DialogAnchorContext = createContext<DialogAnchor | null>(null);

const ROOM = 10;

/** The place of a box this big beside `at` on a screen this big: on the side with more room, never over an edge. */
export function placeBeside(at: { left: number; right: number; top: number; bottom: number }, box: { w: number; h: number }, screen: { w: number; h: number }, over = false) {
  const inside = (v: number, size: number, all: number) => Math.min(Math.max(ROOM, v), Math.max(ROOM, all - size - ROOM));
  const midX = (at.left + at.right) / 2, midY = (at.top + at.bottom) / 2;
  if (over) return { x: inside(midX - box.w / 2, box.w, screen.w), y: inside(midY - box.h / 2, box.h, screen.h) };
  const gap = 44;
  const right = screen.w - at.right, left = at.left;
  const y = inside(midY - box.h / 2, box.h, screen.h);
  if (Math.max(right, left) >= box.w + gap + ROOM) return { x: right >= left ? at.right + gap : at.left - gap - box.w, y };
  // No room beside it: as far to the emptier side as the screen allows.
  return { x: right >= left ? screen.w - box.w - ROOM : ROOM, y };
}
