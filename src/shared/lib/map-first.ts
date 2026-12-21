// After signing in, the site opens on the galaxy map, so the person chooses a planet (Yasser, 19 December 2026: "when I
// sign in it should be the main page so I can choose a planet"). The sign-in page asks for it; the frame opens the map
// once, on its first drawing. Since 21 December 2026 every sign-in does, ?next= too ("always when sign in make it
// show the main page"): the page it lands on waits under the map.
const KEY = "p3.map-first";

/** Asks the next frame to open on the galaxy map (this tab only). */
export function openMapFirst() {
  try {
    sessionStorage.setItem(KEY, "1");
  } catch {
    // Storage turned off: the site opens on its home page, as before.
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
