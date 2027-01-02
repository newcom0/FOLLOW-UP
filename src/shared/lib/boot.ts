// Keys used in the browser storage, and the tiny script the root layout (src/app/layout.tsx) puts in <head>. It reads
// the same keys before the page paints, so the right language, direction and colours show at once (no flash of
// the wrong ones). The script is built from the keys below, so the two can never disagree.

export const LOCALE_KEY = "p3.locale";
/** The chosen look (shared/lib/look.ts); none = black on white. */
export const LOOK_KEY = "p3.look";
/** The colours on a dark paper. (Of the worlds only those whose windows are dark too.) */
export const DARK_LOOKS: readonly string[] = ["night", "onyx", "aurora", "cyberpunk", "noir", "galaxy", "glow"];
/** The looks that are more than a colour (shared/lib/look.ts). */
export const WORLDS: readonly string[] = ["babylon", "baghdad", "glow", "christmas", "halloween", "iraq", "galaxy", "cyberpunk", "noir"];
/** The worlds that are only a dashboard: no map, whatever design the person chose (shared/lib/design.tsx). */
export const BOARDS: readonly string[] = ["glow"];
/** The themes change by themselves: how, and what comes next and when (shared/lib/auto-look.ts). */
export const AUTO_KEY = "p3.look-auto";
/** The colour of the theme that is only a dashboard: its place on the wheel, and its three numbers (shared/lib/glow-colour.ts). */
export const GLOW_KEY = "p3.glow-colour";
/** "1": the person stopped what moves for its looks. */
export const STILL_KEY = "p3.look-still";
/** Each person's design, after this their id: "nodes" or "dashboard" (shared/lib/design.tsx). */
export const DESIGN_KEY = "p3.design.";
/** The signed-in person (shared/lib/session.ts). */
export const SESSION_KEY = "p3.session";
/** For this tab: where the person came from, when the script below sent them on to the sign-in page. The browser itself
    then says "from this site" (shared/shell/theme-reminder.tsx wants to know who is only opening it). */
export const FROM_KEY = "p3.from";

/**
 * Runs in <head> before anything is drawn: sets <html lang dir>, the design and the look from the saved choices.
 *
 * The sign-in page is already in the first HTML (in Arabic, for someone who is not signed in), so it shows before any
 * script has loaded. One more thing is decided here for it, before the first paint:
 * - `data-hold`: that first HTML would be wrong for this visit (English is chosen, or the person is already signed in
 *   and is about to be sent on), so it stays hidden until the app has drawn the right thing (app/providers.tsx lifts
 *   it). Those visits see what they saw before: an empty page for a moment, never the wrong one. The same for someone
 *   who is signed out and on the way to the sign-in page: not the start of the site first.
 */
export const BOOT_SCRIPT = `(function () {
  try {
    var l = localStorage.getItem("${LOCALE_KEY}");
    if (l !== "en") l = "ar";
    var d = document.documentElement;
    d.lang = l;
    d.dir = l === "ar" ? "rtl" : "ltr";
    var p = location.pathname;
    var signedIn = sessionStorage.getItem("${SESSION_KEY}") || localStorage.getItem("${SESSION_KEY}");
    // The look chosen on this computer (app/nodes.css), on the sign-in page too.
    var lo = localStorage.getItem("${LOOK_KEY}");
    var all = /^(ink|night|navy|wine|forest|onyx|aurora|${WORLDS.join("|")})$/;
    // The time of the next one came while the site was closed: it opens in it, and nobody sees it change.
    try {
      var au = JSON.parse(localStorage.getItem("${AUTO_KEY}") || "{}"), t = Date.now();
      if (au.mode && au.mode !== "off" && all.test(au.next) && t >= au.at && (!au.until || t < au.until)) { lo = au.next; localStorage.setItem("${LOOK_KEY}", lo); }
    } catch (e) {}
    if (lo && lo !== "ink" && all.test(lo)) d.setAttribute("data-look", lo);
    if (/^(${WORLDS.join("|")})$/.test(lo || "")) d.setAttribute("data-world", "");
    if (/^(${DARK_LOOKS.join("|")})$/.test(lo || "")) d.classList.add("dark");
    // The colour somebody chose for the one that is only a dashboard.
    var gl = localStorage.getItem("${GLOW_KEY}") || "";
    if (/^[\\d.]+(,[\\d.]+){4}$/.test(gl)) { gl = gl.split(","); d.style.setProperty("--gh", gl[2]); d.style.setProperty("--gc", gl[3]); d.style.setProperty("--gk", gl[4]); }
    // The map or the dashboard, as the signed-in person chose. The HTML says "nodes", which is the sign-in page's too.
    if (signedIn) {
      try {
        if (/^(${BOARDS.join("|")})$/.test(lo || "") || localStorage.getItem("${DESIGN_KEY}" + JSON.parse(signedIn).user.id) === "dashboard") d.setAttribute("data-design", "dashboard");
      } catch (e) {}
    }
    // Signed out on a signed-in page: straight to the sign-in page now, before the whole site downloads (the same
    // address RequireAuth would send to, only about 1.3 MB sooner).
    if (!signedIn && p !== "/login" && p !== "/login/" && p !== "/offline.html") { d.setAttribute("data-hold", ""); try { sessionStorage.setItem("${FROM_KEY}", document.referrer); } catch (e) {} location.replace("/login?next=" + encodeURIComponent(p)); return; }
    if ((p === "/login" || p === "/login/") && (l === "en" || signedIn)) d.setAttribute("data-hold", "");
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
