// Android cuts words off right under their last line. Where the lines are close, that takes the feet of the Arabic letters:
// the dots of a last ي, the round of a ع. A text gets this much more room under it, and what follows stands where it stood.
//
// In whole dots of the phone: only then does Android let the words use that room (the text and its box have to agree about
// the height to the dot).

type Style = Record<string, unknown>;
/** What the font says of itself, and how deep its letters really go, in parts of the text's size. */
const UP = 1, DOWN = 0.25, DEEP = 0.5;
/** The phone's own setting may make the words so much bigger (SCALE in ../element.tsx; the app's own names 1.3). */
const BIGGER = 1.3;

const n = (v: unknown) => (typeof v === "number" ? v : 0);
const FRAME = ["backgroundColor", "backgroundImage", "borderWidth", "borderBottomWidth", "borderTopWidth", "boxShadow", "outlineWidth"];

/** The style of a text, with room for its feet. The same one when it has enough, or has a frame of its own.
 *  `both`: in the middle of a row that may go on in a second line, the phone counts the room and not that it is given back.
 *  There it gets as much above it. */
export function footed(style: Style, dots: number, both = false): Style {
  const size = n(style.fontSize) || 14, line = n(style.lineHeight) || size * (UP + DOWN);
  const under = size * DOWN + (line - size * (UP + DOWN)) / 2, more = (size * DEEP - under) * BIGGER;
  if (more <= 0.2 || size < 4) return style;
  const whole = (v: number) => Math.round(v * dots) / dots;
  const top = n(style.paddingTop ?? style.paddingVertical ?? style.padding), low = n(style.paddingBottom ?? style.paddingVertical ?? style.padding);
  // In a frame the room is there already, as its padding: it only has to be whole.
  if (FRAME.some((k) => style[k])) return low ? { ...style, paddingTop: whole(top), paddingBottom: whole(low) } : style;
  const after = style.marginBottom ?? style.marginVertical ?? style.margin;
  if (after !== undefined && typeof after !== "number") return style;
  const foot = Math.ceil(more * dots) / dots, out: Style = { ...style, paddingBottom: whole(low) + foot, marginBottom: n(after) - foot };
  if (top) out.paddingTop = whole(top);
  const before = style.marginTop ?? style.marginVertical ?? style.margin;
  if (both && (before === undefined || typeof before === "number")) {
    out.paddingTop = whole(top) + foot;
    out.marginTop = n(before) - foot;
    for (const k of ["height", "minHeight", "maxHeight"]) if (typeof style[k] === "number") out[k] = (out[k] as number) + foot;
  }
  for (const k of ["height", "minHeight", "maxHeight"]) if (typeof style[k] === "number") out[k] = (style[k] as number) + foot;
  return out;
}
