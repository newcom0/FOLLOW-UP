"use client";
import { useEffect, useRef, useState } from "react";
import { clampPage, pageCount, pageItems } from "@/shared/lib/paging";
import { useQueryParam } from "@/shared/lib/query-param";
import { Pager } from "./pager";

/** How many rows a page shows when a list doesn't say. */
export const PAGE_SIZE = 20;

/**
 * Any list in pages (Yasser, 19 December 2026, a standing rule: "everywhere we must have pagination"). Give it the whole
 * list (filtered and sorted); it gives back the rows of the current page, the page control to put under them, and a
 * ref for the list's top, so a new page starts where the eye is.
 *
 * `param` keeps the page in the address (?page=2) so the back arrow and a shared link return to it; give each list on
 * one page its own name ("files-page"), or `null` for a list inside a dialog or a drawer, which keeps it to itself.
 * A page past the end reads as the last one. `resetOn`: what the list is filtered or searched by (a search text, a tab);
 * when it changes the list starts again at page 1, without a step in the history. The control shows nothing when all
 * fits on one page.
 */
export function usePaged<T>(
  list: readonly T[],
  { size = PAGE_SIZE, param = "page", label, resetOn }: { size?: number; param?: string | null; label: string; resetOn?: unknown },
) {
  const count = pageCount(list.length, size);
  const pages = Array.from({ length: count }, (_, i) => String(i + 1));
  const [fromAddress, setAddress] = useQueryParam(param ?? "_unused_page", "1", pages);
  const [own, setOwn] = useState(1);
  const page = clampPage(param ? Number(fromAddress) : own, count);
  const top = useRef<HTMLElement | null>(null);

  // A new search or filter starts at page 1 (the first time is the page as it opened: a shared ?page=3 is kept).
  const resetKey = JSON.stringify(resetOn ?? null);
  // A list's own page: set back while drawing (React's way to follow a changed input, with no extra round).
  const [ownKey, setOwnKey] = useState(resetKey);
  if (ownKey !== resetKey) {
    setOwnKey(resetKey);
    setOwn(1);
  }
  // A page in the address: taken out of it, replacing the history step.
  const seenKey = useRef(resetKey);
  useEffect(() => {
    if (seenKey.current === resetKey) return;
    seenKey.current = resetKey;
    if (!param) return;
    const url = new URL(window.location.href);
    if (!url.searchParams.has(param)) return;
    url.searchParams.delete(param);
    window.history.replaceState(null, "", url);
  }, [resetKey, param]);

  const go = (p: number) => {
    if (param) setAddress(String(p));
    else setOwn(p);
    const el = top.current;
    if (!el) return;
    // Back to the top of the list, unless it is already in view: of the window, or of the box it scrolls in (a dialog,
    // a side panel).
    let box: HTMLElement | null = el.parentElement;
    while (box && !/(auto|scroll)/.test(getComputedStyle(box).overflowY)) box = box.parentElement;
    const edge = box ? box.getBoundingClientRect().top : 0;
    if (el.getBoundingClientRect().top < Math.max(0, edge)) {
      const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      el.scrollIntoView({ block: "start", behavior: still ? "auto" : "smooth" });
    }
  };

  return {
    items: pageItems(list, page, size),
    page,
    /** Put on the list's box (or a heading above it): a new page scrolls back to it. */
    top: (el: HTMLElement | null) => {
      top.current = el;
    },
    pager: <Pager page={page} total={list.length} size={size} onPage={go} label={label} />,
  };
}
