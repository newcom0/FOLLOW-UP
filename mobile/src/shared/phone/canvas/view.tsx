// A canvas on the screen, and a view for any code that draws one picture after another on a 2D canvas.
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { PixelRatio, StyleSheet, View, type StyleProp, type ViewStyle } from "react-native";
import { FilterMode, MipmapMode, Skia, SkiaPictureView, type SkCanvas, type SkImage, type SkPicture } from "@shopify/react-native-skia";
import type { PhoneCanvas } from "./element";
import { play } from "./loop";

/** What gives a view its next picture without React: Skia puts it on the global object, and nowhere else. */
const views = () => (globalThis as unknown as { SkiaViewApi: { setJsiProperty: (view: number, name: "picture", picture: SkPicture) => void } }).SkiaViewApi;

/**
 * Shows this canvas (`document.createElement("canvas")`) in a box of `w` by `h`: again each time something was drawn on it,
 * without React. The view has as many points as the canvas has and is made larger by the phone, so a canvas with fewer
 * points costs the graphics card less. `under` stands still below it, in the same view: a second see-through one would
 * be drawn into the app's window again with each picture.
 */
export function CanvasView({ canvas, under, w, h, style }: { canvas: HTMLCanvasElement; under?: SkImage | null; w: number; h: number; style?: StyleProp<ViewStyle> }) {
  const own = canvas as unknown as PhoneCanvas, dpr = PixelRatio.get();
  // The canvas may be sized after the view is here (a turned phone): the view follows.
  const [size, setSize] = useState([own.width, own.height]);
  const view = useShown(own, (on, drawn) => {
    if (own.width !== size[0] || own.height !== size[1]) setSize([own.width, own.height]);
    // The phone counts in its own points: one of the canvas's is one of the screen's.
    on.scale(1 / dpr, 1 / dpr);
    if (under) {
      on.save();
      on.scale(own.width / under.width(), own.height / under.height());
      on.drawImageOptions(under, 0, 0, FilterMode.Linear, MipmapMode.None);
      on.restore();
    }
    if (drawn) on.drawPicture(drawn);
  });
  const wide = size[0] / dpr, high = size[1] / dpr;
  return (
    <View pointerEvents="none" style={[{ width: w, height: h, overflow: "hidden" }, style]}>
      <SkiaPictureView ref={view} style={{ position: "absolute", left: 0, top: 0, width: wide, height: high, transformOrigin: "0 0", transform: [{ scaleX: w / wide }, { scaleY: h / high }] }} />
    </View>
  );
}

/**
 * A canvas that moves over a picture that stands still, for what lies under everything else and covers all of its box.
 * Both are one surface of the phone's own, laid under the app's: a new picture then costs the rest of the app nothing
 * (two see-through views of this size are drawn into the app's window again each time: a quarter of the pictures a second
 * on the test phone).
 */
export function SurfaceView({ canvas, under, w, h }: { canvas: HTMLCanvasElement; under: SkImage | null; w: number; h: number }) {
  const own = canvas as unknown as PhoneCanvas;
  const view = useShown(own, (on, drawn) => {
    if (under) {
      on.save();
      on.scale(w / under.width(), h / under.height());
      on.drawImageOptions(under, 0, 0, FilterMode.Linear, MipmapMode.None);
      on.restore();
    }
    if (!drawn) return;
    // A sheet of its own, as the website's second canvas: lights that add up do so among themselves.
    on.saveLayer();
    on.scale(w / own.width, h / own.height);
    on.drawPicture(drawn);
    on.restore();
  });
  return <SkiaPictureView ref={view} opaque style={{ position: "absolute", left: 0, top: 0, width: w, height: h }} />;
}

