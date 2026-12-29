// The website's drawings (<svg>) with react-native-svg: the same shapes, coloured by the same styles.
import { Children, isValidElement, use, type ReactElement, type ReactNode } from "react";
import Animated from "react-native-reanimated";
import { Skia } from "@shopify/react-native-skia";
import * as S from "react-native-svg";
import { colorOf } from "./css/compute";
import { boxHere, drawPlaced, HereCtx, nativeProps, type Tagged } from "./element";
import { fontOf, widthOf } from "@/shared/phone/canvas/text";
import { click } from "./events";
import { kindOf, type Kind, type Props } from "./kinds";
import { motionOf } from "./motion";

const PASS = new Set("d cx cy r rx ry x y x1 y1 x2 y2 dx dy points width height viewBox preserveAspectRatio transform offset gradientUnits gradientTransform patternUnits patternTransform clipPathUnits maskUnits maskContentUnits id href xlinkHref fx fy fillRule clipRule strokeLinecap strokeLinejoin strokeMiterlimit strokeDasharray strokeDashoffset strokeWidth opacity fillOpacity strokeOpacity stopOpacity textAnchor fontSize fontWeight dominantBaseline pathLength vectorEffect startOffset clipPath mask markerEnd spreadMethod".split(" "));
const COLORS = ["fill", "stroke", "stopColor"] as const;
const NUMBERS = ["strokeWidth", "strokeDashoffset", "opacity", "fillOpacity", "strokeOpacity"] as const;

