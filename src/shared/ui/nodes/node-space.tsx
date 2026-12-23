"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef } from "react";
import { cn } from "@/shared/lib/utils";
import { plan, shapeFor, type Shape } from "./layout";
import { armOf, DOTS, dotAt, mover, rest, ringAt, step, type Mover } from "./motion";

/** One node: a page, a project, a task, a person… */
export interface SpaceNode {
  key: string;
  label: string;
  href: string;
  /** A short line under the name. */
  note?: string;
  /** How much it matters beside the others (0–1): the bigger, the more. */
  weight?: number;
  /** What its circle holds: an icon, a number, or (`photo`) a person's round picture. */
  face?: React.ReactNode;
  photo?: boolean;
  /** A ring inside its edge, filled this far (0–1). */
  ring?: number;
  /** Something in it is late or stopped: a red point on its edge. */
  alert?: boolean;
  badge?: number;
  /** A few numbers, shown under its name with the mouse on it. */
  more?: { label: string; value: string; bad?: boolean }[];
  active?: boolean;
  /** Extra words for screen readers. */
  hint?: string;
}

const calm = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;
const LEAVE_MS = 420;
/** The longest wait for the pressed page before the space gives up and shows itself (or the old page) again. */
const WAIT_MS = 1500;

/** Runs `then` once the browser is on `href` (or after a while), so the old page never flashes in between. */
function whenOpen(href: string, then: () => void) {
  const to = new URL(href, location.href).pathname;
  const from = performance.now();
  const look = () => (location.pathname === to || performance.now() - from > WAIT_MS ? then() : void requestAnimationFrame(look));
  look();
}

/**
 * The hub and its nodes (the Nodes design; Yasser, 23 December 2026: "very dynamic circles in a whitish space", then
 * dribbble.com/shots/2234864 "make it like this… rename it to Nodes"). Small dots fall into the big circle, the nodes
 * shoot out of it on sticky arms, sway a little, and at home a ring closes round them. The one under the mouse grows
 * and thickens its arm; with the mouse it can be pulled away and springs back; a press opens it. Each node is a real
 * link (keyboard, screen readers, a new tab with Ctrl). The arms are one small canvas under the links; nothing runs
 * while the space is off the screen or the tab is hidden, and with "reduce motion" all of it stands still.
 */
