// After signing in, the site opens on the main page (Yasser, 21 December 2026: "always when sign in make it show the main
// page"): the map's home, or the dashboard's first page. The sign-in page asks for it here, and the frame
// (shared/shell/app-frame.tsx) opens it once.
const KEY = "p3.map-first";

/** Asks the next frame to open on the main page (this tab only). */
export function openMapFirst() {
  try {
    sessionStorage.setItem(KEY, "1");
  } catch {
    // Storage turned off: the site opens on its home page, as before.
  }
}

/** Not any more: something else was asked for before the frame was here (in the app, the link that opened it). */
export function notMapFirst() {
  try {
    sessionStorage.removeItem(KEY);
  } catch {
    // Storage turned off: nothing was asked for.
  }
}

/**
 * True right after signing in: on every sign-in, also a second one in the same tab after signing out (the page is not
 * loaded again then). React may draw the frame twice in development: a second ask within a moment gets the same answer.
 */
let takenAt = -Infinity;
export function takeMapFirst() {
  try {
    if (sessionStorage.getItem(KEY) === "1") {
      sessionStorage.removeItem(KEY);
      takenAt = performance.now();
      return true;
    }
  } catch {
    return false;
  }
  return performance.now() - takenAt < 1000;
}
