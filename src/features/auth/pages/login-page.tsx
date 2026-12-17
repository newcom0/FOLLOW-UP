import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { ApiError } from "@/shared/api";
import type { User } from "@/shared/api/types";
import { roleName } from "@/shared/lib/site";
import { setLang, useFmt } from "@/shared/lib/i18n";
import { usePageTitle } from "@/shared/lib/page-title";
import { setSession, useSession } from "@/shared/lib/session";
import { useReleaseHold } from "@/shared/lib/started";
import { Logo } from "@/shared/shell";
import { BRAND } from "@/shared/lib/brand";
import { Avatar, Button, Field, GalaxyBackdrop, Input, errorText } from "@/shared/ui";
import { InstallButton } from "@/shared/pwa";
import { authApi } from "../api";
import { safeNext } from "../safe-next";

interface Demo {
  accounts: User[];
  password: string;
}

/**
 * The demo build's one-tap accounts. They are loaded from the demo data, and only in a demo build: the check is
 * written out in full so the real build drops it, and no demo email or password is in the real site's files.
 */
function useDemoAccounts() {
  const [demo, setDemo] = useState<Demo | null>(null);
  useEffect(() => {
    // Written as an `if` block on purpose: the bundler removes the whole block (and the demo file) from the real build.
    if (process.env.NEXT_PUBLIC_USE_MOCK === "true") {
      import("@/mock/seed").then((m) => setDemo({ accounts: m.demoAccounts(), password: m.DEMO_PASSWORD }));
    }
  }, []);
  return demo;
}

/** Where to go after signing in: the page in "?next=" when it is one of ours, else the home page. */
function nextPage() {
  return safeNext(new URLSearchParams(window.location.search).get("next"));
}

