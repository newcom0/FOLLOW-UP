// How much room the words of a circle take, before they are drawn: the places are found with it (spread.ts). It counts
// letters: a phone cannot measure a text without drawing it, and to be a little too wide costs nothing.
const cache = new Map<string, number>();

/** How wide one letter is in the app's font, half bold, for a size of 1. */
function letter(c: string): number {
  if (/[\u064b-\u0652\u0670]/.test(c)) return 0;
  if (/[اأإآلردذزو]/.test(c)) return 0.36;
  if (/[سشصضطظ]/.test(c)) return 0.82;
  if (/[\u0600-\u06ff]/.test(c)) return 0.58;
  if (/[ .,:;'!|()\u060c]/.test(c)) return 0.3;
  if (/[fijlrt]/.test(c)) return 0.4;
  if (/[mwMW]/.test(c)) return 0.96;
  if (/[A-Z&%]/.test(c)) return 0.74;
  return 0.62;
}
export function widthOf(text: string, size: number): number {
  let sum = cache.get(text);
  if (sum === undefined) {
    sum = 0;
    for (const c of text) sum += letter(c);
    if (cache.size > 600) cache.clear();
    cache.set(text, sum);
  }
  return sum * size;
}

export interface Lines {
  w: number;
  lines: number;
}
/** A text broken into lines of this width (or of its longest word), never inside a word. */
export function linesOf(text: string, size: number, most: number): Lines {
  const words = text.split(/\s+/).filter(Boolean).map((w) => widthOf(w, size)), gap = widthOf(" ", size);
  const room = Math.max(most, ...words);
  let line = 0, wide = 0, lines = 1;
  for (const w of words) {
    if (line && line + gap + w > room) {
      lines++;
      line = w;
    } else line += (line ? gap : 0) + w;
    wide = Math.max(wide, line);
  }
  return { w: wide, lines };
}
/** A circle's name: two lines at most, the rest of it is left out. */
export function breakUp(text: string, size: number, most: number): Lines {
  const { w, lines } = linesOf(text, size, most);
  return lines > 2 ? { w: Math.max(w, most), lines: 2 } : { w, lines };
}
