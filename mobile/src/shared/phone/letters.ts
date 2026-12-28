// `Intl.Segmenter`, which the phone's engine does not have: a text cut into what a person calls one letter. An emoji of
// several signs (a family, a flag, a skin tone, a number in a box) is one, and so is a letter with its marks.
const JOINER = 0x200d;
/** What belongs to the sign before it. */
const joins = (c: number) =>
  c === JOINER ||
  (c >= 0xfe00 && c <= 0xfe0f) || // how it is drawn
  (c >= 0x1f3fb && c <= 0x1f3ff) || // skin tones
  c === 0x20e3 || // the box round a number
  (c >= 0xe0020 && c <= 0xe007f) || // the flags of regions
  (c >= 0x300 && c <= 0x36f) ||
  (c >= 0x610 && c <= 0x61a) ||
  (c >= 0x64b && c <= 0x65f) ||
  c === 0x670 ||
  (c >= 0x6d6 && c <= 0x6dc) ||
  (c >= 0x6df && c <= 0x6e4) ||
  (c >= 0x1ab0 && c <= 0x1aff) ||
  (c >= 0x20d0 && c <= 0x20f0);
const flag = (c: number) => c >= 0x1f1e6 && c <= 0x1f1ff;

export function lettersOf(text: string): string[] {
  const out: string[] = [];
  let last = 0, flags = 0;
  for (const sign of text) {
    const c = sign.codePointAt(0)!;
    const one = out.length > 0 && (joins(c) || last === JOINER || (flag(c) && flag(last) && flags % 2 === 1) || (last === 0x0d && c === 0x0a));
    if (one) out[out.length - 1] += sign;
    else out.push(sign);
    flags = flag(c) ? flags + 1 : 0;
    last = c;
  }
  return out;
}

class Segmenter {
  segment(input: string) {
    let index = 0;
    return lettersOf(input).map((segment) => {
      const part = { segment, index, input };
      index += segment.length;
      return part;
    });
  }
}
if (typeof Intl.Segmenter !== "function") Object.assign(Intl, { Segmenter });