export function LoginPage() {
  const { tr, lang } = useFmt();
  usePageTitle(tr("تسجيل الدخول", "Sign in"));
  // Held back by the start-up script when the first HTML is wrong for this visit (English): shown once redrawn.
  useReleaseHold();
  const router = useRouter();
  const session = useSession();
  const demo = useDemoAccounts();
  const [identifier, setIdentifier] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<{ message: string; fields?: Record<string, string> } | null>(null);

  // Signed in (just now, in another tab, or back with the back button): straight on, to where "?next=" says. The
  // address is read here and not while drawing, so the page can be drawn into the first HTML.
  useEffect(() => {
    if (session) router.replace(nextPage());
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
    // The front door (the galaxy design, 17 December 2026): the night sky of ringed planets with the sun (the company)
    // in its ring on the end side, and on the start side the promise, the sign-in card and the demo accounts. Signing in
    // is always right at the top. The sky is decoration only (shared/ui/galaxy).
    <main className="front-door relative min-h-dvh overflow-clip">
      <GalaxyBackdrop />
      <div className="relative z-10">

      <header className="mx-auto flex w-full max-w-6xl items-center justify-between px-4 pt-6 sm:px-8">
        <Logo />
        <span className="flex items-center gap-1">
          {/* Install the app, before signing in too (the account menu offers it after). */}
          <InstallButton />
          <Button variant="ghost" size="sm" onClick={() => setLang(lang === "ar" ? "en" : "ar")}>
            {lang === "ar" ? "English" : "العربية"}
          </Button>
        </span>
      </header>

      <section className="mx-auto grid w-full max-w-6xl gap-12 px-4 pt-[38vh] pb-20 sm:px-8 lg:grid-cols-2 lg:pt-16">
        <div className="settle flex max-w-[440px] flex-col gap-6">
          <div className="flex flex-col gap-3">
            <span className="galaxy-kicker w-fit text-xs tracking-[0.18em] text-(--brand-c) uppercase">{tr("منصة الشركة الداخلية", "The company's own platform")}</span>
            <h1 className="text-4xl leading-tight font-semibold sm:text-5xl">
              {tr("كل مشروع وكل مهمة،", "Every project and task,")} <span className="galaxy-ink">{tr("كوكبٌ في مجرّة واحدة.", "a planet in one galaxy.")}</span>
            </h1>
            <p className="text-muted">{tr("المهام والدورات والمحادثات والتقارير وتقييم الأداء، لكل فريق في الشركة، مترابطة كالنجوم.", "Tasks, sprints, chat, reports and reviews, for every team in the company, linked like stars.")}</p>
          </div>
            <div className="galaxy-glass relative rounded-2xl p-6 sm:p-8">
              <h2 className="text-2xl font-semibold">{tr("تسجيل الدخول", "Sign in")}</h2>
              <p className="mt-1 text-sm text-muted">{tr("استخدم حسابك في الشركة.", "Use your company account.")}</p>

              <form
                className="mt-6 flex flex-col gap-4"
                noValidate
                onFocus={warm}
                onPointerDown={warm}
                onSubmit={(e) => {
                  e.preventDefault();
                  signIn(identifier, password);
                }}
              >
                <Field label={tr("البريد الإلكتروني", "Email")} htmlFor="identifier" error={error?.fields?.identifier}>
                  <Input
                    id="identifier"
                    type="email"
                    autoComplete="username"
                    dir="ltr"
                    value={identifier}
                    invalid={!!error?.fields?.identifier}
                    onChange={(e) => setIdentifier(e.target.value)}
                  />
                </Field>
                <Field label={tr("كلمة المرور", "Password")} htmlFor="password" error={error?.fields?.password}>
                  <Input
                    id="password"
                    type="password"
                    autoComplete="current-password"
                    dir="ltr"
                    value={password}
                    invalid={!!error?.fields?.password}
                    onChange={(e) => setPassword(e.target.value)}
                  />
                </Field>
                {error?.message && (
                  <p role="alert" className="rounded-lg bg-danger-soft px-3 py-2 text-sm text-danger">
                    {error.message}
                  </p>
                )}
                <Button type="submit" disabled={busy} className="mt-2 h-11">
                  {busy ? tr("جارٍ الدخول…", "Signing in…") : tr("دخول", "Sign in")}
                </Button>
              </form>
            </div>

            {/* While the demo accounts load (the demo build only, dropped from the real one), six empty places of the
                same size hold their room, so the card under them doesn't jump when they arrive. */}
            {!demo && process.env.NEXT_PUBLIC_USE_MOCK === "true" && (
              <div aria-hidden="true">
                <div className="mb-3 h-5" />
                <ul className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  {[0, 1, 2, 3, 4, 5].map((i) => (
                    <li key={i} className="galaxy-glass h-15 rounded-xl" />
                  ))}
                </ul>
              </div>
            )}
            {demo && (
              <section aria-labelledby="demo-title">
                <h3 id="demo-title" className="mb-3 h-5 text-sm font-medium text-muted">
                  {tr("نسخة تجريبية: سجّل الدخول بأي وظيفة بضغطة واحدة", "Demo: sign in as any job with one tap")}
                </h3>
                <ul className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  {demo.accounts.map((d) => (
                    <li key={d.email}>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => signIn(d.email, demo.password)}
                        className="galaxy-glass flex h-15 w-full items-center gap-3 rounded-xl px-3 text-start transition-shadow hover:shadow-[inset_0_0_0_1px_var(--accent)]"
                      >
                        <Avatar user={d} />
                        <span className="flex min-w-0 flex-col">
                          <span className="truncate text-sm font-medium">{d.name}</span>
                          <span className="truncate text-xs text-muted">{roleName(d, lang)}</span>
                        </span>
                      </button>
                    </li>
                  ))}
                </ul>
              </section>
            )}
        </div>
      </section>

      <footer className="px-4 py-6 text-center text-xs text-faint">{tr(BRAND.ar, BRAND.en)}</footer>
      </div>
    </main>
  );
}
