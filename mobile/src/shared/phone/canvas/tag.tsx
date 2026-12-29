// `<canvas ref={…} className="…" />` in the website's own screens: the part that stands for the tag. The ref is a canvas
// like the browser's, and what the page's code draws on it shows in the box that the page's style gives it.
import { useImperativeHandle, useState, type Ref } from "react";
import { View, type HostInstance, type StyleProp, type ViewStyle } from "react-native";
import type { PhoneCanvas } from "./element";
import { CanvasView } from "./view";

export interface CanvasTagProps {
  ref?: Ref<HTMLCanvasElement>;
  /** Its own size in points, when the page gives one. */
  width?: number | string;
  height?: number | string;
  style?: StyleProp<ViewStyle>;
}
export function CanvasTag({ ref, width, height, style }: CanvasTagProps) {
  const [canvas] = useState(() => Object.assign(document.createElement("canvas"), { ...(width !== undefined && { width: Number(width) }), ...(height !== undefined && { height: Number(height) }) }));
  const [box, setBox] = useState({ w: 0, h: 0 });
  useImperativeHandle(ref, () => canvas, [canvas]);
  return (
    <View
      pointerEvents="none"
      style={style}
      onLayout={(e) => {
        const { width: w, height: h } = e.nativeEvent.layout;
        (e.currentTarget as HostInstance).measureInWindow((x, y) => (canvas as unknown as PhoneCanvas).laid({ x, y, w, h }));
        setBox((b) => (b.w === w && b.h === h ? b : { w, h }));
      }}
    >
      {box.w > 0 && box.h > 0 && <CanvasView canvas={canvas} w={box.w} h={box.h} />}
    </View>
  );
}
