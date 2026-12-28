// A pen like the browser's canvas has, for the thread that draws: the worlds' lines (dress/) are the website's own
// drawings, and with this they read the same here. Everything that costs something to make (paints, colours, dashes) is
// made once and kept.
import { BlendMode, ClipOp, PaintStyle, Skia, StrokeCap, StrokeJoin, TileMode, type SkCanvas, type SkColor, type SkPathEffect, type SkPicture, type SkShader } from "@shopify/react-native-skia";

export interface Pen {
  c: SkCanvas;
  fillStyle: string;
  strokeStyle: string;
  lineWidth: number;
  globalAlpha: number;
  round: boolean;
  /** "2,6": how long the dashes and the gaps are; "" is a whole line. */
  dash: string;
  dashAt: number;
  begin: () => void;
  move: (x: number, y: number) => void;
  line: (x: number, y: number) => void;
  quad: (cx: number, cy: number, x: number, y: number) => void;
  cubic: (ax: number, ay: number, bx: number, by: number, x: number, y: number) => void;
  /** A part of a circle, from one angle to another. */
  arc: (x: number, y: number, r: number, from: number, to: number) => void;
  /** A whole circle, or an ellipse turned by `turn`. */
  oval: (x: number, y: number, rx: number, ry: number, turn: number) => void;
  close: () => void;
  fill: () => void;
  /** The path stays: it can be drawn again, wider or thinner. */
  stroke: () => void;
  disc: (x: number, y: number, r: number, color: string) => void;
  rect: (x: number, y: number, w: number, h: number) => void;
  /** A rounded box. */
  pill: (x: number, y: number, w: number, h: number, r: number, color: string) => void;
  /** A round light: its colour in the middle (up to `from`), nothing at the edge. */
  glow: (x: number, y: number, from: number, r: number, color: string) => void;
  /** Something that never changes, drawn once in its own size and then only placed. */
  still: (key: string, x: number, y: number, scale: number, turn: number, alpha: number, draw: (pen: Pen) => void) => void;
  color: (color: string) => SkColor;
  /** A strip from clear to nothing at the top: what goes under the bar fades there. */
  fadeTop: (w: number, from: number, to: number) => void;
  free: () => void;
}

