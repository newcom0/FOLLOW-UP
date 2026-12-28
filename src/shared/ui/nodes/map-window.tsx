"use client";

import { ChevronDown, ChevronUp, X } from "lucide-react";
import { createContext, useContext, useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from "react";
import { useFmt } from "@/shared/lib/i18n";
import { cn } from "@/shared/lib/utils";
import { DialogAnchorContext, type DialogAnchor } from "../dialog-anchor";
import { useWindowSlots, WindowSlotsProvider } from "../window-parts";

export interface MapPanel {
  size: "side" | "page";
  close: () => void;
  /** On a phone: only its title is up, and the nodes behind it are in sight. */
  low: boolean;
  /** What is inside it says its own title (a page of the site). */
  ownTitle: boolean;
}

/** What the map gives to the windows on it (features/nodes-map provides it). */
export interface MapApi {
  /** A window opened on the open node, or closed. */
  setPanel: (panel: MapPanel | null) => void;
  /** Runs what closes something. One that was opened from another part of the map goes back there instead. */
  leave: (close: () => void) => void;
  /** The element of a node that is in sight, by its key; without a key the open node. */
  node: (key?: string) => HTMLElement | null;
  /** The strip that a form beside a node stands in; null where there is no room for one (a phone). */
  room: () => { left: number; right: number } | null;
  /** Makes room for a form and draws an arm from that node to it. */
  tie: (key: string | undefined, to: Element | null) => void;
  /** A window further along the path is open: the ones of the nodes before it wait unseen until it closes. */
  behind?: boolean;
}

export const MapContext = createContext<MapApi | null>(null);

/**
 * A window that belongs to the open node, tied to it by an arm: beside it on a computer, up from the bottom on a phone,
 * where it can be let down to its title to see the nodes behind it. Not a modal one: the map round it still works. `page` is the wide one, for a tool that needs the room. What is inside
 * follows the window's own width (the container "nd-win", app/styles.css), and forms opened from it open over it.
 * Its order is the same everywhere: title, what it is, its parts, the open part, its foot (window-parts.tsx).
 */
export function MapWindow({
  title,
  onClose,
  size = "side",
  actions,
  children,
  className,
  bare,
  low: startsLow = false,
  ownTitle = false,
}: {
  title: React.ReactNode;
  onClose: () => void;
  size?: "side" | "page";
  /** Buttons beside its title. */
  actions?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
  /** The content fills the window and scrolls itself (a chat). */
  bare?: boolean;
  /** On a phone it starts let down: the nodes of this one matter more than what the window says. */
  low?: boolean;
  /** The content has a main title of its own (a page of the site). */
  ownTitle?: boolean;
}) {
  const { tr } = useFmt();
  const map = useContext(MapContext);
  const box = useRef<HTMLElement>(null);
  const id = useId();
  const close = useRef(onClose);
  useEffect(() => {
    close.current = onClose;
  });
  const [low, setLow] = useState(startsLow);
  const leave = map?.leave;
  const shut = useMemo(() => () => (leave ? leave(() => close.current()) : close.current()), [leave]);
  const setPanel = map?.setPanel;
  useEffect(() => {
    setPanel?.({ size, close: shut, low, ownTitle });
    return () => setPanel?.(null);
  }, [setPanel, size, shut, low, ownTitle]);
  // Opened with the keyboard: the reading goes on in the window.
  useEffect(() => {
    if (document.activeElement?.matches(".nd-circle:focus-visible")) box.current?.focus({ preventScroll: true });
  }, []);
  // Closed from the keyboard: back to the open node, not to the top of the page.
  const node = map?.node;
  useLayoutEffect(() => {
    const el = box.current;
    return () => {
      if (!el?.contains(document.activeElement)) return;
      requestAnimationFrame(() => document.activeElement === document.body && node?.()?.focus({ preventScroll: true }));
    };
  }, [node]);
  // A pull on its title lets it down or takes it up (only a phone's window: elsewhere the button is not there).
  const pull = useRef<{ y: number; id: number } | null>(null);
  const pulled = (e: React.PointerEvent) => {
    const by = pull.current?.id === e.pointerId ? e.clientY - pull.current.y : 0;
    pull.current = null;
    if (Math.abs(by) > 32) setLow(by > 0);
  };
  const [slots, setLead, setTabs, setFoot] = useWindowSlots();
  const anchor = useMemo<DialogAnchor>(() => ({ el: () => box.current, over: true }), []);

  if (map?.behind) return null;
  return (
    <section ref={box} role="dialog" aria-modal="false" aria-labelledby={id} tabIndex={-1} data-map-window={size} data-low={low || undefined} data-bare={bare || undefined} className={cn("nd-win", className)}>
      <header
        className="nd-win-head"
        onPointerDown={(e) => {
          if (e.pointerType !== "mouse") pull.current = { y: e.clientY, id: e.pointerId };
        }}
        onPointerUp={pulled}
        onPointerCancel={pulled}
      >
        <h2 id={id} dir="auto">
          {title}
        </h2>
        {actions}
        <button
          type="button"
          onClick={() => setLow(!low)}
          aria-expanded={!low}
          aria-label={low ? tr("ارفع النافذة", "Pull the window up") : tr("أنزل النافذة لترى الدوائر", "Let the window down to see the circles")}
          className="nd-win-x nd-win-fold"
        >
          {low ? <ChevronUp size={20} aria-hidden="true" /> : <ChevronDown size={20} aria-hidden="true" />}
        </button>
        <button type="button" onClick={shut} aria-label={tr("إغلاق", "Close")} className="nd-win-x">
          <X size={18} aria-hidden="true" />
        </button>
      </header>
      <div ref={setLead} className="win-lead" />
      <div ref={setTabs} className="win-tabs-slot" />
      <DialogAnchorContext value={anchor}>
        <WindowSlotsProvider value={slots}>
          <div className={cn("nd-win-body", bare && "is-bare")}>{children}</div>
        </WindowSlotsProvider>
      </DialogAnchorContext>
      <div ref={setFoot} className="win-foot" />
    </section>
  );
}

/** Whatever window opens inside opens beside this node of the map, tied to it (no key: the open node). */
export function NearNode({ node, children }: { node?: string; children: React.ReactNode }) {
  const map = useContext(MapContext);
  const anchor = useMemo<DialogAnchor | null>(() => map && { el: () => map.node(node), room: map.room, tie: (to) => map.tie(node, to) }, [map, node]);
  return <DialogAnchorContext value={anchor}>{children}</DialogAnchorContext>;
}