const color = (k: Kind, v: unknown) => (v === undefined || v === null ? undefined : v === "none" || String(v).startsWith("url(") ? (v as string) : (colorOf(k, String(v)) ?? "none"));
const ID = (v: unknown) => (typeof v === "string" ? v.replace(/["']/g, "").replace(/[^\w#()-]/g, "_") : v);

/** `pathLength`: the shape says how long it counts itself, and its dashes are in those steps. The phone's drawing knows
 *  only real lengths, so they are worked out here. */
const lengths = new Map<string, number>();
function realLength(tag: string, p: Record<string, unknown>): number {
  const n = (v: unknown) => Number(v ?? 0);
  if (tag === "circle") return 2 * Math.PI * n(p.r);
  if (tag === "line") return Math.hypot(n(p.x2) - n(p.x1), n(p.y2) - n(p.y1));
  if (tag === "rect") return 2 * (n(p.width) + n(p.height)) - (8 - 2 * Math.PI) * n(p.rx ?? p.ry);
  if (tag === "ellipse") {
    const a = n(p.rx), b = n(p.ry), h = ((a - b) / (a + b || 1)) ** 2;
    return Math.PI * (a + b) * (1 + (3 * h) / (10 + Math.sqrt(4 - 3 * h)));
  }
  const d = tag === "path" ? String(p.d ?? "") : tag === "polyline" || tag === "polygon" ? `M${String(p.points ?? "").trim()}${tag === "polygon" ? "z" : ""}` : "";
  if (!d) return 0;
  let all = lengths.get(d);
  if (all === undefined) {
    all = 0;
    const path = Skia.Path.MakeFromSVGString(d);
    if (path) {
      const parts = Skia.ContourMeasureIter(path, false, 1);
      for (let c = parts.next(); c; c = parts.next()) all += c.length();
    }
    if (lengths.size > 400) lengths.clear();
    lengths.set(d, all);
  }
  return all;
}

/** What the shape itself says, then what the styles say of it. */
function shape(k: Kind, props: Props, tag = ""): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const n in props) if (PASS.has(n)) out[n] = props[n];
  for (const n of ["id", "clipPath", "mask", "href", "xlinkHref"]) if (out[n] !== undefined) out[n] = ID(out[n]);
  for (const n of COLORS) {
    const v = k.raw[n] ?? props[n];
    if (v !== undefined) out[n] = ID(color(k, v));
  }
  for (const n of NUMBERS) if (k.raw[n] !== undefined) out[n] = parseFloat(k.raw[n]);
  if (k.raw.strokeDasharray) out.strokeDasharray = k.raw.strokeDasharray === "none" ? undefined : k.raw.strokeDasharray.replace(/px/g, "");
  if (k.raw.strokeLinecap) out.strokeLinecap = k.raw.strokeLinecap;
  if (props.pathLength !== undefined && (out.strokeDasharray !== undefined || out.strokeDashoffset !== undefined)) {
    const by = realLength(tag, props) / (Number(props.pathLength) || 1);
    if (out.strokeDasharray !== undefined) out.strokeDasharray = String(out.strokeDasharray).trim().split(/[\s,]+/).map((n) => Number(n) * by);
    if (out.strokeDashoffset !== undefined) out.strokeDashoffset = Number(out.strokeDashoffset) * by;
  }
  delete out.pathLength;
  const move = k.box.transform as Record<string, unknown>[] | undefined;
  // (It turns round a point of the drawing; the phone turns a shape round the drawing's corner.)
  const [ox, oy] = /^(-?[\d.]+)px (-?[\d.]+)px/.exec(k.raw.transformOrigin ?? "")?.slice(1).map(Number) ?? [];
  if (move?.length) out.transform = ox || oy ? [{ translateX: ox }, { translateY: oy }, ...move, { translateX: -ox }, { translateY: -oy }] : move;
  if (k.hidden) out.opacity = 0;
  if (typeof props.onClick === "function") out.onPress = (e: { currentTarget: unknown }) => void click(e.currentTarget);
  return out;
}

const PARTS: Record<string, React.ComponentType<Record<string, unknown>>> = {
  path: S.Path, circle: S.Circle, rect: S.Rect, line: S.Line, polyline: S.Polyline, polygon: S.Polygon, ellipse: S.Ellipse, g: S.G, defs: S.Defs, use: S.Use, symbol: S.Symbol, clipPath: S.ClipPath, mask: S.Mask, pattern: S.Pattern, linearGradient: S.LinearGradient, radialGradient: S.RadialGradient, stop: S.Stop, text: S.Text, tspan: S.TSpan, textPath: S.TextPath, image: S.Image, marker: S.Marker,
} as never;

/** A gradient reads its stops from its children, so they are made ready here. */
function stops(children: ReactNode, k: Kind): ReactNode {
  return Children.toArray(children).map((n) => {
    if (!isValidElement(n)) return null;
    const el = n as ReactElement<Props>;
    return <S.Stop key={el.key} {...(shape(kindOf(k, "stop", el.props), el.props) as object)} />;
  });
}

export function part(tag: string) {
  const Part = PARTS[tag];
  const Shape = (props: Props) => drawPlaced(tag, props, (k) => drawn(k, props));
  function drawn(k: Kind, props: Props) {
    if (k.layout === "none") return null;
    const own = shape(k, props, tag), kids = props.children as ReactNode;
    if (tag === "linearGradient" || tag === "radialGradient") return <Part {...own}>{stops(kids, k)}</Part>;
    if (tag === "text" || tag === "tspan") {
      own.fill ??= k.color;
      own.fontFamily = "Readex Pro";
      own.fontSize ??= k.em;
      own.fontWeight ??= k.down.fontWeight;
      if (k.down.textAnchor ?? k.raw.textAnchor) own.textAnchor = k.raw.textAnchor;
      // "86" and "%" are one word: each by itself would be put in the middle.
      const words = Children.toArray(kids);
      if (words.length > 1 && words.every((n) => typeof n !== "object")) return <Part {...own}>{words.join("")}</Part>;
    }
    // "So long is it": the phone's drawing only knows how much room is between two letters.
    if (tag === "textPath" && props.textLength !== undefined) {
      const words = Children.toArray(kids).join(""), font = fontOf(`${k.down.fontWeight} ${k.em}px Readex Pro`);
      const room = font && words.length > 1 ? (Number(props.textLength) - widthOf(words, font, false, 0)) / (words.length - 1) : 0;
      return (
        <Part {...own}>
          <S.TSpan letterSpacing={room}>{words}</S.TSpan>
        </Part>
      );
    }
    if (kids === undefined || kids === null) return <Part {...own} {...({ __t: tag, __p: props } as object)} />;
    return (
      <HereCtx value={boxHere(k)}>
        <Part {...own} {...({ __t: tag, __p: props } as object)}>{kids}</Part>
      </HereCtx>
    );
  }
  return Shape;
}

/** Its size: what the styles say, then its own width and height, then the shape of its picture. */
function sizeOf(k: Kind, props: Props) {
  const box = { ...k.box }, view = typeof props.viewBox === "string" ? props.viewBox.trim().split(/[\s,]+/).map(Number) : null;
  const own = (v: unknown) => (v === undefined ? undefined : typeof v === "string" && v.endsWith("%") ? v : parseFloat(String(v)) * (typeof v === "string" && v.endsWith("em") ? k.em : 1));
  box.width ??= own(props.width);
  box.height ??= own(props.height);
  if (view && (box.width === undefined || box.height === undefined) && box.aspectRatio === undefined) {
    box.aspectRatio = view[2] / view[3];
    if (box.width === undefined && box.height === undefined && box.flexGrow === undefined) box.width = "100%";
  }
  return box;
}

export function SvgBox(props: Props) {
  const here = use(HereCtx), k = kindOf(here.kind, "svg", props);
  if (k.layout === "none") return null;
  const box = sizeOf(k, props), own = shape(k, props), moving = motionOf(k), native = nativeProps("svg", props);
  delete own.width;
  delete own.height;
  delete own.transform;
  delete own.opacity;
  // "None" is the website's word for the inside; shapes without a colour of their own are black there.
  own.fill ??= "#000";
  const inner = (
    <HereCtx value={boxHere(k)}>{props.children as ReactNode}</HereCtx>
  );
  if (moving)
    return (
      <Animated.View {...native} ref={props.ref as never} style={[box, moving] as never}>
        <S.Svg {...(own as object)} color={k.color} width="100%" height="100%">{inner}</S.Svg>
      </Animated.View>
    );
  const { width, height, ...style } = box as { width?: number; height?: number };
  return (
    <S.Svg {...(native as object)} {...(own as object)} ref={props.ref as never} color={k.color} width={width} height={height} style={style} onPress={props.onClick ? (e: { currentTarget: unknown }) => void click(e.currentTarget) : undefined}>
      {inner}
    </S.Svg>
  );
}
export type { Tagged };
