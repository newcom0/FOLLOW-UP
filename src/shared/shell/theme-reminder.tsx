import { Palette, X } from "lucide-react";
import { useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { FROM_KEY } from "@/shared/lib/boot";
import { useFmt } from "@/shared/lib/i18n";
import { useLook } from "@/shared/lib/look";
import { Button } from "@/shared/ui";
import { LookPicture } from "./look-picture";
import { isOpening, partOf, REMINDER_KEY, SECONDS, themesToShow, WAIT } from "./reminder";

/** Seen, closed or used since the site was opened: it doesn't come again on the next page. */
let done = false;
/** What its count had left when its button went away (in the app every page has a top row of its own): it goes on from there.
 *  After signing in it hangs from another button, and starts anew. */
let kept: { inside: boolean; left: number } | null = null;

/** Read once, and taken away: it is about this page only. The sign-in page asks, and then the site itself. */
let cameFrom: string | undefined;
function pageBefore() {
  if (cameFrom !== undefined) return cameFrom;
  cameFrom = document.referrer;
  try {
    cameFrom = sessionStorage.getItem(FROM_KEY) ?? cameFrom;
    sessionStorage.removeItem(FROM_KEY);
  } catch {
    // Storage turned off: what the browser says.
  }
  return cameFrom;
}
const loadedAgain = () => performance.getEntriesByType("navigation").some((n) => (n as PerformanceNavigationTiming).type === "reload");

function starts(inside: boolean) {
  if (done || typeof window === "undefined") return -1;
  if (kept?.inside === inside) return kept.left;
  let off = false;
  try {
    off = localStorage.getItem(REMINDER_KEY) === "off";
  } catch {
    // Storage turned off: nothing could be asked for.
  }
  return isOpening({ off, from: pageBefore(), site: location.origin, again: loadedAgain() }) ? SECONDS + WAIT : -1;
}

/** Something else has the person's eyes: a window, a menu, the welcome. The count stands still behind it. */
const elsewhere = () => document.hidden || !!document.querySelector('dialog[open], [role="menu"], .look-panel[role="dialog"], .welcome');

/**
 * "The site has themes" (Yasser, 27 December 2026: "when someone opens the site, a reminder with timer pops up with a
 * button to tell and direct them to change the theme"). A small window that hangs by a thread from the button the themes
 * are behind (`from`: the palette in the top row, or on the sign-in page), so it also shows where to find them later.
 * It counts its seconds in a ring and leaves by itself; the count waits while the mouse or the keyboard is on it.
 * `inside`: the person is signed in. `found`: the themes are open, there is nothing left to say.
 */
export function ThemeReminder({ from, where, inside = false, member, found, onOpen }: { from: React.RefObject<HTMLElement | null>; where: string; inside?: boolean; member: boolean; found: boolean; onOpen: () => void }) {
  const { tr } = useFmt();
  const look = useLook();
  const [left, setLeft] = useState(() => starts(inside));
  const box = useRef<HTMLDivElement>(null);
  const title = useId();
  if (found && left >= 0) setLeft(-1);
  const part = partOf(left);
  const counting = part !== "gone";
  const seen = part === "shown" || part === "leaving";

  useEffect(() => {
    if (!counting) return;
    const tick = setInterval(() => {
      // On its way out nothing holds it: the mouse is still there, on the button that closed it.
      const held = elsewhere() || !!box.current?.matches(":hover, :focus-within");
      setLeft((s) => (held && s > 0 ? s : s - 1));
    }, 1000);
    return () => clearInterval(tick);
  }, [counting]);
  useEffect(() => {
    kept = { inside, left };
    if (left <= 0) done = true;
  }, [left, inside]);

  // It waits behind an open menu. The website's styles see that by themselves (theme-reminder.css), the app's are told
  // (mobile/src/html/phone.css).
  const [behind, setBehind] = useState(false);
  useEffect(() => {
    if (!seen) return;
    const look = setInterval(() => setBehind(elsewhere()), 200);
    return () => clearInterval(look);
  }, [seen]);

  // Escape closes it from the keyboard, when the focus is in it; the Nodes map behind it stays where it is.
  useEffect(() => {
    if (!seen) return;
    const key = (e: KeyboardEvent) => {
      if (e.key !== "Escape" || !box.current?.contains(document.activeElement)) return;
      e.preventDefault();
      e.stopPropagation();
      from.current?.focus();
      setLeft(0);
    };
    document.addEventListener("keydown", key, true);
    return () => document.removeEventListener("keydown", key, true);
  }, [seen, from]);

  // Under its button, wherever that is on this screen. Written on it at once, before it is painted, and kept as its style
  // for the app, which draws the thread only from that.
  const [spot, setSpot] = useState<Record<string, string>>();
  useLayoutEffect(() => {
    if (!seen) return;
    const put = () => {
      const at = from.current?.getBoundingClientRect();
      if (!at || !box.current) return;
      const middle = at.left + at.width / 2, wide = document.documentElement.clientWidth, own = box.current.offsetWidth;
      const x = Math.min(wide - own - 12, Math.max(12, middle < wide / 2 ? middle - 34 : middle + 34 - own));
      const next = { "--x": `${Math.round(x)}px`, "--y": `${Math.round(at.bottom)}px`, "--thread": `${Math.round(middle - x)}px` };
      for (const [name, value] of Object.entries(next)) box.current.style.setProperty(name, value);
      setSpot((was) => (was && was["--x"] === next["--x"] && was["--y"] === next["--y"] && was["--thread"] === next["--thread"] ? was : next));
    };
    // Told by the browser once it has laid the page out, still before it is painted.
    const placed = new ResizeObserver(put);
    placed.observe(box.current!);
    window.addEventListener("resize", put);
    return () => {
      placed.disconnect();
      window.removeEventListener("resize", put);
    };
  }, [seen, from]);

  if (!seen) return null;
  const never = () => {
    try {
      localStorage.setItem(REMINDER_KEY, "off");
    } catch {
      // Storage turned off: it is closed now, and comes again the next time.
    }
    setLeft(0);
  };
  return createPortal(
    <div ref={box} className="theme-tip" style={spot} data-leaving={part === "leaving" || undefined} data-behind={behind || undefined}>
      <aside aria-labelledby={title} className="look-panel">
        <div className="theme-tip-head">
          <h2 id={title}>{tr("غيّر شكل الموقع", "Change how the site looks")}</h2>
          <span className="theme-tip-time" aria-hidden="true">
            <svg viewBox="0 0 36 36">
              <circle cx="18" cy="18" r="16" />
              <circle cx="18" cy="18" r="16" pathLength="1" style={{ strokeDashoffset: 1 - left / SECONDS }} />
            </svg>
            {left}
          </span>
          <button type="button" className="theme-tip-close" aria-label={tr("إغلاق", "Close")} title={tr("إغلاق", "Close")} onClick={() => setLeft(0)}>
            <X size={17} aria-hidden="true" />
          </button>
        </div>
        <div className="theme-tip-themes" aria-hidden="true">
          {themesToShow(look, member).map((l) => (
            <span key={l.key} data-theme-picture={l.key}>
              <LookPicture look={l} />
            </span>
          ))}
        </div>
        <p>
          <span className="theme-tip-more">{tr("للموقع ثيمات فيها رسوم وحركة وموسيقى.", "The site has themes with drawings, motion and music.")} </span>
          {where}
        </p>
        <div className="theme-tip-foot">
          {/* The whole window is this button (its ::after), but for the two small ones. */}
          <Button pill className="theme-tip-go" onClick={onOpen}>
            <Palette size={16} aria-hidden="true" />
            {tr("غيّر الثيم", "Change the theme")}
          </Button>
          <button type="button" className="theme-tip-never" onClick={never}>
            {tr("لا تذكّرني مرة أخرى", "Don't remind me")}
          </button>
        </div>
      </aside>
    </div>,
    document.body,
  );
}
