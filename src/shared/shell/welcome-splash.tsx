import { Cake } from "lucide-react";
import { useEffect, useState } from "react";
import { isBirthday } from "@/shared/lib/birthday";
import { roleName } from "@/shared/lib/site";
import { TunnelSky } from "@/shared/ui";
import { useFmt } from "@/shared/lib/i18n";
import { useSession, useUser } from "@/shared/lib/session";
import { today } from "@/shared/lib/utils";

const KEY = "p3.welcome";
// Set by the sign-in page: the next signed-in page plays the splash (this tab only).
const NEXT = "p3.welcome.next";

/** The sign-in page asks for the splash on the page it opens next. */
export function playWelcomeNext() {
  try {
    sessionStorage.setItem(NEXT, "1");
  } catch {
    // Storage turned off: no splash, the page opens as it is.
  }
}
// The tunnel glides for EXIT_MS, then dives and the splash fades into the page (gone at SHOWN_MS).
const EXIT_MS = 3200;
const SHOWN_MS = 4000;

/** "صباح الخير" until noon, then "مساء الخير" (and the same in English). */
export function greeting(hour: number) {
  return hour >= 5 && hour < 12 ? { ar: "صباح الخير", en: "Good morning" } : { ar: "مساء الخير", en: "Good evening" };
}

// Decided once per sign-in (React may run a start-up effect twice in development; the answer must not change).
const decided = new Map<string, boolean>();
/**
 * Should the splash show now? Only right after signing in (Yasser, 21 December 2026, for speed: "splash only after
 * sign-in"). A new tab or a reload opens the page at once: before, every new tab played four seconds of 3D first.
 */
function opensNow(token: string) {
  if (!decided.has(token)) {
    let show = false;
    try {
      show = sessionStorage.getItem(NEXT) === "1" && sessionStorage.getItem(KEY) !== token && !window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      sessionStorage.removeItem(NEXT);
      sessionStorage.setItem(KEY, token);
    } catch {
      show = false;
    }
    decided.set(token, show);
  }
  return decided.get(token)!;
}

/** The first name, for a warm hello ("مريم العبيدي" → "مريم"). */
export const firstName = (name: string) => name.trim().split(/\s+/)[0] ?? name;

/**
 * The welcome splash: right after every sign-in (since 21 December 2026; before, also in every new tab). Since 17 December 2026 it is Yasser's tunnel (shared/ui/galaxy/tunnel.ts): the camera glides
 * down a wormhole of light while the greeting rises out of its throat (good morning or good evening with the person's
 * first name, their job and the day, and «عيد ميلاد سعيد» on their birthday), a thin ring round it counting the
 * moment; then the camera dives and the splash fades into their page.
 * It never blocks anything: clicks pass through it (a key or a click sends it away sooner), it is hidden from screen
 * readers (the page itself is announced), it is gone after about four seconds, and with "reduce motion" it is not
 * shown at all. Styles in app/styles.css (.welcome).
 */
export function WelcomeSplash({ onGone }: { /** It is over, or it does not show this time. */ onGone?: () => void }) {
  const user = useUser();
  const { tr, lang, day } = useFmt();
  const token = useSession()?.token ?? "";
  const [show, setShow] = useState(false);
  const [leaving, setLeaving] = useState(false);

  useEffect(() => {
    if (!token) return;
    if (!opensNow(token)) {
      const none = requestAnimationFrame(() => onGone?.());
      return () => cancelAnimationFrame(none);
    }
    // Shown from the browser only (after the first paint), so the server and the browser draw the same page first.
    const start = requestAnimationFrame(() => setShow(true));
    return () => cancelAnimationFrame(start);
  }, [token, onGone]);

  // Counted from when it shows (the first page may take a moment to load): gone after SHOWN_MS, or soon after a key
  // or a click (the click itself still reaches the page under it).
  useEffect(() => {
    if (!show) return;
    const over = () => {
      setShow(false);
      onGone?.();
    };
    let done = setTimeout(over, SHOWN_MS);
    const early = () => {
      setLeaving(true);
      clearTimeout(done);
      done = setTimeout(over, 600);
    };
    window.addEventListener("keydown", early, { once: true });
    window.addEventListener("pointerdown", early, { once: true });
    return () => {
      clearTimeout(done);
      window.removeEventListener("keydown", early);
      window.removeEventListener("pointerdown", early);
    };
  }, [show, onGone]);

  if (!show) return null;
  const hello = greeting(new Date().getHours());
  const name = lang === "en" && user.name_en ? user.name_en : user.name;
  // On the person's own birthday, one quiet line more (their own birth date: they always have it).
  const birthday = isBirthday(user, today());
  const first = firstName(name);
  return (
    <div className={leaving ? "welcome is-leaving" : "welcome"} aria-hidden="true">
      <TunnelSky exitAt={EXIT_MS} className="welcome-tunnel" />
      <div className="welcome-card flex flex-col items-center gap-3 px-6 text-center">
        <svg className="welcome-ring" viewBox="0 0 100 100" aria-hidden="true">
          <defs>
            <linearGradient id="welcome-ring-ink" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0" stopColor="#2bf0ff" />
              <stop offset="1" stopColor="#7a3cff" />
            </linearGradient>
          </defs>
          <circle cx="50" cy="50" r="48" className="welcome-ring-track" />
          <circle cx="50" cy="50" r="48" className="welcome-ring-run" stroke="url(#welcome-ring-ink)" />
        </svg>
        <p className="welcome-kicker text-xs font-medium sm:text-sm">
          {roleName(user, lang)} · {day(today())}
        </p>
        <p className="welcome-hello text-4xl font-semibold sm:text-6xl">
          {tr(`${hello.ar}، `, `${hello.en}, `)}
          <span className="welcome-name">{first}</span>
        </p>
        {birthday && (
          <p className="welcome-birthday inline-flex items-center gap-2 rounded-full px-3.5 py-1 text-sm font-medium">
            <Cake size={15} />
            {tr("عيد ميلاد سعيد", "Happy birthday")}
          </p>
        )}
      </div>
    </div>
  );
}
