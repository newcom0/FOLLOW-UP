// After signing in, the site opens on the galaxy map, so the person chooses a planet (Yasser, 19 December 2026: "when I
// sign in it should be the main page so I can choose a planet"). The sign-in page asks for it; the frame opens the map
// once, on its first drawing. A link to one page (?next=/chat) still opens that page directly.
const KEY = "p3.map-first";

/** Asks the next frame to open on the galaxy map (this tab only). */
export function openMapFirst() {
  try {
    sessionStorage.setItem(KEY, "1");
  } catch {
    // Storage turned off: the site opens on its home page, as before.
  }
}

/** True right after signing in. Read once per page load (React may draw the frame twice in development). */
let taken: boolean | undefined;
export function takeMapFirst() {
  if (taken !== undefined) return taken;
  try {
    taken = sessionStorage.getItem(KEY) === "1";
    sessionStorage.removeItem(KEY);
  } catch {
    taken = false;
  }
  return taken;
}
