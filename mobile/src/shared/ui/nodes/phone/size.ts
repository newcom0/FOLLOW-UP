// How much room a page has: a phone's, or a tablet's (upright, on its side, or beside another app). It is asked at every
// drawing, so a tablet that is turned is right at once.
import { useWindowDimensions } from "react-native";

const TABLET = 600;
export const useTablet = () => useWindowDimensions().width >= TABLET;

/** What is read (a task, a note, a form) goes no wider than this, in the middle of its page: longer lines are hard to follow. */
export const READ = 780;

/** How many columns a list has: one on a phone, two on a tablet, three on one that lies on its side. */
export const columnsOf = (wide: number, count: number) => Math.max(1, Math.min(count, wide >= 1080 ? 3 : wide >= 680 ? 2 : 1));

/** The circles of the home: so many beside each other, and how big each is. `small`: the pages under the main sections. */
export interface HomeSize {
  across: number;
  disc: number;
  /** A row's height, and where the middle of its circles is. */
  high: number;
  top: number;
  /** How far the line swings out of the last circle of a row, and how wide a name is so that the line does not cross it. */
  out: number;
  name: number;
}
const between = (least: number, n: number, most: number) => Math.min(most, Math.max(least, Math.round(n)));
export function homeSize(wide: number, small: boolean): HomeSize {
  const tablet = wide >= TABLET;
  const size = tablet
    ? small
      ? { across: between(6, wide / 128, 9), disc: 56, high: 118, top: 38, name: 100 }
      : { across: between(4, wide / 160, 7), disc: 78, high: 144, top: 50, name: 130 }
    : small
      ? { across: between(4, wide / 100, 5), disc: 46, high: 100, top: 32, name: 78 }
      : { across: between(3, wide / 140, 4), disc: 62, high: 112, top: 40, name: 92 };
  return { ...size, out: Math.min(tablet ? 34 : 18, wide / size.across / 2 - size.disc / 2 - 8) };
}
