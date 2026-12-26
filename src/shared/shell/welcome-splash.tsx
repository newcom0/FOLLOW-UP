import { Cake } from "lucide-react";
import { useEffect, useState } from "react";
import { isBirthday } from "@/shared/lib/birthday";
import { roleName } from "@/shared/lib/site";
import { useFmt } from "@/shared/lib/i18n";
import { useSession, useUser } from "@/shared/lib/session";
import { today } from "@/shared/lib/utils";
import { firstName, greeting } from "./greeting";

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
// Gone after this long (styles: .welcome runs for the same time).
const SHOWN_MS = 2400;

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

/**
 * The welcome of the dashboard, right after every sign-in: one big black circle grows in the middle of the page with
 * the greeting in it (good morning or good evening with the person's first name, their job and the day, and «عيد ميلاد
 * سعيد» on their birthday), a line round it counting the moment; then it closes and the page is there. The map says
 * hello in its own big circle instead.
 * It never blocks anything: clicks pass through it (a key or a click sends it away sooner), it is hidden from screen
 * readers (the page itself is announced), it is gone after about two seconds, and with "reduce motion" it is not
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
      <div className="welcome-node">
        <svg viewBox="0 0 100 100" aria-hidden="true">
          <circle cx="50" cy="50" r="47" pathLength="1" />
        </svg>
        <p>
          {roleName(user, lang)}
          <br />
          {day(today())}
        </p>
        <p className="welcome-hello">
          {tr(`${hello.ar}،`, `${hello.en},`)}
          <b>{first}</b>
        </p>
        {birthday && (
          <p className="inline-flex items-center gap-2">
            <Cake size={15} />
            {tr("عيد ميلاد سعيد", "Happy birthday")}
          </p>
        )}
      </div>
    </div>
  );
}
