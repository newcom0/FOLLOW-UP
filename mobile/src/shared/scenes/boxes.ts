// Where the parts of a page are, for a scene that lays snow on them or keeps away from the words. The website looks them
// up in the page by a selector; on the phone the part that draws them says where they are, under a piece of that selector:
//   ".nd-disc"               the circles of the map that have their name under them (Christmas: snow on them)
//   ".nb-sheet"              the sheet of a page with words (Christmas)
//   ".door-bar", '.door-demo [role="img"]'   the sign-in page's bar, and the pictures under it (Christmas)
//   'data-dry="middle"'      the sign-in page's box in the middle: the scene is quiet behind it
//   'data-dry="line"'        its lines of words: no snow falls on them
import type { Box } from "./stage";

const given = new Map<string, () => Box[]>();

/** Says where these parts are now, in points of the window; asked about ten times a second. Gives back what ends it. */
export function giveBoxes(part: string, where: () => Box[]): () => void {
  given.set(part, where);
  return () => {
    if (given.get(part) === where) given.delete(part);
  };
}
/* The elements of a selector are looked for again after a while, or when one of them went away; until then only their
   places are asked. */
const found = new Map<string, { at: number; els: Element[] }>();
const KEPT = 2000;
/** All parts that this selector names, in points of the window. */
export function boxesAt(selector: string): Box[] {
  const all: Box[] = [];
  let told = false;
  for (const [part, where] of given) {
    if (!selector.includes(part)) continue;
    told = true;
    all.push(...where());
  }
  if (told) return all;
  // Whoever draws the page may answer like a browser does.
  let of = found.get(selector);
  if (!of || performance.now() - of.at > KEPT || of.els.some((el) => !el.isConnected)) found.set(selector, (of = { at: performance.now(), els: [...document.querySelectorAll(selector)] }));
  for (const el of of.els) {
    const r = el.getBoundingClientRect();
    all.push({ x: r.left, y: r.top, w: r.width, h: r.height });
  }
  return all;
}
