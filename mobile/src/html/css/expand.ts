// A line of CSS → what it sets, one side and one thing at a time: "padding: 4px 8px" → paddingTop 4px, paddingRight 8px…
// The reading side ("inline-start") becomes left or right here, so that two lines about the same side meet.
import { split } from "./select.ts";

export type Line = [name: string, value: string];
const kept = new Map<string, Line[]>();

export function expand(prop: string, value: string, rtl: boolean): Line[] {
  const key = `${rtl ? "<" : ">"}${prop}:${value}`;
  let lines = kept.get(key);
  if (!lines) kept.set(key, (lines = read(prop, value, rtl)));
  return lines;
}

const words = (v: string) => split(v.trim(), " ").filter(Boolean);
const camel = (p: string) => p.replace(/-([a-z])/g, (_, c: string) => c.toUpperCase());
const cap = (s: string) => s[0].toUpperCase() + s.slice(1);
const four = (v: string) => {
  const [t, r = t, b = t, l = r] = words(v);
  return [t, r, b, l];
};
const SIDES = ["Top", "Right", "Bottom", "Left"];
const STYLES = /^(none|hidden|solid|dashed|dotted|double|groove|ridge|inset|outset)$/;
const isLength = (w: string) => /^[+-]?[\d.]|^(calc|min|max|clamp|env)\(|^(thin|medium|thick)$/.test(w);

/** The physical sides that a logical part of a name means. */
function sides(part: string, rtl: boolean): string[] | null {
  switch (part) {
    case "inline":
      return ["Left", "Right"];
    case "block":
      return ["Top", "Bottom"];
    case "inline-start":
      return [rtl ? "Right" : "Left"];
    case "inline-end":
      return [rtl ? "Left" : "Right"];
    case "block-start":
    case "top":
      return ["Top"];
    case "block-end":
    case "bottom":
      return ["Bottom"];
    case "left":
      return ["Left"];
    case "right":
      return ["Right"];
  }
  return null;
}
/** Two values for the start and the end; one for both. */
const pair = (part: string, value: string, rtl: boolean): Line[] => {
  const [a, b = a] = words(value);
  return part === "inline" ? [[rtl ? "Right" : "Left", a], [rtl ? "Left" : "Right", b]] : [["Top", a], ["Bottom", b]];
};
/** "1px solid red" → width, style, colour. */
function edge(value: string) {
  let width = "", style = "", color = "";
  for (const w of words(value)) {
    if (STYLES.test(w)) style = w;
    else if (isLength(w)) width = w === "thin" ? "1px" : w === "medium" ? "3px" : w === "thick" ? "5px" : w;
    else color = w;
  }
  return { width: width || (style && style !== "none" ? "3px" : "0"), style: style || "none", color: color || "currentcolor" };
}

function read(prop: string, value: string, rtl: boolean): Line[] {
  // The whole line says "as my parent" or "as nothing was said": for each of its parts.
  const same = value === "inherit" || value === "initial" || value === "unset" || value === "revert" || value === "revert-layer";
  let m: RegExpExecArray | null;
  if ((m = /^(margin|padding)(?:-(.+))?$/.exec(prop))) {
    if (!m[2]) return (same ? SIDES.map((s) => [s, value] as Line) : four(value).map((v, i) => [SIDES[i], v] as Line)).map(([s, v]) => [m![1] + s, v]);
    if (m[2] === "inline" || m[2] === "block") return pair(m[2], value, rtl).map(([s, v]) => [m![1] + s, v]);
    return (sides(m[2], rtl) ?? []).map((s) => [m![1] + s, value]);
  }
  if ((m = /^inset(?:-(.+))?$/.exec(prop))) {
    if (!m[1]) return (same ? SIDES.map((s) => [s, value] as Line) : four(value).map((v, i) => [SIDES[i], v] as Line)).map(([s, v]) => [s.toLowerCase(), v]);
    if (m[1] === "inline" || m[1] === "block") return pair(m[1], value, rtl).map(([s, v]) => [s.toLowerCase(), v]);
    return (sides(m[1], rtl) ?? []).map((s) => [s.toLowerCase(), value]);
  }
  if ((m = /^border(?:-(inline-start|inline-end|block-start|block-end|inline|block|top|right|bottom|left))?(?:-(width|style|color))?$/.exec(prop))) {
    const at = m[1] ? sides(m[1], rtl)! : SIDES, what = m[2];
    if (same) return at.flatMap((s) => (what ? [cap(what)] : ["Width", "Style", "Color"]).map((w) => [`border${s}${w}`, value] as Line));
    if (!what) {
      const e = edge(value);
      return at.flatMap((s) => [[`border${s}Width`, e.width], [`border${s}Style`, e.style], [`border${s}Color`, e.color]] as Line[]);
    }
    if (!m[1]) return four(value).map((v, i) => [`border${SIDES[i]}${cap(what)}`, v]);
    if (m[1] === "inline" || m[1] === "block") return pair(m[1], value, rtl).map(([s, v]) => [`border${s}${cap(what)}`, v]);
    return at.map((s) => [`border${s}${cap(what)}`, value]);
  }
  if (prop === "border-radius") {
    const [tl, tr = tl, br = tl, bl = tr] = words(value.split("/")[0]);
    return [["borderTopLeftRadius", tl], ["borderTopRightRadius", tr], ["borderBottomRightRadius", br], ["borderBottomLeftRadius", bl]];
  }
  if ((m = /^border-(start|end|top|bottom)-(start|end|left|right)-radius$/.exec(prop))) {
    const side = m[2] === "start" ? (rtl ? "Right" : "Left") : m[2] === "end" ? (rtl ? "Left" : "Right") : cap(m[2]);
    return [[`border${m[1] === "start" || m[1] === "top" ? "Top" : "Bottom"}${side}Radius`, value]];
  }
  if ((m = /^(min-|max-)?(inline-size|block-size)$/.exec(prop))) {
    const what = m[2] === "inline-size" ? "width" : "height";
    return [[m[1] ? m[1].slice(0, 3) + cap(what) : what, value]];
  }
  switch (prop) {
    case "outline": {
      if (same || value === "none" || value === "0") return [["outlineStyle", "none"], ["outlineWidth", "0"]];
      const e = edge(value.replace(/\bauto\b/, "solid"));
      return [["outlineWidth", e.width], ["outlineStyle", e.style], ["outlineColor", e.color]];
    }
    case "gap": {
      const [r, c = r] = words(value);
      return [["rowGap", r], ["columnGap", c]];
    }
    case "overflow": {
      const [x, y = x] = words(value);
      return [["overflowX", x], ["overflowY", y]];
    }
    case "place-items": {
      const [a, j = a] = words(value);
      return [["alignItems", a], ["justifyItems", j]];
    }
    case "place-content": {
      const [a, j = a] = words(value);
      return [["alignContent", a], ["justifyContent", j]];
    }
    case "place-self": {
      const [a, j = a] = words(value);
      return [["alignSelf", a], ["justifySelf", j]];
    }
    case "flex": {
      if (same) return [["flexGrow", "0"], ["flexShrink", "1"], ["flexBasis", "auto"]];
      if (value === "none") return [["flexGrow", "0"], ["flexShrink", "0"], ["flexBasis", "auto"]];
      if (value === "auto") return [["flexGrow", "1"], ["flexShrink", "1"], ["flexBasis", "auto"]];
      const w = words(value), bare = w.filter((x) => /^[\d.]+$/.test(x)), basis = w.find((x) => !/^[\d.]+$/.test(x));
      // "1 1 0": the third bare number is the basis.
      return [["flexGrow", bare[0] ?? "1"], ["flexShrink", bare[1] ?? "1"], ["flexBasis", basis ?? bare[2] ?? "0"]];
    }
    case "flex-flow":
      return words(value).map((w) => [/wrap/.test(w) ? "flexWrap" : "flexDirection", w]);
    case "background":
      return background(value, same);
    case "font":
      return same ? ["fontFamily", "fontSize", "fontWeight", "fontStyle", "lineHeight"].map((p) => [p, value]) : font(value);
    case "text-decoration":
    case "-webkit-text-decoration": {
      if (same || value === "none") return [["textDecorationLine", value]];
      const out: Line[] = [];
      for (const w of words(value)) out.push([/^(underline|line-through|overline)$/.test(w) ? "textDecorationLine" : /^(solid|dashed|dotted|double|wavy)$/.test(w) ? "textDecorationStyle" : isLength(w) || w === "from-font" ? "textDecorationThickness" : "textDecorationColor", w]);
      return out;
    }
    case "grid-column":
    case "grid-row": {
      const [a, b = "auto"] = value.split("/").map((s) => s.trim());
      return [[camel(prop) + "Start", a], [camel(prop) + "End", b]];
    }
    case "grid-area": {
      const p = value.split("/").map((s) => s.trim());
      if (p.length === 1 && !/^\d/.test(value)) return [["gridArea", value]];
      return [["gridRowStart", p[0]], ["gridColumnStart", p[1] ?? "auto"], ["gridRowEnd", p[2] ?? "auto"], ["gridColumnEnd", p[3] ?? "auto"]];
    }
    case "container": {
      const [n, t = "normal"] = value.split("/").map((s) => s.trim());
      return [["containerName", n], ["containerType", t]];
    }
    case "-webkit-line-clamp":
    case "line-clamp":
      return [["lines", value]];
    case "word-wrap":
      return [["overflowWrap", value]];
    case "-webkit-mask":
    case "mask":
    case "-webkit-mask-image":
    case "mask-image":
      return [["mask", value]];
    case "-webkit-user-select":
      return [["userSelect", value]];
    case "-webkit-backdrop-filter":
      return [["backdropFilter", value]];
    case "transition":
      return [["transition", value]];
  }
  return [[camel(prop.replace(/^-(webkit|moz)-/, "")), value]];
}

function background(value: string, same: boolean): Line[] {
  if (same) return [["backgroundColor", value], ["backgroundImage", value]];
  let color = "transparent";
  const images: string[] = [], sizes: string[] = [], places: string[] = [], repeats: string[] = [], on: string[] = [];
  for (const layer of split(value, ",")) {
    let image = "", rest: string[] = [];
    for (const w of words(layer.replace(/\)\/|\s*\/\s*/g, (s) => (s[0] === ")" ? ") / " : " / ")))) {
      if (/gradient\(|^url\(/.test(w)) image = w;
      else if (w === "none") continue;
      else if (/^(no-repeat|repeat|repeat-x|repeat-y|center|top|bottom|left|right|cover|contain|auto|fixed|scroll|local|border-box|padding-box|content-box|text|\/)$/.test(w) || isLength(w)) rest.push(w);
      else color = w;
    }
    if (!image) continue;
    on.push(rest.includes("border-box") ? "border" : rest.includes("padding-box") ? "padding" : "");
    rest = rest.filter((w) => !/box$|^(fixed|scroll|local|text)$/.test(w));
    const cut = rest.indexOf("/"), rep = rest.filter((w) => /repeat/.test(w));
    images.push(image);
    places.push(rest.slice(0, cut < 0 ? undefined : cut).filter((w) => !/repeat/.test(w)).join(" "));
    sizes.push(cut < 0 ? "" : rest.slice(cut + 1).filter((w) => !/repeat/.test(w)).join(" "));
    repeats.push(rep.join(" "));
  }
  const out: Line[] = [["backgroundColor", color], ["backgroundImage", images.length ? images.join(", ") : "none"]];
  if (sizes.some(Boolean)) out.push(["backgroundSize", sizes.map((s) => s || "auto").join(", ")]);
  if (places.some(Boolean)) out.push(["backgroundPosition", places.map((s) => s || "0% 0%").join(", ")]);
  if (repeats.some(Boolean)) out.push(["backgroundRepeat", repeats.map((s) => s || "repeat").join(", ")]);
  // Which of them go under the frame too (./skin.ts).
  out.push(["backgroundOn", on.some(Boolean) ? on.join(", ") : ""]);
  return out;
}

/** "600 11px / 1 ui-monospace, monospace" */
function font(value: string): Line[] {
  const out: Line[] = [["fontWeight", "400"], ["fontStyle", "normal"], ["lineHeight", "normal"]];
  const m = /^(.*?)(\S+?(?:px|rem|em|%))\s*(?:\/\s*(\S+))?\s+(.+)$/.exec(value);
  if (!m) return out;
  for (const w of words(m[1])) {
    if (/^\d+$|^(bold|bolder|lighter)$/.test(w)) out.push(["fontWeight", w]);
    else if (w === "italic") out.push(["fontStyle", w]);
  }
  out.push(["fontSize", m[2]], ["fontFamily", m[4]]);
  if (m[3]) out.push(["lineHeight", m[3]]);
  return out;
}
