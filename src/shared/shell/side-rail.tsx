import { LogOut, Palette } from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import type { User } from "@/shared/api/types";
import { activeNavKey, inAccountMenu, navFor } from "@/shared/lib/access";
import { BRAND } from "@/shared/lib/brand";
import { useFmt } from "@/shared/lib/i18n";
import { signOut as endSession } from "@/shared/lib/session";
import { hiddenNavKeys, useSiteLive } from "@/shared/lib/site";
import { cn } from "@/shared/lib/utils";
import { BrandMark } from "@/shared/ui";
import { NavIcon } from "./nav-icons";
import { ThemeDialog } from "./theme-dialog";

/** The ball's size (px): a little bigger than an icon's button (40), so it frames it. */
const BALL = 42;

const reduced = () =>
  typeof window !== "undefined" &&
  window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/**
 * The pages menu as a dark rail on the left (Yasser's reference video, 12 December 2026): the logo on top, one icon
 * per page, the theme and sign-out at the bottom. The page you are on sits on a glossy ball; moving to another page
 * slides the ball there, stretched like a drop while it travels, and a small tab on the rail's edge goes with it.
 * Pointing at an icon (or reaching it with the keyboard) shows its name beside the rail. On a phone the same rail is a
 * bar at the bottom of the screen, and the ball slides sideways. With "reduce motion" the ball simply moves.
 */
