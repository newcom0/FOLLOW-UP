// `<img>` on the phone. Where a picture comes from (the app's own files, the server, one the person just chose) is
// answered by the app: givePictures().
import { use, useState } from "react";
import { Image, Pressable, unstable_NativeView as NativeView, type ImageSourcePropType } from "react-native";
import { SvgXml } from "react-native-svg";
import type { Style } from "./css/compute";
import { HereCtx, nativeProps } from "./element";
import { click, makeEvent, movedSince, touchAt } from "./events";
import { kindOf, type Props } from "./kinds";

/** It takes the press itself, so that what it stands in doesn't get one of its own. */
const PRESSED = {
  onStartShouldSetResponder: () => true,
  onResponderRelease: (e: { currentTarget: unknown; nativeEvent: object }) => void (movedSince(e) || click(e.currentTarget, touchAt(e))),
};

let sourceOf: (src: string) => ImageSourcePropType | null = (src) => ({ uri: src });
export const givePictures = (f: typeof sourceOf) => void (sourceOf = f);
export const pictureOf = (src: string) => sourceOf(src);

const drawings = new Map<string, string>();
function drawingIn(src: string) {
  let xml = drawings.get(src);
  if (xml === undefined) {
    const at = src.indexOf(",");
    xml = src.slice(0, at).includes(";base64") ? atob(src.slice(at + 1)) : decodeURIComponent(src.slice(at + 1));
    if (drawings.size > 100) drawings.clear();
    drawings.set(src, xml);
  }
  return xml;
}

const FIT: Record<string, "cover" | "contain" | "stretch" | "center"> = { cover: "cover", contain: "contain", fill: "stretch", none: "center", "scale-down": "contain" };
/** Where a wide picture is cut (`object-position: 87% 50%`): the phone itself always keeps the middle. Null for the middle. */
function cutAt(fit: string | undefined, position: string | undefined, wide: number) {
  const x = fit === "cover" && wide > 0 ? /^([\d.]+)%/.exec(position ?? "")?.[1] : undefined;
  return x === undefined || Number(x) === 50 ? null : ({ position: "absolute", top: 0, width: "auto", height: "100%", aspectRatio: wide, left: `${x}%`, transform: [{ translateX: `-${x}%` }] } as const);
}
export function Picture(props: Props) {
  const here = use(HereCtx), k = kindOf(here.kind, "img", props), src = props.src as string | undefined;
  const [ratio, setRatio] = useState<number | null>(null);
  if (k.layout === "none" || !src) return null;
  const source = sourceOf(src);
  if (!source) return null;
  const box: Style = { ...k.box };
  if (here.cell?.w !== undefined && box.width === undefined) box.width = here.cell.w;
  if (box.width === undefined && box.height === undefined && props.width) box.width = Number(props.width);
  if (box.height === undefined && box.width === undefined && props.height) box.height = Number(props.height);
  // Only the picture itself can say how high it is. One that is a file on the phone is read at the size of its box, so it would
  // wait for a height that waits for the picture: such a one is read whole.
  let whole = false;
  if ((box.width === undefined || box.height === undefined) && box.aspectRatio === undefined) {
    const own = typeof source === "number" ? Image.resolveAssetSource(source) : null;
    const said = props.width && props.height ? Number(props.width) / Number(props.height) : own?.width && own.height ? own.width / own.height : null;
    const known = said ?? ratio;
    whole = !said;
    if (known) box.aspectRatio = known;
    // At its greatest height a browser keeps the width it was given and cuts the picture; the phone would make it narrower.
    if (known && box.width !== undefined && box.maxHeight !== undefined) box.minWidth = box.width;
    if (box.width === undefined && box.height === undefined) box.width = "100%";
  }
  // A drawing in the address itself: the phone's pictures are dots only, so it is drawn.
  if (src.startsWith("data:image/svg")) {
    const drawing = <SvgXml xml={drawingIn(src)} width="100%" height="100%" preserveAspectRatio={k.raw.objectFit === "cover" ? "xMidYMid slice" : "xMidYMid meet"} />;
    const more = { ...(nativeProps("img", props) as object), ref: props.ref as never, style: { overflow: "hidden", aspectRatio: box.width !== undefined && box.height !== undefined ? undefined : 1, ...box } as object };
    return props.onClick ? <Pressable {...more} onPress={(e) => void (movedSince(e) || click(e.currentTarget, touchAt(e)))}>{drawing}</Pressable> : <NativeView {...more}>{drawing}</NativeView>;
  }
  const cut = cutAt(k.raw.objectFit, k.raw.objectPosition, Number(props.width) / Number(props.height));
  if (cut && !props.onClick)
    return (
      <NativeView {...(nativeProps("img", props) as object)} ref={props.ref as never} style={{ ...box, overflow: "hidden" } as object}>
        <Image source={source} style={cut} resizeMode="cover" fadeDuration={0} />
      </NativeView>
    );
  return (
    <Image
      {...(nativeProps("img", props) as object)}
      ref={props.ref as never}
      source={source}
      // (A picture out of the app itself is as large as its file wherever its style doesn't say.)
      style={{ width: "auto", height: "auto", ...box } as object}
      resizeMode={FIT[k.raw.objectFit ?? "fill"] ?? "cover"}
      resizeMethod={whole ? "scale" : "auto"}
      fadeDuration={0}
      onLoad={(e) => {
        const { width, height } = e.nativeEvent.source ?? {};
        if (width && height && box.aspectRatio === undefined) setRatio(width / height);
        (props.onLoad as ((e: unknown) => void) | undefined)?.(makeEvent("load", { naturalWidth: width, naturalHeight: height, width, height }));
      }}
      onError={() => (props.onError as ((e: unknown) => void) | undefined)?.(makeEvent("error", { src }))}
      {...(props.onClick ? PRESSED : null)}
    />
  );
}