/** The view that gets a picture made by `draw` each time something was drawn on this canvas; `drawn` is null when it is empty. */
function useShown(own: PhoneCanvas, draw: (on: SkCanvas, drawn: SkPicture | null) => void) {
  const view = useRef<SkiaPictureView>(null), how = useRef(draw);
  useLayoutEffect(() => {
    how.current = draw;
  });
  useLayoutEffect(() => {
    const recorder = Skia.PictureRecorder();
    let empty = false;
    const show = () => {
      const id = view.current?.nativeId, drawn = own.picture();
      // Nothing there, as before: nothing to do.
      if (id === undefined || (!drawn && empty)) return;
      empty = !drawn;
      how.current(recorder.beginRecording(), drawn);
      const picture = recorder.finishRecordingAsPicture();
      views().setJsiProperty(id, "picture", picture);
      picture.dispose();
    };
    own.shown = show;
    show();
    return () => {
      if (own.shown === show) own.shown = null;
      recorder.dispose();
    };
  }, [own]);
  return view;
}

export interface Canvas2DProps {
  /**
   * Draws one picture on an empty canvas, in points of the layout: `t` seconds since it began, `dt` since the last one.
   * `false`: it is over, there will be no more pictures.
   */
  draw: (ctx: CanvasRenderingContext2D, t: number, dt: number, w: number, h: number) => void | false;
  /** Pictures a second at most. */
  fps?: number;
  /** How many points for each point of the layout; two are what the website's drawings have. */
  points?: number;
  /** Stands still when false: the last picture stays. */
  playing?: boolean;
  /** With "reduce motion" there is one picture: that of this second. */
  moment?: number;
  style?: StyleProp<ViewStyle>;
}
/** Draws `draw` again and again, on one canvas as large as its box. It never takes a touch. */
export function Canvas2D({ draw, fps = 60, points = 2, playing = true, moment = 0, style }: Canvas2DProps) {
  const [box, setBox] = useState<{ w: number; h: number } | null>(null);
  return (
    <View pointerEvents="none" style={[StyleSheet.absoluteFill, style]} onLayout={({ nativeEvent: { layout } }) => setBox((b) => (b?.w === layout.width && b.h === layout.height ? b : { w: layout.width, h: layout.height }))}>
      {box && box.w > 0 && box.h > 0 && <Drawn key={`${box.w}/${box.h}`} {...box} {...{ draw, fps, points, playing, moment }} />}
    </View>
  );
}
function Drawn({ w, h, draw, fps, points, playing, moment }: { w: number; h: number } & Required<Omit<Canvas2DProps, "style">>) {
  const k = Math.min(points, PixelRatio.get());
  const [canvas] = useState(() => Object.assign(document.createElement("canvas"), { width: Math.round(w * k), height: Math.round(h * k) }));
  const drawing = useRef(draw), clock = useRef({ t: 0, over: false });
  useLayoutEffect(() => {
    drawing.current = draw;
  });
  useEffect(() => {
    const ctx = canvas.getContext("2d")!, calm = window.matchMedia("(prefers-reduced-motion: reduce)"), c = clock.current;
    const picture = (dt: number) => {
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      ctx.setTransform(k, 0, 0, k, 0, 0);
      if (drawing.current(ctx, c.t, dt, w, h) === false) c.over = true;
    };
    let playingNow: ReturnType<typeof play> | null = null;
    const stop = () => {
      playingNow?.stop();
      playingNow = null;
    };
    const begin = () => {
      stop();
      if (calm.matches) {
        c.t = moment;
        return picture(0);
      }
      if (!playing || c.over) return;
      let last = 0;
      playingNow = play((now) => {
        const dt = last ? Math.min((now - last) / 1000, 0.05) : 0;
        last = now;
        c.t += dt;
        picture(dt);
        if (c.over) stop();
      }, fps);
    };
    begin();
    calm.addEventListener("change", begin);
    return () => {
      stop();
      calm.removeEventListener("change", begin);
    };
  }, [canvas, fps, h, k, moment, playing, w]);
  useEffect(() => () => (canvas as unknown as PhoneCanvas).free(), [canvas]);
  return <CanvasView canvas={canvas} w={w} h={h} />;
}
