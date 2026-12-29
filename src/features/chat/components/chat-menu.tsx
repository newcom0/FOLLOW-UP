import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { useFmt } from "@/shared/lib/i18n";
import { cn } from "@/shared/lib/utils";

/** Where a menu opens: the point that was pressed, or under a button (`flip`: its top edge, for when it goes above). */
export interface Spot {
  x: number;
  y: number;
  flip?: number;
}

export const spotAt = (e: { clientX: number; clientY: number }): Spot => ({ x: e.clientX, y: e.clientY });
export function spotUnder(el: Element): Spot {
  const r = el.getBoundingClientRect();
  return { x: document.documentElement.dir === "rtl" ? r.right : r.left, y: r.bottom + 4, flip: r.top - 4 };
}

export interface MenuItem {
  key: string;
  label: string;
  icon: React.ReactNode;
  run: () => void;
  /** Red: it deletes. */
  danger?: boolean;
}

/**
 * The chat's menu, for a message or a chat in the list: it opens where the person pressed, always whole on the screen,
 * over any window (the browser's top layer). A press anywhere else, Escape or the wheel closes it and does nothing more.
 * Arrow keys move in it. `children` stand above the rows (a message's quick reactions).
 */
export function ChatMenu({ spot, label, items, onClose, children }: { spot: Spot; label: string; items: MenuItem[]; onClose: () => void; children?: React.ReactNode }) {
  const { lang } = useFmt();
  const rtl = lang === "ar";
  const layer = useRef<HTMLDivElement>(null);
  const card = useRef<HTMLDivElement>(null);
  const [at, setAt] = useState<{ left: number; top: number } | null>(null);
  const close = useRef(onClose);
  useEffect(() => {
    close.current = onClose;
  });

  useLayoutEffect(() => {
    const el = card.current;
    const back = document.activeElement as HTMLElement | null;
    if (!el) return;
    try {
      layer.current?.showPopover();
    } catch {
      /* shown already, or no popovers in this browser */
    }
    const place = () => {
      const { offsetWidth: w, offsetHeight: h } = el;
      const left = Math.max(8, Math.min(rtl ? spot.x - w : spot.x, innerWidth - 8 - w));
      const fits = spot.y + h <= innerHeight - 8;
      const top = fits ? spot.y : Math.max(8, Math.min((spot.flip ?? spot.y) - h, innerHeight - 8 - h));
      setAt((was) => (was?.left === left && was.top === top ? was : { left, top }));
    };
    place();
    el.querySelector<HTMLElement>("[role=menuitem], button")?.focus({ preventScroll: true });
    // A phone's keyboard going down makes the screen taller: the menu stays, whole.
    addEventListener("resize", place);
    const key = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      e.preventDefault(); // this menu only, not the window under it
      e.stopPropagation();
      close.current();
      back?.focus?.({ preventScroll: true });
    };
    document.addEventListener("keydown", key, true);
    return () => {
      removeEventListener("resize", place);
      document.removeEventListener("keydown", key, true);
    };
  }, [spot, rtl]);

  const move = (e: React.KeyboardEvent) => {
    if (!["ArrowDown", "ArrowUp", "Home", "End"].includes(e.key)) return;
    e.preventDefault();
    const rows = [...(card.current?.querySelectorAll<HTMLElement>("[role=menuitem]") ?? [])];
    const now = rows.indexOf(document.activeElement as HTMLElement);
    const next = e.key === "Home" ? 0 : e.key === "End" ? rows.length - 1 : (now + (e.key === "ArrowDown" ? 1 : -1) + rows.length) % rows.length;
    rows[next]?.focus();
  };

  return (
    <div ref={layer} popover="manual" className="cm-out cm-layer" dir={rtl ? "rtl" : "ltr"}>
      <div
        aria-hidden="true"
        className="cm-shade"
        onClick={onClose}
        onWheel={onClose}
        onContextMenu={(e) => {
          e.preventDefault();
          onClose();
        }}
      />
      {/* The rows are buttons: the arrows only move between them. */}
      {/* eslint-disable-next-line jsx-a11y/no-static-element-interactions */}
      <div ref={card} onKeyDown={move} onContextMenu={(e) => e.preventDefault()} className={cn("cm-pop", at && "is-placed")} style={at ?? { left: 0, top: 0 }}>
        {children}
        {items.length > 0 && (
          <div role="menu" aria-label={label} className="cm-menu">
            {items.map((it) => (
              <button
                key={it.key}
                type="button"
                role="menuitem"
                onClick={() => {
                  onClose();
                  it.run();
                }}
                className={cn("cm-item", it.danger && "is-danger")}
              >
                {it.icon}
                {it.label}
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
