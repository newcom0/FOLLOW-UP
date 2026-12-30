// Search the way people remember a name (the CEO, 30 December 2026, TSK-1557): by its beginning, by the first letters of
// its words ("aha" is Ali Hameed Abdulhakeem, "fu" is FOLLOW_UP), or by any part of it. Plain functions
// (tests/unit/smart-match.test.ts).
import { normalize } from "./utils";

/** How well a name matches, the smallest best: 0 is the name itself. */
export const SCORE = { same: 0, start: 1, word: 2, letters: 3, parts: 4, inside: 5, sound: 6 } as const;

export interface Match {
  score: number;
  /** The letters of the name that were matched, from and to, to show them stronger. */
  marks: [number, number][];
}

/** The words of a name with where each begins: apart at spaces, "_", "-", "." and at a capital in the middle ("FollowUp"). */
const wordsOf = (name: string) => [...name.matchAll(/\p{Lu}?[\p{Ll}\p{Lo}\p{Lm}\p{M}]+|\p{Lu}+|\p{N}+/gu)].map((m) => ({ at: m.index, text: normalize(m[0]) }));

/** An Arabic word is found with its "the" and without it: "الهاشمي" by ا and by ه. */
const faces = (word: string) => (/^ال.{2,}/.test(word) ? [0, 2] : [0]);

/**
 * The letters of a search taken from the beginnings of the words, in order: "ahab" is A, H, Ab. A word may be passed over
 * (a title before a name), at most one between two that are used.
 */
function fromBeginnings(q: string, words: ReturnType<typeof wordsOf>): { marks: [number, number][]; firsts: boolean } | null {
  // Ways that led nowhere are not walked again, or a long search would take forever.
  const lost = new Set<string>();
  const walk = (at: number, word: number, passed: number): [number, number][] | null => {
    if (at === q.length) return [];
    if (word >= words.length || lost.has(`${at} ${word} ${passed}`)) return null;
    const { text, at: from } = words[word];
    for (const skip of faces(text)) {
      let most = 0;
      while (at + most < q.length && text[skip + most] === q[at + most]) most++;
      // One letter of a word before two: as many of the words as can be.
      for (let take = 1; take <= most; take++) {
        const rest = walk(at + take, word + 1, 0);
        if (rest) return [[from + skip, from + skip + take], ...rest];
      }
    }
    // Before the first letter as many as there are; between two of them one.
    const on = at === 0 ? walk(0, word + 1, 0) : passed === 0 ? walk(at, word + 1, 1) : null;
    if (!on) lost.add(`${at} ${word} ${passed}`);
    return on;
  };
  const marks = walk(0, 0, 0);
  return marks && { marks, firsts: marks.length === q.length && marks.every(([from], i) => from - words[i].at <= 2 && from >= words[i].at) };
}

/** What an Arabic name may begin with when its first letters are typed in English: "aha" also finds علي حميد عبد الحكيم. */
const SOUNDS: Record<string, string> = { a: "اع", b: "ب", c: "كس", d: "دضذ", e: "اعي", f: "ف", g: "غجك", h: "حه", i: "اعي", j: "ج", k: "كخق", l: "ل", m: "م", n: "ن", o: "عوا", p: "ب", q: "قك", r: "ر", s: "سصش", t: "تطث", u: "عوا", v: "ف", w: "و", x: "كز", y: "ي", z: "زظذ" };

function bySound(q: string, words: ReturnType<typeof wordsOf>): [number, number][] | null {
  if (q.length < 2 || !/^[a-z]+$/.test(q)) return null;
  for (let first = 0; first + q.length <= words.length; first++) {
    const marks = [...q].map((letter, i): [number, number] | null => {
      const { text, at } = words[first + i];
      const skip = faces(text).findLast((s) => SOUNDS[letter].includes(text[s]));
      return skip === undefined ? null : [at + skip, at + skip + 1];
    });
    if (marks.every((m) => m !== null)) return marks;
  }
  return null;
}

/** How well `q` finds this one name, or null when it does not. */
export function matchName(q: string, name: string): Match | null {
  const n = normalize(q), whole = normalize(name);
  if (!n || !whole) return null;
  if (whole === n) return { score: SCORE.same, marks: [[0, name.length]] };
  // Marks are said in the name as it is written; one with marks over its letters is longer than what it is compared by.
  const plain = whole.length === name.length;
  const part = (from: number): [number, number][] => (plain ? [[from, from + n.length]] : []);
  if (whole.startsWith(n)) return { score: SCORE.start, marks: part(0) };
  const words = wordsOf(name);
  const word = words.find((w) => whole.startsWith(n, w.at));
  if (word) return { score: SCORE.word, marks: part(word.at) };
  const letters = n.replace(/[\s._-]+/g, "");
  const begun = letters.length > 1 ? fromBeginnings(letters, words) : null;
  if (begun?.firsts) return { score: SCORE.letters, marks: begun.marks };
  if (begun) return { score: SCORE.parts, marks: begun.marks };
  const inside = whole.indexOf(n);
  if (inside >= 0) return { score: SCORE.inside, marks: part(inside) };
  const sound = bySound(letters, words);
  return sound && { score: SCORE.sound, marks: sound };
}

/** The best of several names of one thing (Arabic, English, its code), and which of them it was. */
export function smartMatch(q: string, ...names: (string | undefined | null)[]): (Match & { name: number }) | null {
  let best: (Match & { name: number }) | null = null;
  names.forEach((text, name) => {
    const found = text ? matchName(q, text) : null;
    if (found && (!best || found.score < best.score)) best = { ...found, name };
  });
  return best;
}
