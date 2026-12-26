import { Pause, Play } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { ApiError } from "@/shared/api";
import { setLang, useFmt } from "@/shared/lib/i18n";
import { wearLook } from "@/shared/lib/look";
import { openMapFirst } from "@/shared/lib/map-first";
import { usePageTitle } from "@/shared/lib/page-title";
import { setSession, useSession } from "@/shared/lib/session";
import { useReleaseHold } from "@/shared/lib/started";
import { InstallButton } from "@/shared/pwa";
import { Logo, playWelcomeNext } from "@/shared/shell";
import { Button, errorText } from "@/shared/ui";
import { authApi } from "../api";
import { DemoPeople } from "../components/demo-people";
import { SignInForm, type SignInError } from "../components/sign-in-form";
import { Words } from "../components/words";
import { Ink } from "../ink/ink";
import { safeNext } from "../safe-next";

/** Where to go after signing in: the page in "?next=" when it is one of ours, else the home page. */
function nextPage() {
  return safeNext(new URLSearchParams(window.location.search).get("next"));
}

/**
 * The sign-in page (26 December 2026), in the Nodes look: big words in the middle, one line to sign in with, and ink
 * moving behind them (../ink). Styles in app/front-door.css.
 */
export function LoginPage() {
  const { tr, lang } = useFmt();
  usePageTitle(tr("تسجيل الدخول", "Sign in"));
  // Held back by the start-up script when the first HTML is wrong for this visit (English): shown once redrawn.
  useReleaseHold();
  const router = useRouter();
  const session = useSession();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<SignInError | null>(null);
  // The ink: does it move on this computer, and has the person stopped it?
  const [moves, setMoves] = useState(false);
  const [playing, setPlaying] = useState(true);
  const onMoving = useCallback((on: boolean) => setMoves(on), []);

  // The phone's own bar round the page takes the look's paper (the start-up script has already set the rest).
  useEffect(() => wearLook(), []);

  // Signed in (just now, in another tab, or back with the back button): straight on, to where "?next=" says. The
  // address is read here and not while drawing, so the page can be drawn into the first HTML.
  useEffect(() => {
    if (!session) return;
    const to = nextPage();
    // Every sign-in opens on the main page (Yasser, 21 December 2026: "always when sign in make it show the main page"):
    // the map's home, or the dashboard's first page. The page that ?next= asked for is one step Back.
    openMapFirst();
    playWelcomeNext();
    router.replace(to);
  }, [session, router]);

  // The signed-in app's code is fetched when the person starts to sign in (the first key or tap in the form), not
  // while this page is still loading: the page is ready sooner, and the app still opens at once after signing in.
  const warmed = useRef(false);
  const warm = () => {
    if (warmed.current) return;
    warmed.current = true;
    router.prefetch(nextPage());
  };

  const signIn = async (id: string, pw: string) => {
    if (!id.trim() || !pw) {
      setError({
        message: "",
        fields: {
          ...(id.trim() ? {} : { identifier: tr("اكتب بريدك الإلكتروني.", "Enter your email.") }),
          ...(pw ? {} : { password: tr("اكتب كلمة المرور.", "Enter your password.") }),
        },
      });
      return;
    }
    setBusy(true);
    setError(null);
    try {
      setSession(await authApi.login(id, pw));
      // The effect above moves on once the session is saved (and `busy` stays on, so the page stays until then).
    } catch (e) {
      setBusy(false);
      setError({ message: errorText(e, tr), fields: e instanceof ApiError ? e.errors : undefined });
    }
  };

  // Arrived here already signed in (not by this form, which keeps `busy` on): nothing to show on the way to the app.
  if (session && !busy) return null;

  return (
    <main className="door">
      <Ink playing={playing} onMoving={onMoving} />
      <header className="door-top">
        <span data-dry="">
          <Logo />
        </span>
        <span data-dry="" className="door-tools">
          <Button variant="ghost" pill onClick={() => setLang(lang === "ar" ? "en" : "ar")}>
            {lang === "ar" ? "English" : "العربية"}
          </Button>
          {/* Install the app, before signing in too (the account menu offers it after). */}
          <InstallButton className="door-install" />
        </span>
      </header>

      {/* `data-dry`: words, which the ink draws back from (../ink/ink.tsx). */}
      <div data-dry="middle" className="door-middle">
        <h1 data-dry="line">
          <Words text={tr("تسجيل الدخول", "Sign in")} from={120} step={110} />
        </h1>
        <p data-dry="line" className="door-line">
          <Words text={tr("مشاريع الشركة ومهامها وفرقها في مكان واحد. استخدم حسابك في الشركة.", "The company's projects, tasks and teams in one place. Use your company account.")} from={380} step={26} />
        </p>
        <SignInForm busy={busy} error={error} onStart={warm} onSend={signIn} />
        <DemoPeople busy={busy} onPick={signIn} />
      </div>

      <footer className="door-foot">
        {moves && (
          <button type="button" onClick={() => setPlaying((on) => !on)} aria-label={playing ? tr("أوقف حركة الحبر", "Stop the moving ink") : tr("حرّك الحبر", "Move the ink")}>
            {playing ? <Pause size={15} aria-hidden="true" /> : <Play size={15} aria-hidden="true" />}
          </button>
        )}
      </footer>
    </main>
  );
}
