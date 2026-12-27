"use client";

import { useLayoutEffect, useRef, useState, type RefObject } from "react";
import type { MapEngine } from "./engine";
import { cardSpot, type Rect } from "./layout";
import type { MapNode } from "./node-map";

/** How many of a circle's last things its card names. */
const LINES = 4;

/**
 * What a circle is about, beside it while the mouse stands on it or the keyboard is there (Yasser, 27 December 2026:
 * "when I stand on any node it shows me the details"). It stands where it covers the least of the others, its line goes
 * to the circle like a window's, and the mouse goes through it, so nothing under it is ever out of reach.
 */
export function Details({ id, node, path, box, engine, tied }: { id: string; node: MapNode; path: string; box: RefObject<HTMLElement | null>; engine: RefObject<MapEngine | null>; /** Draw its line: not from a small one, whose name stands there. */ tied: boolean }) {
  const card = useRef<HTMLDivElement>(null);
  const [at, setAt] = useState<{ x: number; y: number } | null>(null);
  useLayoutEffect(() => {
    const el = card.current, map = box.current, moves = engine.current;
    if (!el || !map || !moves) return;
    const field = map.getBoundingClientRect();
    const rectOf = (item: Element): Rect | null => {
      const r = moves.rectOf((item as HTMLElement).dataset.path ?? "");
      if (!r) return null;
      const words = item.querySelector(":scope > .nd-circle > .nd-words");
      if (!words || getComputedStyle(words).opacity === "0") return r;
      const all = [...words.children].map((w) => w.getBoundingClientRect()).filter((w) => w.width);
      return all.reduce<Rect>((s, w) => ({ l: Math.min(s.l, w.left - field.left), r: Math.max(s.r, w.right - field.left), t: Math.min(s.t, w.top - field.top), b: Math.max(s.b, w.bottom - field.top) }), r);
    };
    const items = [...map.querySelectorAll<HTMLElement>(".nd-node")];
    const own = items.find((i) => i.dataset.path === path);
    const me = own && rectOf(own);
    if (!me) return;
    const others = items.filter((i) => i !== own).map(rectOf).filter((r) => r !== null);
    const window = [...map.children].find((c) => c.hasAttribute("data-map-window"))?.getBoundingClientRect();
    if (window) others.push({ l: window.left - field.left, r: window.right - field.left, t: window.top - field.top, b: window.bottom - field.top });
    setAt(cardSpot({ w: el.offsetWidth, h: el.offsetHeight }, me, others, { w: field.width, h: field.height }));
  }, [box, engine, path, node]);
  const placed = at !== null;
  useLayoutEffect(() => {
    const moves = engine.current;
    if (!placed || !tied || !moves) return;
    moves.tie(path, card.current);
    return () => moves.tie(path, null);
  }, [engine, path, placed, tied]);

  const { more = [], lines = [] } = node;
  // What is said of it to who can't see it, where nothing else is known.
  const about = node.about ?? (!node.note && !more.length && !lines.length ? node.hint : undefined);
  return (
    <div ref={card} id={id} role="tooltip" className="nd-det" data-placed={placed || undefined} style={at ? { left: at.x, top: at.y } : undefined}>
      <p dir="auto" className="nd-det-name">
        {node.label}
      </p>
      {node.note && (
        <p dir="auto" className="nd-det-note">
          {node.note}
        </p>
      )}
      {about && (
        <p dir="auto" className="nd-det-about">
          {about}
        </p>
      )}
      {more.length > 0 && (
        <dl>
          {more.map((m) => (
            <div key={m.label} data-bad={m.bad || undefined}>
              <dt>{m.label}</dt>
              <dd dir="auto">{m.value}</dd>
            </div>
          ))}
        </dl>
      )}
      {lines.length > 0 && (
        <ul>
          {lines.slice(0, LINES).map((l, i) => (
            <li key={i}>
              <span dir="auto">{l.text}</span>
              {l.note && <small dir="auto">{l.note}</small>}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
