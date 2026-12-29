// Where the words of the sign-in page are, for the ink that draws back from them. The website asks the page for its
// `[data-dry]` parts. Here the page answers the same question when it can (`querySelectorAll`); a page that is drawn with
// the phone's own parts gives them itself: <View ref={dry("line")} />.
import type { Box } from "./layout";

interface Part {
  getBoundingClientRect: () => { left: number; top: number; width: number; height: number };
  querySelectorAll?: (selector: string) => Iterable<Part>;
}
type Kind = "middle" | "line" | "";
const known = new Map<Part, Kind>();
const refs = new Map<Kind, (el: unknown) => (() => void) | undefined>();

/** The ref of a part with words: "middle" is what the node goes round, "line" one line of it, "" what stands elsewhere. */
export function dry(kind: Kind) {
  let ref = refs.get(kind);
  if (!ref) {
    ref = (el) => {
      if (!el) return undefined;
      known.set(el as Part, kind);
      return () => void known.delete(el as Part);
    };
    refs.set(kind, ref);
  }
  return ref;
}

const boxOf = (el: Part): Box => {
  const r = el.getBoundingClientRect();
  return { x: r.left, y: r.top, w: r.width, h: r.height };
};
const seen = (b: Box) => b.w > 0 && b.h > 0;

/** The parts now: the middle, and on a phone each line of words by itself. */
export function partsOf(page: unknown): { middle: Box | null; words: Box[] } {
  const all = (page as Part | null)?.querySelectorAll;
  const find = (selector: string) => (all ? [...all.call(page, selector)] : []);
  const mine = (is: (k: Kind) => boolean) => [...known].filter(([, k]) => is(k)).map(([el]) => el);
  const middle = [...find('[data-dry="middle"]'), ...mine((k) => k === "middle")].map(boxOf).find(seen) ?? null;
  return { middle, words: [...find('[data-dry]:not([data-dry="middle"])'), ...mine((k) => k !== "middle")].map(boxOf).filter(seen) };
}
