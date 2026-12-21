"use client";

import { Check } from "lucide-react";
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { cn } from "@/shared/lib/utils";

interface Row {
  value: string;
  label: string;
  disabled: boolean;
  /** The heading of its <optgroup>, on the first row of each group. */
  group?: string;
}

/** The rows of a <select>, read from the element itself (so every list on the site works, whoever wrote it). */
function rowsOf(sel: HTMLSelectElement): Row[] {
  const rows: Row[] = [];
  let lastGroup: HTMLOptGroupElement | null = null;
  for (const o of Array.from(sel.options)) {
    if (o.hidden) continue;
    const g = o.parentElement instanceof HTMLOptGroupElement ? o.parentElement : null;
    rows.push({ value: o.value, label: o.label || o.text, disabled: o.disabled || !!g?.disabled, group: g && g !== lastGroup ? g.label : undefined });
    lastGroup = g;
  }
  return rows;
}

/** Sets the select's value the way a person would, so React's onChange and plain listeners both hear it. */
function choose(sel: HTMLSelectElement, value: string) {
  if (sel.value === value) return;
  Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, "value")!.set!.call(sel, value);
  sel.dispatchEvent(new Event("input", { bubbles: true }));
  sel.dispatchEvent(new Event("change", { bubbles: true }));
}

/** A select this list takes over: one value, a closed box (not a list box), not opted out with data-native. */
const ours = (t: EventTarget | null): HTMLSelectElement | null => {
  const sel = t instanceof Element ? t.closest("select") : null;
  return sel && !sel.multiple && sel.size <= 1 && !sel.disabled && !sel.closest("[data-native]") ? sel : null;
};

/**
 * Every dropdown on the site opens the site's own list, never the browser's (Yasser, 21 December 2026: "the select
 * list or scroll-down list, always make them based on our site, not the normal browser ones"). The page keeps real
 * <select> elements (forms, labels, screen readers, the browser tests and the arrow keys on a closed box work as
 * before); when one is pressed (or opened from the keyboard: Space, Enter, Alt+Down, F4) the browser's list is stopped
 * and this one opens in its place, in every browser and on phones: a card of rounded rows under the box (above it when
 * there is no room), the chosen row ticked, groups headed, arrows, Home/End, Enter and the first letters to move and
 * choose, Escape to close. It is drawn in the top layer (a popover), so it shows above open windows too. Mounted once
 * for the whole site (app/providers.tsx). A select inside [data-native] keeps the browser's list.
 */
