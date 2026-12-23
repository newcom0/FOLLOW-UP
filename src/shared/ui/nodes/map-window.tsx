"use client";

import { X } from "lucide-react";
import { createContext, useContext, useEffect, useId, useMemo, useRef } from "react";
import { useFmt } from "@/shared/lib/i18n";
import { cn } from "@/shared/lib/utils";
import { DialogAnchorContext, type DialogAnchor } from "../dialog-anchor";

export interface MapPanel {
  size: "side" | "page";
  close: () => void;
}

/** What the map gives to the windows on it (features/nodes-map provides it). */
export interface MapApi {
  /** A window opened on the open node, or closed. */
  setPanel: (panel: MapPanel | null) => void;
  /** The element of a node that is in sight, by its key; without a key the open node. */
  node: (key?: string) => HTMLElement | null;
  /** Draws an arm from that node to a window. */
  tie: (key: string | undefined, to: Element | null) => void;
}

export const MapContext = createContext<MapApi | null>(null);

/**
 * A window that belongs to the open node, tied to it by an arm: beside it on a computer, up from the bottom on a phone.
 * Not a modal one: the map round it still works. `page` is the wide one, for a tool that needs the room. What is inside
 * follows the window's own width (the container "nd-win", app/styles.css), and forms opened from it open over it.
 */
export function MapWindow({
  title,
  onClose,
  size = "side",
  actions,
  children,
  className,
  bare,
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
}) {
  const { tr } = useFmt();
  const map = useContext(MapContext);
  const box = useRef<HTMLElement>(null);
  const id = useId();
  const close = useRef(onClose);
  useEffect(() => {
    close.current = onClose;
  });
  const setPanel = map?.setPanel;
  useEffect(() => {
    setPanel?.({ size, close: () => close.current() });
    return () => setPanel?.(null);
  }, [setPanel, size]);
  // Opened with the keyboard: the reading goes on in the window.
  useEffect(() => {
    if (document.activeElement?.matches(".nd-circle:focus-visible")) box.current?.focus({ preventScroll: true });
  }, []);
  const anchor = useMemo<DialogAnchor>(() => ({ el: () => box.current, over: true }), []);

  return (
    <section ref={box} role="dialog" aria-modal="false" aria-labelledby={id} tabIndex={-1} data-map-window={size} className={cn("nd-win", className)}>
      <header className="nd-win-head">
        <h2 id={id} dir="auto">
          {title}
        </h2>
        {actions}
        <button type="button" onClick={onClose} aria-label={tr("إغلاق", "Close")} className="nd-win-x">
          <X size={18} aria-hidden="true" />
        </button>
      </header>
      <DialogAnchorContext value={anchor}>
        <div className={cn("nd-win-body", bare && "is-bare")}>{children}</div>
      </DialogAnchorContext>
    </section>
  );
}

/** Whatever window opens inside opens beside this node of the map, tied to it (no key: the open node). */
export function NearNode({ node, children }: { node?: string; children: React.ReactNode }) {
  const map = useContext(MapContext);
  const anchor = useMemo<DialogAnchor | null>(() => map && { el: () => map.node(node), tie: (to) => map.tie(node, to) }, [map, node]);
  return <DialogAnchorContext value={anchor}>{children}</DialogAnchorContext>;
}