export function SideRail({ user }: { user: User }) {
  const { tr } = useFmt();
  const router = useRouter();
  const active = activeNavKey(usePathname());
  // A feature the CEO switched off leaves the menu (never the CEO's menu); the account menu's own items stay there.
  const hidden = hiddenNavKeys(useSiteLive(), user);
  const items = navFor(user.role).filter(
    (item) => !hidden.includes(item.key) && !inAccountMenu(item, user.role) && !item.insideProjects,
  );

  const rail = useRef<HTMLDivElement>(null);
  const list = useRef<HTMLUListElement>(null);
  const ball = useRef<HTMLSpanElement>(null);
  const at = useRef<{ x: number; y: number } | null>(null);
  const [tip, setTip] = useState<{
    label: string;
    top: number;
    left: number;
  } | null>(null);
  const [themesOpen, setThemesOpen] = useState(false);
  // The page just clicked: the ball goes there at once, like the reference, not when the new page has loaded.
  const [picked, setPicked] = useState<{
    key: string;
    from: string | undefined;
  } | null>(null);
  const target = picked && picked.from === active ? picked.key : active;

  /** Puts the ball under the page you are on; `move` slides it there from where it was. */
  const place = useCallback(
    (move: boolean) => {
      const box = rail.current;
      const dot = ball.current;
      const scroller = list.current;
      if (!box || !dot || !scroller) return;
      const link = target
        ? scroller.querySelector<HTMLElement>(`[data-key="${target}"]`)
        : null;
      if (!link) {
        dot.style.opacity = "0";
        at.current = null;
        return;
      }
      const r = box.getBoundingClientRect();
      const l = link.getBoundingClientRect();
      const s = scroller.getBoundingClientRect();
      const x = l.left - r.left + (l.width - BALL) / 2;
      const y = l.top - r.top + (l.height - BALL) / 2;
      // A page scrolled out of a long menu takes its ball with it.
      const seen =
        l.bottom > s.top + 6 &&
        l.top < s.bottom - 6 &&
        l.right > s.left + 6 &&
        l.left < s.right - 6;
      dot.style.opacity = seen ? "1" : "0";
      const from = at.current;
      at.current = { x, y };
      dot.style.transform = `translate(${x}px, ${y}px)`;
      if (!move || !from || reduced() || (from.x === x && from.y === y)) return;
      // Stretched along the way it travels, a little more for a longer trip; squashed a little as it lands.
      const dx = x - from.x;
      const dy = y - from.y;
      const long = Math.min(1 + Math.hypot(dx, dy) / 240, 1.6);
      const stretch =
        Math.abs(dy) >= Math.abs(dx)
          ? `scale(${2 - long * 0.75}, ${long})`
          : `scale(${long}, ${2 - long * 0.75})`;
      const land =
        Math.abs(dy) >= Math.abs(dx)
          ? "scale(1.08, 0.92)"
          : "scale(0.92, 1.08)";
      dot.animate(
        [
          { transform: `translate(${from.x}px, ${from.y}px) scale(1, 1)` },
          {
            transform: `translate(${from.x + dx * 0.5}px, ${from.y + dy * 0.5}px) ${stretch}`,
            offset: 0.45,
          },
          { transform: `translate(${x}px, ${y}px) ${land}`, offset: 0.82 },
          { transform: `translate(${x}px, ${y}px) scale(1, 1)` },
        ],
        { duration: 520, easing: "cubic-bezier(0.45, 0.05, 0.25, 1)" },
      );
    },
    [target],
  );

  // A new page: the ball slides there. Before the first paint, so it never shows in the old place. In a menu longer than
  // the window, the page you are on is scrolled into sight first (only the menu moves, never the page).
  useLayoutEffect(() => {
    const scroller = list.current;
    const link = target ? scroller?.querySelector<HTMLElement>(`[data-key="${target}"]`) : null;
    if (scroller && link) {
      const l = link.getBoundingClientRect();
      const s = scroller.getBoundingClientRect();
      const by = (start: number, end: number, from: number, to: number) => (start < from ? start - from : end > to ? end - to : 0);
      scroller.scrollBy({ top: by(l.top, l.bottom, s.top, s.bottom), left: by(l.left, l.right, s.left, s.right), behavior: "instant" });
    }
    place(true);
  }, [place, target, items.length]);

  // A long menu that scrolls, or a window that changes size, keeps the ball on its page (no slide).
  useEffect(() => {
    const scroller = list.current;
    const box = rail.current;
    if (!scroller || !box) return;
    const still = () => {
      place(false);
      setTip(null);
    };
    scroller.addEventListener("scroll", still, { passive: true });
    const watch = new ResizeObserver(() => place(false));
    watch.observe(box);
    return () => {
      scroller.removeEventListener("scroll", still);
      watch.disconnect();
    };
  }, [place]);

  /** The name beside the rail, outside it (the menu scrolls, so a label inside it would be cut). */
  const show = (label: string) => (e: React.SyntheticEvent<HTMLElement>) => {
    const l = e.currentTarget.getBoundingClientRect();
    const r = rail.current?.getBoundingClientRect();
    setTip({
      label,
      top: l.top + l.height / 2,
      left: (r?.right ?? l.right) + 12,
    });
  };
  const hide = () => setTip(null);

  const signOut = () => {
    endSession();
    router.replace("/login");
  };

  const iconButton =
    "relative flex size-10 shrink-0 items-center justify-center rounded-full text-white/60 transition-colors hover:bg-white/10 hover:text-white focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-white/80";

  return (
    <>
      {/* The rail holds the logo, the menu and the two buttons; only the pages are the menu (the logo's name has
          "المشاريع" in it, and the buttons are not pages). */}
      <div
        ref={rail}
        className={cn(
          "rail fixed z-40 flex items-center print:hidden",
          // A phone: a bar at the bottom. A computer: a rail on the left, the full height of the window.
          "inset-x-3 bottom-[calc(0.75rem+env(safe-area-inset-bottom))] h-[60px] flex-row rounded-full px-1.5",
          "md:inset-x-auto md:top-3 md:bottom-3 md:left-3 md:h-auto md:w-16 md:flex-col md:px-0 md:py-3",
        )}
      >
        <Link
          href="/"
          prefetch={false}
          aria-label={tr(BRAND.ar, BRAND.en)}
          className="brand-link mb-1 hidden size-10 shrink-0 items-center justify-center rounded-full focus-visible:outline-2 focus-visible:outline-white/80 md:flex"
        >
          <BrandMark animated className="size-8" />
        </Link>

        {/* The ball (and its tab on the rail's edge) sits under the icons; the rail moves it with the page. */}
        <span
          ref={ball}
          aria-hidden="true"
          className="pointer-events-none absolute top-0 left-0 opacity-0 will-change-transform"
          style={{ width: BALL, height: BALL }}
        >
          <span className="rail-ball absolute inset-0 rounded-full" />
          <span className="rail-tab absolute top-1/2 left-[calc(100%+9px)] hidden h-4 w-1.5 -translate-y-1/2 rounded-full md:block" />
        </span>

        <nav
          aria-label={tr("القائمة الرئيسية", "Main menu")}
          className="relative z-10 flex min-h-0 min-w-0 flex-1 md:w-full"
        >
          <ul
            ref={list}
            className="flex min-h-0 min-w-0 flex-1 items-center gap-1 overflow-x-auto [scrollbar-width:none] md:flex-col md:gap-1.5 md:[@media(max-height:760px)]:gap-0 md:overflow-x-hidden md:overflow-y-auto md:py-2"
          >
            {items.map((item) => {
              const label = tr(item.ar, item.en);
              if (!item.ready) {
                return (
                  <li key={item.key}>
                    <span
                      aria-disabled="true"
                      className={cn(
                        iconButton,
                        "opacity-40 hover:bg-transparent hover:text-white/60",
                      )}
                    >
                      <NavIcon navKey={item.key} size={18} aria-hidden="true" />
                      <span className="sr-only">
                        {label} ({tr("قريباً", "coming soon")})
                      </span>
                    </span>
                  </li>
                );
              }
              const isActive = item.key === active;
              return (
                <li key={item.key}>
                  <Link
                    href={item.href}
                    aria-current={isActive ? "page" : undefined}
                    data-key={item.key}
                    onClick={(e) => {
                      // A click that opens a new tab (Ctrl, Shift, the middle button) leaves this page where it is.
                      if (
                        !isActive &&
                        !e.ctrlKey &&
                        !e.metaKey &&
                        !e.shiftKey &&
                        !e.altKey &&
                        e.button === 0
                      )
                        setPicked({ key: item.key, from: active });
                    }}
                    onMouseEnter={show(label)}
                    onMouseLeave={hide}
                    onFocus={show(label)}
                    onBlur={hide}
                    className={cn(
                      iconButton,
                      item.key === target &&
                        "text-(--hero-btn-ink) hover:bg-transparent hover:text-(--hero-btn-ink)",
                    )}
                  >
                    <NavIcon
                      navKey={item.key}
                      size={18}
                      strokeWidth={item.key === target ? 2.2 : 1.8}
                      aria-hidden="true"
                    />
                    <span className="sr-only">{label}</span>
                  </Link>
                </li>
              );
            })}
          </ul>
        </nav>

        <div className="mt-1 hidden shrink-0 flex-col items-center gap-1.5 border-t border-white/10 pt-2.5 md:flex">
          <button
            type="button"
            onClick={() => setThemesOpen(true)}
            onMouseEnter={show(tr("المظهر", "Appearance"))}
            onMouseLeave={hide}
            onFocus={show(tr("المظهر", "Appearance"))}
            onBlur={hide}
            className={iconButton}
          >
            <Palette size={18} strokeWidth={1.8} aria-hidden="true" />
            <span className="sr-only">{tr("المظهر", "Appearance")}</span>
          </button>
          <button
            type="button"
            onClick={signOut}
            onMouseEnter={show(tr("تسجيل الخروج", "Sign out"))}
            onMouseLeave={hide}
            onFocus={show(tr("تسجيل الخروج", "Sign out"))}
            onBlur={hide}
            className={iconButton}
          >
            <LogOut
              size={18}
              strokeWidth={1.8}
              aria-hidden="true"
              className="rtl:-scale-x-100"
            />
            <span className="sr-only">{tr("تسجيل الخروج", "Sign out")}</span>
          </button>
        </div>
      </div>

      {tip && (
        <span
          aria-hidden="true"
          className="rail-tip pointer-events-none fixed z-50 hidden -translate-y-1/2 rounded-lg px-2.5 py-1 text-xs font-medium whitespace-nowrap text-white shadow-lg md:block"
          style={{ top: tip.top, left: tip.left }}
        >
          <span dir="auto">{tip.label}</span>
        </span>
      )}

      <ThemeDialog open={themesOpen} onClose={() => setThemesOpen(false)} />
    </>
  );
}
