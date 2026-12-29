// How much room the words of a circle take, before they are drawn: the places are found with it (spread.ts), and a name is
// broken into its two lines here and not by the phone. Every letter's width is known (letters.ts), so it is right to a
// hair; only pairs that the font moves closer together are not counted.
import { LETTERS, PLAIN } from "./letters";

const cache = new Map<string, number>();
/** Marks over and under a letter, and signs that say which way a text runs: they take no room. */
const NONE = /[\u064b-\u065f\u0670\u200b-\u200f\u2066-\u2069]/;
/** Joined to the one before them, but not to the one after. */
const ENDS = /[\u0622-\u0625\u0627\u0629\u062f-\u0632\u0648\u0698]/;
const joins = (c: string | undefined) => c !== undefined && c !== "ء" && /[\u0620-\u064a\u067e\u0686\u0698\u06a9\u06af\u06cc]/.test(c);

/** In the app's font, half bold, for a size of 1. */
function measure(text: string): number {
  const all = [...text].filter((c) => !NONE.test(c));
  let sum = 0;
  for (let i = 0; i < all.length; i++) {
    const one = all[i], before = joins(all[i - 1]) && !ENDS.test(all[i - 1]) && joins(one);
    const pair = one === "ل" && LETTERS[one + all[i + 1]];
    if (pair) {
      sum += pair[before ? 1 : 0];
      i++;
      continue;
    }
    const w = LETTERS[one];
    if (!w) sum += /[\u0600-\u06ff]/.test(one) ? 0.7 : one > "\u2fff" ? 1.4 : 0.7;
    else sum += w[(before ? 1 : 0) + (w.length > 2 && joins(all[i + 1]) && !ENDS.test(one) && one !== "ء" ? 2 : 0)] ?? w[0];
  }
  return sum;
}
export function widthOf(text: string, size: number, plain = false): number {
  let sum = cache.get(text);
  if (sum === undefined) {
    sum = measure(text);
    if (cache.size > 600) cache.clear();
    cache.set(text, sum);
  }
  return sum * size * (plain ? PLAIN : 1);
}

export interface Lines {
  w: number;
  lines: number;
}
/** A text broken into lines of this width (or of its longest word), never inside a word. */
export function linesOf(text: string, size: number, most: number, breaks?: number[]): Lines {
  const words = text.split(/\s+/).filter(Boolean).map((w) => widthOf(w, size)), gap = widthOf(" ", size);
  const room = Math.max(most, ...words);
  let line = 0, wide = 0, lines = 1;
  words.forEach((w, i) => {
    if (line && line + gap + w > room) {
      lines++;
      breaks?.push(i);
      line = w;
    } else line += (line ? gap : 0) + w;
    wide = Math.max(wide, line);
  });
  return { w: wide, lines };
}
/** A circle's name: two lines at most, the rest of it is left out ("…"). `text` has the break in it. */
export function breakUp(text: string, size: number, most: number): Lines & { text: string } {
  const breaks: number[] = [], { w, lines } = linesOf(text, size, most, breaks);
  if (lines === 1) return { w, lines, text };
  const words = text.split(/\s+/).filter(Boolean);
  return { w: lines > 2 ? Math.max(w, most) : w, lines: 2, text: `${words.slice(0, breaks[0]).join(" ")}\n${words.slice(breaks[0]).join(" ")}` };
}

/** Every way to break these words into so many lines. */
function* ways(words: string[], lines: number): Generator<string[]> {
  if (lines === 1) yield [words.join(" ")];
  else for (let i = 1; i <= words.length - lines + 1; i++) for (const rest of ways(words.slice(i), lines - 1)) yield [words.slice(0, i).join(" "), ...rest];
}
/**
 * A name inside a circle, under something `head` high, all of it in the middle: as large as it goes in with every line
 * within the circle where that line stands. Two lines, a third for a long name; smaller than `least` only for a long word.
 * Null when it doesn't go in at all.
 */
export function inCircle(name: string, r: number, head: number, size: number, least: number): { text: string; size: number } | null {
  const words = name.split(/\s+/).filter(Boolean).slice(0, 9), room = r - 4.5;
  const fits = (lines: string[], now: number) => {
    const top = head - (head + lines.length * 1.3 * now) / 2;
    return lines.every((line, i) => {
      const y = Math.abs(top + (i + 0.5) * 1.3 * now) + 0.36 * now;
      return y < room && widthOf(line, now) * 1.02 <= 2 * Math.sqrt(room * room - y * y);
    });
  };
  const look = (from: number, to: number, few: number, many: number) => {
    for (let now = from; now >= to; now -= 0.5)
      for (let lines = few; lines <= Math.min(many, words.length); lines++) {
        const good = [...ways(words, lines)].filter((way) => fits(way, now)).sort((a, b) => Math.max(...a.map((l) => widthOf(l, 1))) - Math.max(...b.map((l) => widthOf(l, 1))));
        if (good[0]) return { text: good[0].join("\n"), size: now };
      }
    return null;
  };
  return look(size, least, 1, 2) ?? look(size, least, 3, 3) ?? look(least, 8.5, 1, 3);
}
