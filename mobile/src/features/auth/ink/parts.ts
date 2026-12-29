// Where the words of the sign-in page are, for the ink that draws back from them. As on the website the page is asked for
// its `[data-dry]` parts; one that is drawn with the phone's own parts gives them itself: <View ref={dry("line")} />.
import type { Box } from "./layout";

interface Part {
  getBoundingClientRect: () => { left: number; top: number; width: number; height: number };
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

export interface Parts {
  middle: Part[];
  words: Part[];
}
/** The parts now: the middle, and on a phone each line of words by itself. The whole page is looked through for them. */
export function partsNow(): Parts {
  const find = (selector: string): Part[] => [...document.querySelectorAll(selector)];
  const mine = (is: (k: Kind) => boolean) => [...known].filter(([, k]) => is(k)).map(([el]) => el);
  return {
    middle: [...find('[data-dry="middle"]'), ...mine((k) => k === "middle")],
    words: [...find('[data-dry]:not([data-dry="middle"])'), ...mine((k) => k !== "middle")],
  };
}

const boxOf = (el: Part): Box => {
  const r = el.getBoundingClientRect();
  return { x: r.left, y: r.top, w: r.width, h: r.height };
};
const seen = (b: Box) => b.w > 0 && b.h > 0;
/** Where they stand in the window. This costs little: it is asked again whenever the page scrolls. */
export const placesOf = ({ middle, words }: Parts): { middle: Box | null; words: Box[] } => ({ middle: middle.map(boxOf).find(seen) ?? null, words: words.map(boxOf).filter(seen) });
