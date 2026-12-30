import { type FocusEvent, type PointerEvent, type ReactNode, useEffect, useRef } from "react";
import { useMoves } from "@/shared/ui/animate";

/**
 * The names beside the narrow menu (from Animate UI's Tooltip): the name of the circle pointed at, at once, and the same tag
 * glides to the next circle. `named(name)` goes on each link: it is its `title` where the movements aren't there. `also` is
 * what else happens when it is pointed at. The tag goes inside the menu's own box, outside the part that scrolls.
 */
export function useNameTip(small: boolean): [ReactNode, (name: string, also?: (el: HTMLElement) => void) => object] {
  const moves = useMoves();
  const tip = useRef<HTMLSpanElement>(null);
  const going = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(going.current), []);

  // Not at once: on the way from one circle to the next the tag stays.
  const hide = () => {
    clearTimeout(going.current);
    going.current = setTimeout(() => {
      if (tip.current) moves?.hideTip(tip.current);
    }, 90);
  };
  const show = (el: HTMLElement, name: string) => {
    // The open page says its name itself, at its top.
    if (el.dataset.lit) return hide();
    clearTimeout(going.current);
    const tag = tip.current, menu = tag?.parentElement;
    if (!moves || !tag || !menu) return;
    const at = el.getBoundingClientRect();
    moves.showTip(tag, name, at.top + at.height / 2 - menu.getBoundingClientRect().top);
  };

  const named = (name: string, also?: (el: HTMLElement) => void) => ({
    title: small && !moves ? name : undefined,
    onPointerEnter: (e: PointerEvent<HTMLElement>) => {
      if (e.pointerType === "touch") return;
      also?.(e.currentTarget);
      show(e.currentTarget, name);
    },
    onPointerLeave: hide,
    onPointerDown: hide,
    onFocus: (e: FocusEvent<HTMLElement>) => {
      if (!e.currentTarget.matches(":focus-visible")) return;
      also?.(e.currentTarget);
      show(e.currentTarget, name);
    },
    onBlur: hide,
  });
  return [small && moves ? <span ref={tip} aria-hidden="true" className="nb-tip" /> : null, named];
}
