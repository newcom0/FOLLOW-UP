import { LayoutGrid } from "lucide-react";
import Link from "next/link";
import { useLayoutEffect, useRef, useState } from "react";
import type { NavItem } from "@/shared/lib/access";
import { useFmt } from "@/shared/lib/i18n";
import { cn } from "@/shared/lib/utils";
import { PageIcon } from "@/shared/ui";
import { useMoves } from "@/shared/ui/animate";
import { AllPages } from "./all-pages";
import { howManyFit } from "./fits";
import { oftenFirst } from "./menu-groups";
import { useOpening } from "./side-menu";

/**
 * The pages in one pill in the middle of the top row; the open one is a lit pill inside it, and it glides from one page to
 * the next. As many pages as there is room for (another language, another window: counted again), and the last button
 * opens a window with all of them; on a page that is not in the pill, that button is lit and says its name.
 */
export function BoardMenu({ items, active }: { items: NavItem[]; active: string | undefined }) {
  const { tr, lang } = useFmt();
  const moves = useMoves();
  const [all, setAll] = useState(false);
  const [lit, opening] = useOpening(active);
  const nav = useRef<HTMLElement>(null);
  const mark = useRef<HTMLSpanElement>(null);
  const pages = oftenFirst(items);
  const [fit, setFit] = useState(pages.length);
  const keys = pages.map((p) => p.key).join();

  useLayoutEffect(() => {
    const pill = nav.current, row = pill?.parentElement;
    if (!pill || !row) return;
    // Its two ends: an open window is in the row too, and is not beside anything.
    const ends = [...row.children].filter((el) => el !== pill && !el.matches("dialog"));
    const count = () => {
      const wide = (el: Element) => el.getBoundingClientRect().width;
      const css = getComputedStyle(row);
      // The two ends of the row are as wide as what is in them; the pill has the rest.
      const beside = ends.reduce((sum, el) => sum + wide(el) + parseFloat(css.columnGap), 0);
      const room = row.clientWidth - parseFloat(css.paddingInlineStart) - parseFloat(css.paddingInlineEnd) - beside;
      setFit(howManyFit([...pill.querySelectorAll("[data-page]")].map(wide), room - wide(pill.querySelector("button")!) - 12));
    };
    count();
    const seen = new ResizeObserver(count);
    for (const el of ends) seen.observe(el);
    seen.observe(row);
    // The letters may come after the page does, and they are wider than the ones that stood in for them.
    void document.fonts?.ready.then(count);
    return () => seen.disconnect();
  }, [keys, lang]);

  // From one page to the next: the lit pill glides under the words.
  const was = useRef<Element | null>(null);
  useLayoutEffect(() => {
    const pill = nav.current, from = was.current;
    const to = pill?.querySelector("[data-lit]") ?? null;
    was.current = to;
    if (moves && pill && mark.current && from && to && from !== to && pill.contains(from)) moves.glide(pill, mark.current, from, to);
  }, [lit, fit, moves]);

  const here = pages.findIndex((p) => p.key === lit);
  const elsewhere = here >= fit ? pages[here] : undefined;
  const allPages = tr("كل الصفحات", "All pages");
  return (
    <>
      <nav ref={nav} aria-label={tr("القائمة الرئيسية", "Main menu")} className="bd-menu">
        {pages.map((p, i) => (
          <Link
            key={p.key}
            href={p.href}
            data-page={p.key}
            data-lit={(p.key === lit && i < fit) || undefined}
            aria-current={p.key === active ? "page" : undefined}
            onNavigate={() => opening(p.key)}
            onPointerEnter={(e) => moves?.playIcon(e.currentTarget.querySelector("svg"), p.key)}
            className={cn("bd-page", i >= fit && "is-out")}
          >
            <PageIcon k={p.key} />
            {tr(p.ar, p.en)}
          </Link>
        ))}
        <button
          type="button"
          aria-haspopup="dialog"
          aria-label={elsewhere ? `${tr(elsewhere.ar, elsewhere.en)}${tr("، ", ", ")}${allPages}` : allPages}
          title={allPages}
          data-lit={elsewhere ? true : undefined}
          onClick={() => setAll(true)}
          className="bd-page"
        >
          {elsewhere ? <PageIcon k={elsewhere.key} /> : <LayoutGrid aria-hidden="true" strokeWidth={1.75} />}
          {elsewhere && tr(elsewhere.ar, elsewhere.en)}
        </button>
        <span ref={mark} aria-hidden="true" className="slide-mark" />
      </nav>
      <AllPages items={items} active={active} open={all} onClose={() => setAll(false)} />
    </>
  );
}