export function SelectMenus() {
  const [open, setOpen] = useState<{ sel: HTMLSelectElement; rows: Row[] } | null>(null);
  const [active, setActive] = useState(-1);
  const box = useRef<HTMLDivElement>(null);
  const typed = useRef({ text: "", at: 0 });

  const close = useCallback((refocus: boolean) => {
    setOpen((o) => {
      if (o && refocus) o.sel.focus({ preventScroll: true });
      return null;
    });
  }, []);

  // Opening: a press on a select, or the keys that open one.
  useEffect(() => {
    const show = (sel: HTMLSelectElement) => {
      const rows = rowsOf(sel);
      setActive(Math.max(0, rows.findIndex((r) => r.value === sel.value)));
      setOpen({ sel, rows });
    };
    const press = (e: MouseEvent) => {
      if (e.button !== 0) return;
      const sel = ours(e.target);
      if (!sel) return;
      // Stops the browser's own list; focus stays where a press would put it.
      e.preventDefault();
      sel.focus({ preventScroll: true });
      // A second press on the same box closes its list, as the browser's does.
      if (open?.sel === sel) setOpen(null);
      else show(sel);
    };
    const key = (e: KeyboardEvent) => {
      const sel = ours(e.target);
      if (!sel) return;
      const opens = e.key === " " || e.key === "Enter" || e.key === "F4" || (e.altKey && (e.key === "ArrowDown" || e.key === "ArrowUp"));
      if (!opens) return;
      e.preventDefault();
      show(sel);
    };
    document.addEventListener("mousedown", press, true);
    document.addEventListener("keydown", key, true);
    return () => {
      document.removeEventListener("mousedown", press, true);
      document.removeEventListener("keydown", key, true);
    };
  }, [open]);

  // Placed under the box (above it when there is no room), as wide as it at least; shown in the top layer.
  useLayoutEffect(() => {
    const el = box.current;
    if (!open || !el) return;
    try {
      el.showPopover();
    } catch {
      /* already shown, or a browser without popovers: it is still fixed on top */
    }
    const r = open.sel.getBoundingClientRect();
    const h = el.offsetHeight;
    const below = innerHeight - r.bottom - 8;
    const up = below < Math.min(h, 240) && r.top > below;
    el.style.minWidth = `${Math.max(r.width, 160)}px`;
    const w = el.offsetWidth;
    const rtl = getComputedStyle(open.sel).direction === "rtl";
    let left = rtl ? r.right - w : r.left;
    left = Math.min(Math.max(8, left), innerWidth - 8 - w);
    el.style.left = `${left}px`;
    el.style.top = up ? `${Math.max(8, r.top - 6 - Math.min(h, r.top - 14))}px` : `${r.bottom + 6}px`;
    el.style.maxHeight = `${Math.max(160, (up ? r.top : below) - 14)}px`;
    el.dataset.side = up ? "up" : "down";
    el.querySelector<HTMLElement>('[aria-selected="true"]')?.scrollIntoView({ block: "nearest" });
  }, [open]);

  // Closing: a press outside, scrolling the page, resizing, leaving the window.
  useEffect(() => {
    if (!open) return;
    const away = (e: Event) => {
      if (!box.current?.contains(e.target as Node) && e.target !== open.sel) close(false);
    };
    const scrolled = (e: Event) => {
      if (!box.current?.contains(e.target as Node)) close(false);
    };
    const gone = () => close(false);
    document.addEventListener("pointerdown", away, true);
    window.addEventListener("scroll", scrolled, true);
    window.addEventListener("resize", gone);
    window.addEventListener("blur", gone);
    return () => {
      document.removeEventListener("pointerdown", away, true);
      window.removeEventListener("scroll", scrolled, true);
      window.removeEventListener("resize", gone);
      window.removeEventListener("blur", gone);
    };
  }, [open, close]);

  // The keyboard while it is open (the focus stays on the select, as with the browser's own list).
  useEffect(() => {
    if (!open) return;
    const { rows, sel } = open;
    const step = (from: number, by: number) => {
      for (let i = from + by; i >= 0 && i < rows.length; i += by) if (!rows[i].disabled) return i;
      return from;
    };
    const key = (e: KeyboardEvent) => {
      if (e.target !== sel && !box.current?.contains(e.target as Node)) return;
      const k = e.key;
      if (k === "Escape" || k === "Tab") {
        if (k === "Escape") e.preventDefault();
        close(k === "Escape");
        return;
      }
      e.preventDefault();
      e.stopPropagation();
      if (k === "ArrowDown") setActive((a) => step(a, 1));
      else if (k === "ArrowUp") setActive((a) => step(a, -1));
      else if (k === "Home") setActive(step(-1, 1));
      else if (k === "End") setActive(step(rows.length, -1));
      else if (k === "Enter" || k === " ") {
        setActive((a) => {
          if (rows[a] && !rows[a].disabled) choose(sel, rows[a].value);
          return a;
        });
        close(true);
      } else if (k.length === 1) {
        const now = Date.now();
        typed.current = { text: (now - typed.current.at < 700 ? typed.current.text : "") + k.toLowerCase(), at: now };
        const i = rows.findIndex((r) => !r.disabled && r.label.toLowerCase().startsWith(typed.current.text));
        if (i >= 0) setActive(i);
      }
    };
    // Before the opening listener above, so Space/Enter here choose instead of opening it again.
    window.addEventListener("keydown", key, true);
    return () => window.removeEventListener("keydown", key, true);
  }, [open, close]);

  useEffect(() => {
    box.current?.querySelector<HTMLElement>(`[data-i="${active}"]`)?.scrollIntoView({ block: "nearest" });
  }, [active]);

  // Screen readers hear the open list and the row the arrows are on, through the select that keeps the focus.
  useEffect(() => {
    const sel = open?.sel;
    if (!sel) return;
    sel.setAttribute("aria-expanded", "true");
    sel.setAttribute("aria-controls", "sel-menu");
    sel.setAttribute("aria-activedescendant", `sel-opt-${active}`);
    return () => {
      sel.removeAttribute("aria-expanded");
      sel.removeAttribute("aria-controls");
      sel.removeAttribute("aria-activedescendant");
    };
  }, [open, active]);

  if (!open) return null;
  const { sel, rows } = open;
  // Inside the select's window when it is in one: an open window makes everything outside it unclickable.
  return createPortal(
    <div
      ref={box}
      popover="manual"
      role="listbox"
      id="sel-menu"
      tabIndex={-1}
      aria-label={sel.getAttribute("aria-label") ?? sel.labels?.[0]?.textContent ?? undefined}
      dir={getComputedStyle(sel).direction}
      className="sel-menu"
      onContextMenu={(e) => e.preventDefault()}
    >
      {rows.map((r, i) => (
        <div key={i} className="contents">
          {r.group && <div className="sel-group">{r.group}</div>}
          {/* The keyboard works on the select itself, which keeps the focus (the listener above), as with the browser's list. */}
          {/* eslint-disable-next-line jsx-a11y/click-events-have-key-events */}
          <div
            role="option"
            id={`sel-opt-${i}`}
            tabIndex={-1}
            data-i={i}
            aria-selected={r.value === sel.value}
            aria-disabled={r.disabled || undefined}
            className={cn("sel-row", i === active && "is-active")}
            onPointerMove={() => !r.disabled && active !== i && setActive(i)}
            onClick={() => {
              if (r.disabled) return;
              choose(sel, r.value);
              close(true);
            }}
          >
            <span className="min-w-0 flex-1 truncate">{r.label || " "}</span>
            {r.value === sel.value && <Check size={14} strokeWidth={2.5} aria-hidden="true" className="shrink-0" />}
          </div>
        </div>
      ))}
    </div>,
    sel.closest("dialog") ?? document.body,
  );
}
