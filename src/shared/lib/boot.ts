// Keys used in the browser storage, and the tiny script the root layout (src/app/layout.tsx) puts in <head>. It reads
// the same keys before the page paints, so the right language, direction and day/night mode show at once (no flash of
// the wrong theme). The script is built from the keys below, so the two can never disagree.

export const LOCALE_KEY = "p3.locale";
export const THEME_KEY = "p3.theme";
/** The chosen theme (its colours); none = the first, wine (shared/lib/theme.ts). */
export const PALETTE_KEY = "p3.palette";
/** The colour a full look wears (shared/lib/theme.ts TINTS); none = the look's own. */
export const TINT_KEY = "p3.tint";
/** Each person's design, after this their id: "planets", "dashboard" or "nodes" (shared/lib/design.tsx). */
export const DESIGN_KEY = "p3.design.";
/** The signed-in person (shared/lib/session.ts). */
export const SESSION_KEY = "p3.session";
/** Set for this browser tab once the sign-in page's intro ring has played (features/auth front-door.tsx). */
export const INTRO_KEY = "p3.intro";

/**
 * Runs in <head> before anything is drawn: sets <html lang dir> and the dark class from the saved choices.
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
    // Always night (Yasser, 19 December 2026: "remove the light themes or make them suitable… now it's bad"): the site
    // is a galaxy, and a day sky fought it everywhere. An old saved "light" (THEME_KEY) is simply not read any more.
    d.classList.add("dark");
    var th = localStorage.getItem("${PALETTE_KEY}");
    // Old keys open as the theme that took their place: "amethyst" became "onyx" (14 December 2026); teal, olive and
    // sapphire became the full looks blueprint, dune and abyss (19 December 2026).
    var moved = { amethyst: "onyx", teal: "blueprint", olive: "dune", sapphire: "abyss" };
    if (th && moved[th]) { th = moved[th]; localStorage.setItem("${PALETTE_KEY}", th); }
    if (th === "amber" || th === "crimson" || th === "blueprint" || th === "dune" || th === "abyss" || th === "neon" || th === "onyx" || th === "aurora") d.setAttribute("data-theme", th);
    // A full look's chosen colour (styles.css html[data-tint]); the other themes ignore it.
    var ti = localStorage.getItem("${TINT_KEY}");
    if (ti && /^(orchid|amber|crimson|sky|sand|sea|pink)$/.test(ti)) d.setAttribute("data-tint", ti);
    var p = location.pathname;
    var signedIn = sessionStorage.getItem("${SESSION_KEY}") || localStorage.getItem("${SESSION_KEY}");
    // The planets (app/planets.css) or Nodes (app/nodes.css), when this person chose it. Nodes is
    // a light page with colours of its own.
    if (signedIn) {
      try {
        var de = localStorage.getItem("${DESIGN_KEY}" + JSON.parse(signedIn).user.id);
        if (de === "planets" || de === "nodes") d.setAttribute("data-design", de);
        if (de === "nodes") { d.classList.remove("dark"); d.removeAttribute("data-theme"); d.removeAttribute("data-tint"); }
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
