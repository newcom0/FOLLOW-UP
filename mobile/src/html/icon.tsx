// The website's icons (lucide). The compiler (babel.config.js) turns `import { Bell } from "lucide-react"` into
// `const Bell = icon("bell", "M10 21a2…")`: the icon's lines joined into one path when the app is built, so an icon is two
// parts on the screen and no icon file is loaded.
import { memo, use } from "react";
import Animated from "react-native-reanimated";
import Svg, { G, Path } from "react-native-svg";
import { colorOf, type Style } from "./css/compute";
import { apart, HereCtx, nativeProps } from "./element";
import { click } from "./events";
import { kindOf, type Props } from "./kinds";
import { motionOf } from "./motion";

export function icon(name: string, d: string, solid?: string) {
  const words = `lucide lucide-${name}`;
  function Icon(props: Props & { size?: number | string; color?: string; strokeWidth?: number; absoluteStrokeWidth?: boolean; fill?: string }) {
    const here = use(HereCtx);
    const { size = 24, color, strokeWidth, className, fill } = props;
    // Outside a page (a native part by itself): only what it was told.
    if (!here)
      return (
        <Svg width={Number(size)} height={Number(size)} viewBox="0 0 24 24" fill="none" style={props.style as object}>
          <Path d={d} stroke={color ?? "#140f26"} strokeWidth={Number(strokeWidth ?? 2)} strokeLinecap="round" strokeLinejoin="round" fill={fill && fill !== "none" ? fill : "none"} />
          {solid ? <Path d={solid} fill={color ?? "#140f26"} stroke={color ?? "#140f26"} /> : null}
        </Svg>
      );
    const k = kindOf(here.kind, "svg", { ...props, className: className ? `${words} ${className}` : words });
    if (k.layout === "none") return null;
    const { width = Number(size), height = Number(size), ...rest } = k.box as { width?: number; height?: number };
    const own: Style = { flexShrink: 0, ...rest };
    // In a line of words the phone knows no gap at its sides.
    if (here.text) for (const side of ["marginLeft", "marginRight"]) if (Number(own[side]) > 0) delete own[side];
    // One that is placed over a field stands before it in the page.
    if (own.position === "absolute") own.zIndex ??= 1;
    if (here.text && !own.transform) own.transform = [{ translateY: Math.round(k.em * 0.14 * 10) / 10 }];
    const line = color ? colorOf(k, color) : k.raw.stroke ? colorOf(k, k.raw.stroke) : k.color;
    const inside = k.raw.fill && k.raw.fill !== "none" ? colorOf(k, k.raw.fill) : fill && fill !== "none" ? colorOf(k, fill) : undefined;
    const moving = motionOf(k), wide = k.raw.strokeWidth ? parseFloat(k.raw.strokeWidth) : Number(strokeWidth ?? 2);
    const paths = (
      <>
        <Path d={d} stroke={line} strokeWidth={wide} strokeLinecap="round" strokeLinejoin="round" fill={inside ?? "none"} />
        {solid ? <Path d={solid} fill={line} stroke={line} strokeWidth={wide} strokeLinecap="round" strokeLinejoin="round" /> : null}
      </>
    );
    // In a drawing it is one of its shapes, at its own place there.
    if (here.kind.tag === "svg" || here.kind.tag === "g")
      return <G transform={[{ translateX: Number(props.x ?? 0) }, { translateY: Number(props.y ?? 0) }, { scale: Number(props.width ?? width) / 24 }] as never}>{paths}</G>;
    const drawing = (
      <Svg {...(moving ? null : (nativeProps("svg", props) as object))} width={width} height={height} viewBox="0 0 24 24" fill="none" style={moving ? undefined : (own as object)} onPress={props.onClick && !moving ? (e: { currentTarget: unknown }) => void click(e.currentTarget) : undefined}>
        {paths}
      </Svg>
    );
    const all = moving ? <Animated.View {...nativeProps("svg", props)} style={[own, moving] as never}>{drawing}</Animated.View> : drawing;
    return here.text ? apart(k, here.kind, all) : all;
  }
  return Object.assign(memo(Icon), { tag: "svg", displayName: name });
}
