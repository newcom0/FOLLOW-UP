// One component for each tag that the website writes. `tag` stands on each, so an element can tell what is inside it.
import type { ReactNode } from "react";
import { Details, Form, Input, Label, Select, Summary, Textarea } from "./controls";
import { draw, type Tagged } from "./element";
import { defaults } from "./events";
import type { Props } from "./kinds";
import { Picture } from "./picture";
import { part, SvgBox } from "./svg";
import { CellBox, RowBox, TableBox } from "./table";

const own: Record<string, (props: Props) => ReactNode> = {
  input: Input, textarea: Textarea, select: Select, label: Label, form: Form, details: Details, summary: Summary, img: Picture, svg: SvgBox, table: TableBox, tr: RowBox, td: CellBox("td"), th: CellBox("th"),
  br: () => "\n",
  wbr: () => "\u200b",
  option: () => null, optgroup: () => null, script: () => null, style: () => null, template: () => null, source: () => null, title: () => null, desc: () => null, iframe: () => null, video: () => null, audio: () => null, colgroup: () => null,
};
for (const tag of ["path", "circle", "rect", "line", "polyline", "polygon", "ellipse", "g", "defs", "use", "symbol", "clipPath", "mask", "pattern", "linearGradient", "radialGradient", "stop", "text", "tspan", "textPath", "image", "marker"]) own[tag] = part(tag);

const made = new Map<string, Tagged>();
export function hostOf(tag: string): Tagged {
  let h = made.get(tag);
  if (!h) {
    const name = tag.toLowerCase() === tag ? tag : tag;
    const Draw = own[name] ?? ((props: Props) => draw(name, props));
    h = Object.assign((props: Props) => Draw(props), { tag: name, displayName: name });
    made.set(tag, h);
  }
  return h;
}
/** The app gives its own part for a tag (the scenes' canvas, a player). */
export const giveHost = (tag: string, draws: (props: Props) => ReactNode) => {
  own[tag] = draws;
  made.delete(tag);
};
/** Where a pressed link leads. The app says how (shared/phone/address.ts). */
export const giveLinks = (follow: (href: string, props: Props) => void) => {
  defaults.a = (s) => {
    if (!s.props.href) return false;
    follow(String(s.props.href), s.props);
    return true;
  };
};