export function NodeSpace({
  nodes,
  label,
  hub,
  home = false,
  quiet,
  className,
  onLeave,
}: {
  nodes: SpaceNode[];
  /** The list's name for screen readers. */
  label: string;
  /** What the big circle says. */
  hub: React.ReactNode;
  /** The site's pages: on a computer inside the ring. */
  home?: boolean;
  /** The page lists the same things itself: the nodes are then for the mouse only. */
  quiet?: boolean;
  className?: string;
  /** Runs when the pressed page is open. */
  onLeave?: () => void;
}) {
  const router = useRouter();
  const box = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const els = useRef(new Map<string, HTMLLIElement>());
  const movers = useRef(new Map<string, Mover>());
  const list = useRef(nodes);
  const made = useRef({ w: 0, h: 0, hub: 60, ring: undefined as number | undefined, fits: true, key: "" });
  const clock = useRef(0);
  const raf = useRef(0);
  const shown = useRef(true);
  const shape = useMemo(() => nodes.map((n) => `${n.key}:${n.weight ?? 0.5}`).join("|"), [nodes]);

  const draw = useCallback(() => {
    const cv = canvas.current;
    const g = cv?.getContext("2d");
    const { w, h, hub: hubR, ring } = made.current;
    if (!cv || !g || !w) return;
    const still = calm();
    const t = still ? 99 : clock.current;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.clearRect(0, 0, w, h);
    g.translate(w / 2, h / 2);
    g.fillStyle = g.strokeStyle = getComputedStyle(cv).color;
    g.beginPath();
    for (const [key, m] of movers.current) {
      const el = els.current.get(key);
      const d = Math.hypot(m.x, m.y);
      const home = Math.hypot(m.hx, m.hy);
      if (el) {
        const born = m.wait > 0 ? 0 : Math.min(1, d / Math.max(1, home * 0.55));
        el.style.transform = `translate3d(${m.x.toFixed(2)}px, ${m.y.toFixed(2)}px, 0)`;
        el.style.setProperty("--g", (m.g * (0.3 + 0.7 * born)).toFixed(3));
        // Its words come once it is nearly there, and then stay.
        if (d > home * 0.8 && !el.dataset.out) el.dataset.out = "true";
      }
      const a = m.wait > 0 ? null : armOf(hubR, d, m.r * m.g, home, m.g);
      if (!a) continue;
      // Along the arm, and across it.
      const ux = m.x / d, uy = m.y / d;
      const at = (along: number, across: number): [number, number] => [ux * along - uy * across, uy * along + ux * across];
      const side = (s: 1 | -1) => {
        const pts = [at(a.from, s * a.root), at(a.from + a.rootLen * 0.45, s * a.waist), at(a.from + a.rootLen, s * a.waist), at(a.to - a.tipLen, s * a.waist), at(a.to - a.tipLen * 0.4, s * a.waist), at(a.to + m.r * m.g * 0.1, s * a.tip)];
        return s === 1 ? pts : pts.reverse();
      };
      const [p0, c0, p1, p2, c1, p3] = side(1);
      const [q0, k0, q1, q2, k1, q3] = side(-1);
      g.moveTo(...p0);
      g.quadraticCurveTo(...c0, ...p1);
      g.lineTo(...p2);
      g.quadraticCurveTo(...c1, ...p3);
      g.lineTo(...q0);
      g.quadraticCurveTo(...k0, ...q1);
      g.lineTo(...q2);
      g.quadraticCurveTo(...k1, ...q3);
      g.closePath();
    }
    g.fill();
    if (t < 1.4) {
      g.beginPath();
      for (const dot of DOTS) {
        const p = dotAt(dot, t, hubR);
        if (!p) continue;
        g.moveTo(p.x + p.r, p.y);
        g.arc(p.x, p.y, p.r, 0, Math.PI * 2);
      }
      g.fill();
    }
    const part = ring ? ringAt(t) : 0;
    if (ring && part > 0) {
      g.lineWidth = 2;
      for (const from of [-Math.PI / 2, Math.PI / 2]) {
        const to = from + Math.PI * part;
        g.beginPath();
        g.arc(0, 0, ring, from, to);
        g.stroke();
        if (part >= 1) continue;
        g.beginPath();
        g.arc(Math.cos(to) * ring, Math.sin(to) * ring, 5, 0, Math.PI * 2);
        g.fill();
      }
    }
  }, []);

  const wake = useCallback(() => {
    if (calm()) {
      cancelAnimationFrame(raf.current);
      raf.current = 0;
      rest([...movers.current.values()]);
      return draw();
    }
    if (raf.current || !shown.current) return;
    let last = performance.now();
    const frame = (now: number) => {
      const dt = Math.min(0.05, Math.max(0, (now - last) / 1000));
      last = now;
      clock.current += dt;
      step([...movers.current.values()], clock.current, dt);
      draw();
      raf.current = requestAnimationFrame(frame);
    };
    raf.current = requestAnimationFrame(frame);
  }, [draw]);

  // Finds every node's size and place, for this list in this space.
  const arrange = useCallback(() => {
    const el = box.current;
    const cv = canvas.current;
    if (!el || !cv || !el.clientWidth) return;
    const w = el.clientWidth;
    const least = Number.parseFloat(getComputedStyle(el).minHeight) || 480;
    const now = list.current;
    const s: Shape = shapeFor(now.length, w, home, now.every((n) => n.face === undefined));
    // On a low window the hub and the nodes of the home are smaller, so all of it is on the screen.
    const k = s.ring ? Math.min(1, Math.max(0.72, Math.min(w, least) / 600)) : 1;
    const fit: Shape = k < 1 ? { ...s, hub: s.hub * k, base: Math.max(22, s.base * k), arm: s.arm * k } : s;
    const p = plan(now.map((n) => n.weight ?? 0.5), { w, h: least }, fit, document.documentElement.dir === "rtl");
    made.current = { w, h: p.h, hub: fit.hub, ring: p.ring, fits: p.h <= least, key: `${w}/${window.innerHeight}` };
    el.style.height = `${p.h}px`;
    el.style.setProperty("--hub", `${fit.hub}px`);
    el.style.setProperty("--label", `${fit.labelW}px`);
    el.dataset.fits = String(p.h <= least);
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    cv.width = Math.round(w * dpr);
    cv.height = Math.round(p.h * dpr);
    const before = movers.current;
    const next = new Map<string, Mover>();
    now.forEach((n, i) => {
      const at = p.places[i];
      const old = before.get(n.key);
      next.set(n.key, old ? { ...old, hx: at.x, hy: at.y, r: at.r, held: false } : mover(at.x, at.y, at.r, (before.size ? 0.05 : 0.42) + i * 0.035));
      const li = els.current.get(n.key);
      li?.style.setProperty("--r", `${at.r}px`);
      if (li) li.dataset.up = String(at.up);
    });
    movers.current = next;
    wake();
  }, [home, wake]);

  useLayoutEffect(() => {
    list.current = nodes;
  });
  useLayoutEffect(() => {
    arrange();
  }, [shape, arrange]);
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    // A new width (or window height) makes a new picture; the space's own height is set by arrange().
    const look = () => {
      if (el.clientWidth && made.current.key !== `${el.clientWidth}/${window.innerHeight}`) arrange();
    };
    const size = new ResizeObserver(look);
    size.observe(el);
    window.addEventListener("resize", look);
    const seen = new IntersectionObserver(([e]) => {
      shown.current = e.isIntersecting;
      if (e.isIntersecting) return wake();
      cancelAnimationFrame(raf.current);
      raf.current = 0;
    });
    seen.observe(el);
    return () => {
      size.disconnect();
      seen.disconnect();
      window.removeEventListener("resize", look);
      cancelAnimationFrame(raf.current);
      raf.current = 0;
    };
  }, [arrange, wake]);

  /** Under the mouse, or the keyboard's focus, a node grows and says more. */
  const grow = (key: string, on: boolean) => {
    const m = movers.current.get(key);
    const el = els.current.get(key);
    if (!m || !el) return;
    m.goal = on ? 1.22 : 1;
    if (on) el.dataset.big = "true";
    else delete el.dataset.big;
  };

  // Pulling a node with the mouse; a finger too when the whole space is on the screen (else it scrolls the page).
  const drag = useRef<{ key: string; id: number; x: number; y: number; dx: number; dy: number; moved: boolean } | null>(null);
  const onDown = (e: React.PointerEvent, key: string) => {
    const m = movers.current.get(key);
    if (!m || e.button !== 0 || calm() || (e.pointerType !== "mouse" && !made.current.fits)) return;
    drag.current = { key, id: e.pointerId, x: e.clientX, y: e.clientY, dx: m.x - e.clientX, dy: m.y - e.clientY, moved: false };
  };
  useEffect(() => {
    const move = (e: PointerEvent) => {
      const d = drag.current;
      const m = d && movers.current.get(d.key);
      if (!d || !m || e.pointerId !== d.id) return;
      if (!d.moved && Math.hypot(e.clientX - d.x, e.clientY - d.y) < 8) return;
      d.moved = true;
      m.held = true;
      const { w, h } = made.current;
      m.x = Math.min(w / 2 - m.r, Math.max(m.r - w / 2, e.clientX + d.dx));
      m.y = Math.min(h / 2 - m.r, Math.max(m.r - h / 2, e.clientY + d.dy));
      m.vx = m.vy = 0;
      els.current.get(d.key)?.setAttribute("data-held", "true");
    };
    const up = (e: PointerEvent) => {
      const d = drag.current;
      if (!d || e.pointerId !== d.id) return;
      drag.current = null;
      const m = movers.current.get(d.key);
      if (m) m.held = false;
      els.current.get(d.key)?.removeAttribute("data-held");
      if (!d.moved) return;
      // The click that ends a pull opens nothing.
      const swallow = (c: MouseEvent) => {
        c.preventDefault();
        c.stopPropagation();
      };
      window.addEventListener("click", swallow, { capture: true, once: true });
      window.setTimeout(() => window.removeEventListener("click", swallow, { capture: true }), 0);
    };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
    window.addEventListener("pointercancel", up);
    return () => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
      window.removeEventListener("pointercancel", up);
    };
  }, []);

  // A press: home shrinks into its button in the corner (the reference's last second), so everyone sees where it went;
  // on a page the camera goes into the pressed node.
  const go = (e: React.MouseEvent<HTMLElement>, href: string) => {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return;
    const el = box.current;
    if (!el || calm() || !("animate" in el)) {
      if (!onLeave) return;
      e.preventDefault();
      router.push(href);
      return whenOpen(href, onLeave);
    }
    e.preventDefault();
    router.prefetch(href);
    const all = el.getBoundingClientRect();
    const middle = (r: DOMRect) => ({ x: r.x + r.width / 2, y: r.y + r.height / 2 });
    const from = middle(all);
    const button = home ? document.querySelector("[data-nodes-home]")?.getBoundingClientRect() : undefined;
    const to = button && middle(button);
    const at = middle(e.currentTarget.getBoundingClientRect());
    el.style.transformOrigin = to ? "50% 50%" : `${at.x - all.x}px ${at.y - all.y}px`;
    const last = to ? { transform: `translate(${to.x - from.x}px, ${to.y - from.y}px) scale(0.06)`, opacity: 0.4 } : { transform: "scale(3.2)", opacity: 0 };
    const run = el.animate([{ transform: "none", opacity: 1 }, last], { duration: LEAVE_MS, easing: to ? "cubic-bezier(0.6, 0, 0.2, 1)" : "cubic-bezier(0.5, 0, 0.8, 0.4)", fill: "forwards" });
    run.onfinish = () => {
      router.push(href);
      if (onLeave) whenOpen(href, onLeave);
      // Still here (a slow page): it comes back.
      window.setTimeout(() => run.cancel(), WAIT_MS + 300);
    };
  };

  return (
    <div ref={box} className={cn("nd-space", home && "is-home", className)}>
      <canvas ref={canvas} aria-hidden="true" className="nd-arms" />
      <nav aria-label={label} aria-hidden={quiet || undefined}>
        <ul>
          {nodes.map((n) => (
            <li
              key={n.key}
              ref={(el) => {
                if (el) els.current.set(n.key, el);
                else els.current.delete(n.key);
              }}
              className="nd-node"
            >
              <Link
                href={n.href}
                draggable={false}
                aria-current={n.active ? "page" : undefined}
                tabIndex={quiet ? -1 : undefined}
                onClick={(e) => go(e, n.href)}
                onPointerDown={(e) => onDown(e, n.key)}
                onPointerEnter={(e) => e.pointerType === "mouse" && grow(n.key, true)}
                onPointerLeave={() => grow(n.key, false)}
                onFocus={(e) => e.currentTarget.matches(":focus-visible") && grow(n.key, true)}
                onBlur={() => grow(n.key, false)}
              >
                <span className="nd-disc" data-photo={n.photo || undefined}>
                  {n.ring !== undefined && (
                    <svg aria-hidden="true" viewBox="0 0 100 100" className="nd-ring">
                      <circle cx="50" cy="50" r="46" />
                      {n.ring > 0 && <circle cx="50" cy="50" r="46" pathLength={100} strokeDasharray={`${Math.min(100, Math.round(n.ring * 100))} 100`} className="is-done" />}
                    </svg>
                  )}
                  {n.face !== undefined && (
                    <span aria-hidden="true" className="nd-face num">
                      {n.face}
                    </span>
                  )}
                  {n.alert && <i aria-hidden="true" className="nd-alert" />}
                </span>
                <span className="nd-words">
                  <span dir="auto" className="nd-name">
                    {n.label}
                  </span>
                  {n.note && (
                    <span dir="auto" className="nd-note">
                      {n.note}
                    </span>
                  )}
                  {!!n.more?.length && (
                    <span aria-hidden="true" className="nd-more">
                      {n.more.slice(0, 4).map((m) => (
                        <span key={m.label} data-bad={m.bad || undefined}>
                          {m.label} <b className="num">{m.value}</b>
                        </span>
                      ))}
                    </span>
                  )}
                </span>
                {!!n.badge && <span className="nd-badge num">{n.badge}</span>}
                {n.hint && <span className="sr-only">{n.hint}</span>}
              </Link>
            </li>
          ))}
        </ul>
      </nav>
      <div className="nd-hub">{hub}</div>
    </div>
  );
}