/** Made and used on the drawing thread only. */
export function makePen(): Pen {
  "worklet";
  const fills = Skia.Paint(), lines = Skia.Paint(), layer = Skia.Paint(), wipe = Skia.Paint();
  for (const p of [fills, lines, wipe]) p.setAntiAlias(true);
  lines.setStyle(PaintStyle.Stroke);
  wipe.setBlendMode(BlendMode.DstOut);
  const colors: Record<string, SkColor> = {}, dashes: Record<string, SkPathEffect> = {}, stills: Record<string, SkPicture> = {}, lights: Record<string, SkShader> = {};
  let stillCount = 0, wiped = "";
  const builder = Skia.PathBuilder.Make();
  let phased: SkPathEffect | null = null;
  const colorOf = (color: string) => (colors[color] ??= Skia.Color(color));
  const pen: Pen = {
    c: null as unknown as SkCanvas,
    fillStyle: "#000000",
    strokeStyle: "#000000",
    lineWidth: 1,
    globalAlpha: 1,
    round: false,
    dash: "",
    dashAt: 0,
    begin: () => void builder.reset(),
    move: (x, y) => void builder.moveTo(x, y),
    line: (x, y) => void builder.lineTo(x, y),
    quad: (cx, cy, x, y) => void builder.quadTo(cx, cy, x, y),
    cubic: (ax, ay, bx, by, x, y) => void builder.cubicTo(ax, ay, bx, by, x, y),
    arc: (x, y, r, from, to) => {
      builder.arcToOval({ x: x - r, y: y - r, width: r * 2, height: r * 2 }, (from * 180) / Math.PI, ((to - from) * 180) / Math.PI, true);
    },
    oval: (x, y, rx, ry, turn) => {
      if (rx === ry) return void builder.addCircle(x, y, rx);
      // Four curves: a turned ellipse has no call of its own.
      const cos = Math.cos(turn), sin = Math.sin(turn), k = 0.5523;
      const at = (u: number, v: number): [number, number] => [x + u * rx * cos - v * ry * sin, y + u * rx * sin + v * ry * cos];
      const [ax, ay] = at(1, 0);
      builder.moveTo(ax, ay);
      for (const [u1, v1, u2, v2, u3, v3] of [[1, k, k, 1, 0, 1], [-k, 1, -1, k, -1, 0], [-1, -k, -k, -1, 0, -1], [k, -1, 1, -k, 1, 0]]) {
        const [bx, by] = at(u1, v1), [cx, cy] = at(u2, v2), [dx, dy] = at(u3, v3);
        builder.cubicTo(bx, by, cx, cy, dx, dy);
      }
      builder.close();
    },
    close: () => void builder.close(),
    fill: () => {
      const color = colorOf(pen.fillStyle);
      fills.setColor(color);
      if (pen.globalAlpha < 1) fills.setAlphaf(color[3] * pen.globalAlpha);
      const path = builder.build();
      pen.c.drawPath(path, fills);
      path.dispose();
    },
    stroke: () => {
      const color = colorOf(pen.strokeStyle);
      lines.setColor(color);
      if (pen.globalAlpha < 1) lines.setAlphaf(color[3] * pen.globalAlpha);
      lines.setStrokeWidth(pen.lineWidth);
      lines.setStrokeCap(pen.round ? StrokeCap.Round : StrokeCap.Butt);
      lines.setStrokeJoin(pen.round ? StrokeJoin.Round : StrokeJoin.Miter);
      if (pen.dash) {
        const parts = pen.dash.split(",").map(Number);
        if (pen.dashAt) {
          phased?.dispose();
          phased = Skia.PathEffect.MakeDash(parts, pen.dashAt);
          lines.setPathEffect(phased);
        } else lines.setPathEffect((dashes[pen.dash] ??= Skia.PathEffect.MakeDash(parts, 0)));
      } else lines.setPathEffect(null);
      const path = builder.build();
      pen.c.drawPath(path, lines);
      path.dispose();
    },
    disc: (x, y, r, color) => {
      if (r <= 0) return;
      const c = colorOf(color);
      fills.setColor(c);
      if (pen.globalAlpha < 1) fills.setAlphaf(c[3] * pen.globalAlpha);
      pen.c.drawCircle(x, y, r, fills);
    },
    rect: (x, y, w, h) => {
      const c = colorOf(pen.fillStyle);
      fills.setColor(c);
      if (pen.globalAlpha < 1) fills.setAlphaf(c[3] * pen.globalAlpha);
      pen.c.drawRect({ x, y, width: w, height: h }, fills);
    },
    pill: (x, y, w, h, r, color) => {
      const c = colorOf(color);
      fills.setColor(c);
      if (pen.globalAlpha < 1) fills.setAlphaf(c[3] * pen.globalAlpha);
      pen.c.drawRRect({ rect: { x, y, width: w, height: h }, rx: r, ry: r }, fills);
    },
    glow: (x, y, from, r, color) => {
      // One light of the size 100 for all of them; each is only placed and scaled.
      const start = Math.round((from / r) * 20) / 20, key = `${color}|${start}`;
      const shader = (lights[key] ??= Skia.Shader.MakeRadialGradient({ x: 0, y: 0 }, 100, [colorOf(color), Float32Array.of(colorOf(color)[0], colorOf(color)[1], colorOf(color)[2], 0)], [start, 1], TileMode.Clamp));
      fills.setColor(colorOf("#ffffff"));
      fills.setAlphaf(pen.globalAlpha);
      fills.setShader(shader);
      pen.c.save();
      pen.c.translate(x, y);
      pen.c.scale(r / 100, r / 100);
      pen.c.drawCircle(0, 0, 100, fills);
      pen.c.restore();
      fills.setShader(null);
    },
    still: (key, x, y, scale, turn, alpha, draw) => {
      let picture = stills[key];
      if (!picture) {
        // Sizes that are never used again are not kept for ever.
        if (++stillCount > 60) {
          for (const k of Object.keys(stills)) {
            stills[k].dispose();
            delete stills[k];
          }
          stillCount = 1;
        }
        const was = { c: pen.c, fillStyle: pen.fillStyle, strokeStyle: pen.strokeStyle, lineWidth: pen.lineWidth, globalAlpha: pen.globalAlpha, round: pen.round, dash: pen.dash, dashAt: pen.dashAt };
        const recorder = Skia.PictureRecorder();
        pen.c = recorder.beginRecording(Skia.XYWHRect(-1000, -1000, 2000, 2000));
        pen.globalAlpha = 1;
        pen.dash = "";
        pen.dashAt = 0;
        draw(pen);
        picture = stills[key] = recorder.finishRecordingAsPicture();
        recorder.dispose();
        Object.assign(pen, was);
      }
      pen.c.save();
      pen.c.translate(x, y);
      if (turn) pen.c.rotate((turn * 180) / Math.PI, 0, 0);
      if (scale !== 1) pen.c.scale(scale, scale);
      if (alpha < 1) {
        layer.setAlphaf(alpha);
        pen.c.saveLayer(layer);
      }
      pen.c.drawPicture(picture);
      if (alpha < 1) pen.c.restore();
      pen.c.restore();
    },
    color: colorOf,
    fadeTop: (w, from, to) => {
      const key = `${from}|${to}`;
      if (wiped !== key) {
        wiped = key;
        wipe.setShader(Skia.Shader.MakeLinearGradient({ x: 0, y: from }, { x: 0, y: to }, [Skia.Color("#000000"), Skia.Color("rgba(0,0,0,0)")], [0, 1], TileMode.Clamp));
      }
      pen.c.drawRect({ x: 0, y: 0, width: w, height: to }, wipe);
    },
    free: () => {
      for (const kept of [colors, dashes, stills, lights] as unknown as Record<string, { dispose?: () => void }>[])
        for (const k of Object.keys(kept)) {
          kept[k].dispose?.();
          delete kept[k];
        }
      phased?.dispose();
      for (const p of [fills, lines, layer, wipe, builder]) p.dispose();
    },
  };
  return pen;
}

/** Cuts what follows to a circle, until the canvas is restored. */
export function clipDisc(c: SkCanvas, x: number, y: number, r: number) {
  "worklet";
  const path = Skia.Path.Circle(x, y, Math.max(0, r));
  c.clipPath(path, ClipOp.Intersect, true);
  path.dispose();
}
