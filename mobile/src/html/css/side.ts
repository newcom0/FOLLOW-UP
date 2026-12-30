// Which side words begin at: Android asks their first letter that has a direction, and writes from the left where there is
// none. Digits have none, the Arabic ones ("٥٥") neither, nor do the marks over letters and most signs; "؟" and "؛" have.
const LEFT = "A-Za-z\\u00aa\\u00b5\\u00ba\\u00c0-\\u00d6\\u00d8-\\u00f6\\u00f8-\\u02b8\\u0370-\\u058f";
const RIGHT = "\\u0590-\\u05ff\\u0608\\u060b\\u060d\\u061b-\\u064a\\u066d-\\u066f\\u0671-\\u06d5\\u06e5\\u06e6\\u06ee\\u06ef\\u06fa-\\u08d2\\ufb1d-\\ufdff\\ufe70-\\ufefc";
const FIRST = new RegExp(`([${LEFT}\\u200e])|[${RIGHT}\\u200f]`);

export function sideOf(words: string): "rtl" | "ltr" | undefined {
  const m = FIRST.exec(words);
  return m ? (m[1] ? "ltr" : "rtl") : undefined;
}
/** The same, and "" where a part is kept whole (the signs U+2066 to U+2068 round a name): what is in it says nothing. */
const KEPT = new RegExp(`[${LEFT}${RIGHT}\\u200e\\u200f\\u2066-\\u2068]`);
export function sideOrKept(words: string): "rtl" | "ltr" | "" | undefined {
  const c = KEPT.exec(words)?.[0];
  return c !== undefined && c >= "\u2066" && c <= "\u2068" ? "" : sideOf(words);
}
