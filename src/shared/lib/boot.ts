// Keys used in the browser storage, and the tiny script the root layout (src/app/layout.tsx) puts in <head>. It reads
// the same keys before the page paints, so the right language, direction and colours show at once (no flash of
// the wrong ones). The script is built from the keys below, so the two can never disagree.

export const LOCALE_KEY = "p3.locale";
/** The chosen look (shared/lib/look.ts); none = black on white. */
export const LOOK_KEY = "p3.look";
/** The looks on a dark paper. */
export const DARK_LOOKS: readonly string[] = ["night", "onyx", "aurora"];
/** Each person's design, after this their id: "nodes" or "dashboard" (shared/lib/design.tsx). */
export const DESIGN_KEY = "p3.design.";
/** The signed-in person (shared/lib/session.ts). */
export const SESSION_KEY = "p3.session";
/** Set for this browser tab once the sign-in page's intro ring has played (features/auth/pages/login-page.tsx). */
export const INTRO_KEY = "p3.intro";

/**
 * Runs in <head> before anything is drawn: sets <html lang dir>, the design and the look from the saved choices.
 *
 * The sign-in page is already in the first HTML (in Arabic, for someone who is not signed in), so it shows before any
 * script has loaded. Two more things are decided here for it, before the first paint:
 * - `data-hold`: that first HTML would be wrong for this visit (English is chosen, or the person is already signed in
 *   and is about to be sent on), so it stays hidden until the app has drawn the right thing (app/providers.tsx lifts
 *   it). Those visits see what they saw before: an empty page for a moment, never the wrong one.
 * - `intro-play`: the intro ring plays on this visit (once per tab, never with "reduce motion" or in a background
 *   tab). It starts with the first paint, in CSS, while the scripts are still on their way.
 */
export const BOOT_SCRIPT = `(function () {
  try {
    var l = localStorage.getItem("${LOCALE_KEY}");
    if (l !== "en") l = "ar";
    var d = document.documentElement;
    d.lang = l;
    d.dir = l === "ar" ? "rtl" : "ltr";
    // Signed out: the sign-in page's night.
    d.classList.add("dark");
    var p = location.pathname;
    var signedIn = sessionStorage.getItem("${SESSION_KEY}") || localStorage.getItem("${SESSION_KEY}");
    // Signed in: the map or the dashboard, in the person's look (app/nodes.css).
    if (signedIn) {
      try {
        var de = localStorage.getItem("${DESIGN_KEY}" + JSON.parse(signedIn).user.id);
        d.setAttribute("data-design", de === "dashboard" ? de : "nodes");
        var lo = localStorage.getItem("${LOOK_KEY}");
        if (lo && /^(night|navy|wine|forest|onyx|aurora)$/.test(lo)) d.setAttribute("data-look", lo);
        if (!/^(${DARK_LOOKS.join("|")})$/.test(lo || "")) d.classList.remove("dark");
      } catch (e) {}
    }
    // Signed out on a signed-in page: straight to the sign-in page now, before the whole site downloads (the same
    // address RequireAuth would send to, only about 1.3 MB sooner).
    if (!signedIn && p !== "/login" && p !== "/login/" && p !== "/offline.html") { location.replace("/login?next=" + encodeURIComponent(p)); return; }
    if (p === "/login" || p === "/login/") {
      if (l === "en" || signedIn) d.setAttribute("data-hold", "");
      else if (!sessionStorage.getItem("${INTRO_KEY}") && !window.matchMedia("(prefers-reduced-motion: reduce)").matches && document.visibilityState === "visible") {
        sessionStorage.setItem("${INTRO_KEY}", "1");
        d.classList.add("intro-play");
      }
    }
  } catch (e) {}
})();`;

/** The language outside React (for the API's Accept-Language and the fake backend's messages). */
export function currentLocale(): "ar" | "en" {
  try {
    return localStorage.getItem(LOCALE_KEY) === "en" ? "en" : "ar";
  } catch {
    return "ar";
  }
}
