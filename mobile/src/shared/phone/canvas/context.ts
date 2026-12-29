// `canvas.getContext("2d")` for the phone: the website's drawings (its scenes, its confetti, the menu's effects) call it as
// they call the browser's, and it draws with Skia. What is drawn is written down as one Skia picture, which the graphics
// card paints on another thread; here only the writing down takes time, so everything in this file is made for that:
// a colour, a paint or a box is made once and used again, and a paint is told only what has changed.
import { BlendMode, ClipOp, FillType, FilterMode, MipmapMode, PaintStyle, Skia, StrokeCap, StrokeJoin, TileMode, type SkCanvas, type SkImage, type SkImageFilter, type SkPaint, type SkPath, type SkPathEffect, type SkShader } from "@shopify/react-native-skia";
import { BLACK, inkOf, whole, type Ink } from "./color";
import { BOX, CIRCLE, LINE, MANY, NONE, OVAL, Pen, type PhonePath } from "./path";
import { fontOf, lineUnder, PLAIN, widthOf, wordsOf, type Font } from "./text";

/** What has a picture in it that can be drawn: a canvas, an image, a bitmap. */
export interface Pictured {
  /** Its picture now, or null when it has none (yet). */
  skia: () => SkImage | null;
}
/** Where a drawing goes: element.ts. */
export interface Sheet {
  width: number;
  height: number;
  /** Opens it for drawing over what is there already. */
  open: () => SkCanvas;
  /** Empty again. */
  wipe: () => void;
  /** The whole of it is this picture. */
  put: (image: SkImage) => void;
  skia: () => SkImage | null;
}

const MODES: Record<string, BlendMode> = {
  "source-over": BlendMode.SrcOver, "source-in": BlendMode.SrcIn, "source-out": BlendMode.SrcOut, "source-atop": BlendMode.SrcATop,
  "destination-over": BlendMode.DstOver, "destination-in": BlendMode.DstIn, "destination-out": BlendMode.DstOut, "destination-atop": BlendMode.DstATop,
  lighter: BlendMode.Plus, copy: BlendMode.Src, xor: BlendMode.Xor, multiply: BlendMode.Multiply, screen: BlendMode.Screen, overlay: BlendMode.Overlay,
  darken: BlendMode.Darken, lighten: BlendMode.Lighten, "color-dodge": BlendMode.ColorDodge, "color-burn": BlendMode.ColorBurn, "hard-light": BlendMode.HardLight,
  "soft-light": BlendMode.SoftLight, difference: BlendMode.Difference, exclusion: BlendMode.Exclusion, hue: BlendMode.Hue, saturation: BlendMode.Saturation, color: BlendMode.Color, luminosity: BlendMode.Luminosity,
};
/** These change the whole canvas, also where nothing is drawn: they are drawn on a sheet of their own first. */
const WIDE = new Set<BlendMode>([BlendMode.SrcIn, BlendMode.SrcOut, BlendMode.DstIn, BlendMode.DstATop, BlendMode.Src]);
const CAPS: Record<string, StrokeCap> = { butt: StrokeCap.Butt, round: StrokeCap.Round, square: StrokeCap.Square };
const JOINS: Record<string, StrokeJoin> = { miter: StrokeJoin.Miter, round: StrokeJoin.Round, bevel: StrokeJoin.Bevel };
const DEGREES = 180 / Math.PI;

/* ── Colours that run into each other ── */
export class PhoneGradient {
  private stops: { at: number; ink: Ink }[] = [];
  private made: SkShader | null = null;
  /** `r0` below 0: along a line from x0, y0 to x1, y1; else between two circles. */
  constructor(private x0: number, private y0: number, private r0: number, private x1: number, private y1: number, private r1: number) {}
  addColorStop(at: number, color: string) {
    const ink = inkOf(color);
    if (!ink) throw new SyntaxError(`"${color}" is no colour.`);
    this.stops.push({ at, ink });
    this.free();
  }
  shader(): SkShader | null {
    if (this.made || !this.stops.length) return this.made;
    const all = [...this.stops].sort((a, b) => a.at - b.at), colors = all.map((s) => whole(s.ink)), at = all.map((s) => s.at);
    if (colors.length === 1) {
      colors.push(colors[0]);
      at.push(1);
    }
    const { x0, y0, r0, x1, y1, r1 } = this, from = { x: x0, y: y0 }, to = { x: x1, y: y1 };
    // Along a line of no length nothing is painted.
    if (r0 < 0) this.made = x0 === x1 && y0 === y1 ? null : Skia.Shader.MakeLinearGradient(from, to, colors, at, TileMode.Clamp);
    else if (r0 === 0 && x0 === x1 && y0 === y1) this.made = Skia.Shader.MakeRadialGradient(to, r1, colors, at, TileMode.Clamp);
    else this.made = Skia.Shader.MakeTwoPointConicalGradient(from, r0, to, r1, colors, at, TileMode.Clamp);
    return this.made;
  }
  free() {
    this.made?.dispose();
    this.made = null;
  }
}

/* ── What is set at one moment: `save` keeps it, `restore` brings it back ── */
let stamps = 0;
class State {
  fill: Ink | PhoneGradient = BLACK;
  stroke: Ink | PhoneGradient = BLACK;
  fillAs: string | PhoneGradient = "#000000";
  strokeAs: string | PhoneGradient = "#000000";
  alpha = 1;
  op: BlendMode = BlendMode.SrcOver;
  opAs = "source-over";
  width = 1;
  cap = "butt";
  join = "miter";
  miter = 10;
  dash: number[] = [];
  dashAt = 0;
  shade: Ink = inkOf("transparent")!;
  shadeAs = "transparent";
  blur = 0;
  shadeX = 0;
  shadeY = 0;
  filter = "none";
  smooth = true;
  fine: ImageSmoothingQuality = "low";
  font: Font = PLAIN;
  fontAs = "10px sans-serif";
  align: CanvasTextAlign = "start";
  baseline: CanvasTextBaseline = "alphabetic";
  direction: CanvasDirection = "inherit";
  spacing = "0px";
  // The transform, and a number that changes with it.
  a = 1;
  b = 0;
  c = 0;
  d = 1;
  e = 0;
  f = 0;
  stamp = 0;
  /** What this level cut away, in the canvas's own points; null: nothing. */
  clips: readonly SkPath[] | null = null;
  copy(o: State) {
    this.fill = o.fill;
    this.stroke = o.stroke;
    this.fillAs = o.fillAs;
    this.strokeAs = o.strokeAs;
    this.alpha = o.alpha;
    this.op = o.op;
    this.opAs = o.opAs;
    this.width = o.width;
    this.cap = o.cap;
    this.join = o.join;
    this.miter = o.miter;
    this.dash = o.dash;
    this.dashAt = o.dashAt;
    this.shade = o.shade;
    this.shadeAs = o.shadeAs;
    this.blur = o.blur;
    this.shadeX = o.shadeX;
    this.shadeY = o.shadeY;
    this.filter = o.filter;
    this.smooth = o.smooth;
    this.fine = o.fine;
    this.font = o.font;
    this.fontAs = o.fontAs;
    this.align = o.align;
    this.baseline = o.baseline;
    this.direction = o.direction;
    this.spacing = o.spacing;
    this.a = o.a;
    this.b = o.b;
    this.c = o.c;
    this.d = o.d;
    this.e = o.e;
    this.f = o.f;
    this.stamp = o.stamp;
    this.clips = null;
  }
}
const FRESH = new State();

/** A paint, and what it was told last. */
class Brush {
  readonly paint = Skia.Paint();
  ink: Ink | PhoneGradient | null = null;
  shaded = false;
  alpha = -1;
  op: BlendMode = BlendMode.SrcOver;
  effect: SkImageFilter | null = null;
  width = 1;
  cap = "butt";
  join = "miter";
  miter = 10;
  dash: SkPathEffect | null = null;
  constructor(style: PaintStyle) {
    this.paint.setAntiAlias(true);
    this.paint.setStyle(style);
    this.paint.setStrokeWidth(1);
    this.paint.setStrokeMiter(10);
    this.paint.setColor(BLACK.rgb);
  }
}

/* ── Things made once for all canvases: a box to say where something goes is read at once, so one is enough ── */
const R = Skia.XYWHRect(0, 0, 0, 0), S = Skia.XYWHRect(0, 0, 0, 0);
const boxAt = (x: number, y: number, w: number, h: number) => {
  if (w < 0) {
    x += w;
    w = -w;
  }
  if (h < 0) {
    y += h;
    h = -h;
  }
  R.setXYWH(x, y, w, h);
  return R;
};
const CLEAN = Skia.Paint();
CLEAN.setBlendMode(BlendMode.Clear);
const RAW = Skia.Paint();
RAW.setBlendMode(BlendMode.Src);
RAW.setAntiAlias(false);
const LAYER = Skia.Paint();

const filters = new Map<string, SkImageFilter | null>();
/** A shadow and `filter: blur(…)` as Skia's filter. They are counted in the canvas's points, whatever the transform. */
function filterOf(s: State): SkImageFilter | null {
  const shade = s.shade.a > 0 && (s.blur > 0 || s.shadeX !== 0 || s.shadeY !== 0), soft = s.filter === "none" ? 0 : Number(/blur\(([\d.]+)px\)/.exec(s.filter)?.[1] ?? 0);
  if (!shade && !soft) return null;
  const k = Math.sqrt(Math.abs(s.a * s.d - s.b * s.c)) || 1;
  const key = `${shade ? `${s.shadeAs}/${s.blur}/${s.shadeX}/${s.shadeY}` : ""}/${soft}/${k.toFixed(3)}`;
  let made = filters.get(key);
  if (made === undefined) {
    const blur = soft ? Skia.ImageFilter.MakeBlur(soft / k, soft / k, TileMode.Decal, null) : null;
    made = shade ? Skia.ImageFilter.MakeDropShadow(s.shadeX / k, s.shadeY / k, s.blur / 2 / k, s.blur / 2 / k, whole(s.shade), blur) : blur;
    if (filters.size > 60) filters.clear();
    filters.set(key, made);
  }
  return made;
}
const dashes = new Map<string, SkPathEffect>();
function dashOf(s: State): SkPathEffect | null {
  if (!s.dash.length) return null;
  const key = `${s.dash.join()}/${s.dashAt.toFixed(1)}`;
  let made = dashes.get(key);
  if (!made) {
    made = Skia.PathEffect.MakeDash(s.dash, s.dashAt);
    if (dashes.size > 120) dashes.clear();
    dashes.set(key, made);
  }
  return made;
}

/** `new ImageData(…)`: points as bytes, four for each. */
export class PhoneImageData {
  readonly data: Uint8ClampedArray;
  readonly width: number;
  readonly height: number;
  readonly colorSpace = "srgb";
  constructor(first: number | Uint8ClampedArray, second: number, third?: number) {
    if (typeof first === "number") {
      this.width = first;
      this.height = second;
      this.data = new Uint8ClampedArray(first * second * 4);
    } else {
      this.width = second;
      this.height = third ?? first.length / 4 / second;
      this.data = first;
    }
  }
}
const POINTS = { colorType: 4, alphaType: 3 } as const;

export class PhoneContext {
  /** Skia's canvas while something is being written down. */
  private on: SkCanvas | null = null;
  private pool: State[] = [new State()];
  private depth = 0;
  private s: State = this.pool[0];
  private pen = new Pen();
  private fillWith = new Brush(PaintStyle.Fill);
  private strokeWith = new Brush(PaintStyle.Stroke);
  private pictureWith = new Brush(PaintStyle.Fill);
  /** Gradients used since the last picture, and before it: those that did not come back are given up. */
  private used = new Set<PhoneGradient>();
  private before = new Set<PhoneGradient>();

  constructor(readonly canvas: HTMLCanvasElement, private sheet: Sheet) {}

  /* ── The sheet's side ── */
  /** The picture is finished: the next thing drawn opens a new one. */
  closed() {
    this.on = null;
    for (const g of this.before) if (!this.used.has(g)) g.free();
    const old = this.before;
    this.before = this.used;
    old.clear();
    this.used = old;
  }
  private open(): SkCanvas {
    const c = (this.on = this.sheet.open());
    // What is cut away and moved holds on: it is said again on the new picture, level by level.
    c.save();
    for (let i = 0; i <= this.depth; i++) {
      const s = this.pool[i];
      if (i) {
        const was = this.pool[i - 1], back = inverse(was.a, was.b, was.c, was.d, was.e, was.f);
        c.save();
        if (was.stamp && back) c.concat(back);
      }
      s.clips?.forEach((p) => c.clipPath(p, ClipOp.Intersect, true));
      if (s.stamp) this.toMatrix(c, s);
    }
    return c;
  }
  private toMatrix(c: SkCanvas, s: State) {
    if (s.b || s.c) return void c.concat([s.a, s.c, s.e, s.b, s.d, s.f, 0, 0, 1]);
    if (s.e || s.f) c.translate(s.e, s.f);
    if (s.a !== 1 || s.d !== 1) c.scale(s.a, s.d);
  }
  reset() {
    this.depth = 0;
    this.s = this.pool[0];
    this.s.copy(FRESH);
    this.pen.clear();
    this.sheet.wipe();
  }

  /* ── Settings ── */
  get fillStyle() {
    return this.s.fillAs as string;
  }
  set fillStyle(v: string) {
    const s = this.s;
    if (v === s.fillAs) return;
    const ink = typeof v === "string" ? inkOf(v) : (v as unknown as PhoneGradient);
    if (!ink) return;
    s.fill = ink;
    s.fillAs = v;
  }
  get strokeStyle() {
    return this.s.strokeAs as string;
  }
  set strokeStyle(v: string) {
    const s = this.s;
    if (v === s.strokeAs) return;
    const ink = typeof v === "string" ? inkOf(v) : (v as unknown as PhoneGradient);
    if (!ink) return;
    s.stroke = ink;
    s.strokeAs = v;
  }
  get globalAlpha() {
    return this.s.alpha;
  }
  set globalAlpha(v: number) {
    if (v >= 0 && v <= 1) this.s.alpha = v;
  }
  get globalCompositeOperation() {
    return this.s.opAs;
  }
  set globalCompositeOperation(v: string) {
    const op = MODES[v];
    if (op === undefined) return;
    this.s.op = op;
    this.s.opAs = v;
  }
  get lineWidth() {
    return this.s.width;
  }
  set lineWidth(v: number) {
    if (v > 0 && v < Infinity) this.s.width = v;
  }
  get lineCap() {
    return this.s.cap;
  }
  set lineCap(v: string) {
    if (v in CAPS) this.s.cap = v;
  }
  get lineJoin() {
    return this.s.join;
  }
  set lineJoin(v: string) {
    if (v in JOINS) this.s.join = v;
  }
  get miterLimit() {
    return this.s.miter;
  }
  set miterLimit(v: number) {
    if (v > 0) this.s.miter = v;
  }
  setLineDash(dash: number[]) {
    this.s.dash = dash.length % 2 ? [...dash, ...dash] : dash.slice();
  }
  getLineDash() {
    return this.s.dash.slice();
  }
  get lineDashOffset() {
    return this.s.dashAt;
  }
  set lineDashOffset(v: number) {
    this.s.dashAt = v;
  }
  get shadowColor() {
    return this.s.shadeAs;
  }
  set shadowColor(v: string) {
    const ink = inkOf(v);
    if (!ink) return;
    this.s.shade = ink;
    this.s.shadeAs = v;
  }
  get shadowBlur() {
    return this.s.blur;
  }
  set shadowBlur(v: number) {
    if (v >= 0) this.s.blur = v;
  }
  get shadowOffsetX() {
    return this.s.shadeX;
  }
  set shadowOffsetX(v: number) {
    this.s.shadeX = v;
  }
  get shadowOffsetY() {
    return this.s.shadeY;
  }
  set shadowOffsetY(v: number) {
    this.s.shadeY = v;
  }
  get filter() {
    return this.s.filter;
  }
  set filter(v: string) {
    this.s.filter = v;
  }
  get imageSmoothingEnabled() {
    return this.s.smooth;
  }
  set imageSmoothingEnabled(v: boolean) {
    this.s.smooth = v;
  }
  get imageSmoothingQuality() {
    return this.s.fine;
  }
  set imageSmoothingQuality(v: ImageSmoothingQuality) {
    this.s.fine = v;
  }
  get font() {
    return this.s.fontAs;
  }
  set font(v: string) {
    const font = fontOf(v);
    if (!font) return;
    this.s.font = font;
    this.s.fontAs = v;
  }
  get textAlign() {
    return this.s.align;
  }
  set textAlign(v: CanvasTextAlign) {
    this.s.align = v;
  }
  get textBaseline() {
    return this.s.baseline;
  }
  set textBaseline(v: CanvasTextBaseline) {
    this.s.baseline = v;
  }
  get direction() {
    return this.s.direction;
  }
  set direction(v: CanvasDirection) {
    this.s.direction = v;
  }
  get letterSpacing() {
    return this.s.spacing;
  }
  set letterSpacing(v: string) {
    this.s.spacing = v;
  }

  /* ── The transform ── */
  /** Before it changes: a path that was begun keeps the places it has. */
  private moving() {
    const { pen, s } = this;
    if (pen.kind !== NONE && pen.under === s.stamp) pen.m = [s.a, s.b, s.c, s.d, s.e, s.f];
  }
  /** Brings a path that was begun under another transform to the one of now. */
  private rebase() {
    const { pen, s } = this, back = inverse(s.a, s.b, s.c, s.d, s.e, s.f), [a, b, c, d, e, f] = pen.m;
    if (back) pen.transform(times(back, [a, c, e, b, d, f, 0, 0, 1]));
    pen.under = s.stamp;
  }
  save() {
    const was = this.s;
    this.s = this.pool[++this.depth] ??= new State();
    this.s.copy(was);
    this.on?.save();
  }
  restore() {
    if (!this.depth) return;
    this.moving();
    this.s = this.pool[--this.depth];
    this.on?.restore();
  }
  translate(x: number, y: number) {
    this.moving();
    const s = this.s;
    s.e += s.a * x + s.c * y;
    s.f += s.b * x + s.d * y;
    s.stamp = ++stamps;
    this.on?.translate(x, y);
  }
  scale(x: number, y: number) {
    this.moving();
    const s = this.s;
    s.a *= x;
    s.b *= x;
    s.c *= y;
    s.d *= y;
    s.stamp = ++stamps;
    this.on?.scale(x, y);
  }
  rotate(turn: number) {
    if (!turn) return;
    this.moving();
    const s = this.s, cos = Math.cos(turn), sin = Math.sin(turn), { a, b, c, d } = s;
    s.a = a * cos + c * sin;
    s.b = b * cos + d * sin;
    s.c = c * cos - a * sin;
    s.d = d * cos - b * sin;
    s.stamp = ++stamps;
    this.on?.rotate(turn * DEGREES, 0, 0);
  }
  transform(a: number, b: number, c: number, d: number, e: number, f: number) {
    const s = this.s;
    this.setTransform(s.a * a + s.c * b, s.b * a + s.d * b, s.a * c + s.c * d, s.b * c + s.d * d, s.a * e + s.c * f + s.e, s.b * e + s.d * f + s.f);
  }
  setTransform(a: number | { a: number; b: number; c: number; d: number; e: number; f: number } = 1, b = 0, c = 0, d = 1, e = 0, f = 0) {
    if (typeof a === "object") return void this.setTransform(a.a, a.b, a.c, a.d, a.e, a.f);
    this.moving();
    const s = this.s, on = this.on;
    if (on) {
      if (!this.depth && !s.clips) {
        // On the ground floor it is said anew, with nothing lost in counting.
        on.restore();
        on.save();
      } else {
        const back = inverse(s.a, s.b, s.c, s.d, s.e, s.f);
        if (back) on.concat(back);
      }
    }
    s.a = a;
    s.b = b;
    s.c = c;
    s.d = d;
    s.e = e;
    s.f = f;
    s.stamp = ++stamps;
    if (on) this.toMatrix(on, s);
  }
  resetTransform() {
    this.setTransform(1, 0, 0, 1, 0, 0);
  }
  getTransform() {
    const { a, b, c, d, e, f } = this.s;
    return { a, b, c, d, e, f };
  }

  /* ── Paths ── */
  /** The pen, at the transform of now. */
  private get at(): Pen {
    const pen = this.pen;
    if (pen.kind === NONE) pen.under = this.s.stamp;
    else if (pen.under !== this.s.stamp) this.rebase();
    return pen;
  }
  beginPath() {
    this.pen.clear();
  }
  closePath() {
    this.at.close();
  }
  moveTo(x: number, y: number) {
    this.at.moveTo(x, y);
  }
  lineTo(x: number, y: number) {
    this.at.lineTo(x, y);
  }
  quadraticCurveTo(cx: number, cy: number, x: number, y: number) {
    this.at.quadTo(cx, cy, x, y);
  }
  bezierCurveTo(ax: number, ay: number, bx: number, by: number, x: number, y: number) {
    this.at.cubicTo(ax, ay, bx, by, x, y);
  }
  arc(x: number, y: number, r: number, start: number, end: number, back = false) {
    this.at.ellipse(x, y, r, r, 0, start, end, back);
  }
  arcTo(x1: number, y1: number, x2: number, y2: number, r: number) {
    this.at.arcTo(x1, y1, x2, y2, r);
  }
  ellipse(x: number, y: number, rx: number, ry: number, turn: number, start: number, end: number, back = false) {
    this.at.ellipse(x, y, rx, ry, turn, start, end, back);
  }
  rect(x: number, y: number, w: number, h: number) {
    this.at.rect(x, y, w, h);
  }
  roundRect(x: number, y: number, w: number, h: number, radii?: number | number[]) {
    this.at.roundRect(x, y, w, h, radii);
  }

  /* ── Paint ── */
  /** The paint as everything is set now; null when nothing would be seen. */
  private ready(brush: Brush, ink: Ink | PhoneGradient): SkPaint | null {
    const s = this.s, { paint } = brush;
    // With nothing of it there, only the modes that change the whole canvas have something to do.
    const solid = !(ink instanceof PhoneGradient), alpha = solid ? s.alpha * ink.a : s.alpha;
    if (alpha <= 0 && !WIDE.has(s.op)) return null;
    if (solid) {
      if (brush.ink !== ink) {
        if (brush.shaded) {
          paint.setShader(null);
          paint.setDither(false);
          brush.shaded = false;
        }
        paint.setColor(ink.rgb);
        paint.setAlphaf(alpha);
        brush.ink = ink;
        brush.alpha = alpha;
      }
    } else {
      const shader = ink.shader();
      if (!shader) return null;
      this.used.add(ink);
      // The dark skies are so even that their steps would be seen: a gradient is dithered.
      if (!brush.shaded) paint.setDither(true);
      paint.setShader(shader);
      brush.shaded = true;
      brush.ink = ink;
    }
    if (brush.alpha !== alpha) {
      paint.setAlphaf(alpha);
      brush.alpha = alpha;
    }
    const op = WIDE.has(s.op) ? BlendMode.SrcOver : s.op;
    if (brush.op !== op) paint.setBlendMode((brush.op = op));
    const effect = s.blur || s.shadeX || s.shadeY || s.filter !== "none" ? filterOf(s) : null;
    if (brush.effect !== effect) paint.setImageFilter((brush.effect = effect));
    return paint;
  }
  private readyLine(): SkPaint | null {
    const s = this.s, brush = this.strokeWith, paint = this.ready(brush, s.stroke);
    if (!paint) return null;
    if (brush.width !== s.width) paint.setStrokeWidth((brush.width = s.width));
    if (brush.cap !== s.cap) paint.setStrokeCap(CAPS[(brush.cap = s.cap)]);
    if (brush.join !== s.join) paint.setStrokeJoin(JOINS[(brush.join = s.join)]);
    if (brush.miter !== s.miter) paint.setStrokeMiter((brush.miter = s.miter));
    const dash = s.dash.length ? dashOf(s) : null;
    if (brush.dash !== dash) paint.setPathEffect((brush.dash = dash));
    return paint;
  }
  /** Skia's canvas for the next thing; with a mode that changes the whole canvas, a sheet over it that `done` lays down. */
  private begin(): SkCanvas {
    const c = this.on ?? this.open();
    if (WIDE.has(this.s.op)) {
      LAYER.setBlendMode(this.s.op);
      c.saveLayer(LAYER);
    }
    return c;
  }
  private done(c: SkCanvas) {
    if (WIDE.has(this.s.op)) c.restore();
  }
  private paintPen(pen: Pen, paint: SkPaint, rule: FillType) {
    const c = this.begin();
    if (pen.kind === CIRCLE) c.drawCircle(pen.a, pen.b, pen.c, paint);
    else if (pen.kind === LINE) c.drawLine(pen.a, pen.b, pen.c, pen.d, paint);
    else if (pen.kind === BOX) c.drawRect(boxAt(pen.a, pen.b, pen.c, pen.d), paint);
    else if (pen.kind === OVAL) c.drawOval(boxAt(pen.a - pen.c, pen.b - pen.d, pen.c * 2, pen.d * 2), paint);
    else c.drawPath(pen.path(rule), paint);
    this.done(c);
  }
  fill(first?: PhonePath | CanvasFillRule, second?: CanvasFillRule) {
    const own = !first || typeof first === "string", pen = own ? this.at : first.pen, rule = own ? first : second;
    if (pen.kind < CIRCLE) return;
    const paint = this.ready(this.fillWith, this.s.fill);
    if (paint) this.paintPen(pen, paint, rule === "evenodd" ? FillType.EvenOdd : FillType.Winding);
  }
  stroke(path?: PhonePath) {
    const pen = path ? path.pen : this.at;
    if (pen.kind < LINE) return;
    const paint = this.readyLine();
    if (paint) this.paintPen(pen, paint, FillType.Winding);
  }
  clip(first?: PhonePath | CanvasFillRule, second?: CanvasFillRule) {
    const own = !first || typeof first === "string", pen = own ? this.at : first.pen, rule = (own ? first : second) === "evenodd" ? FillType.EvenOdd : FillType.Winding;
    const s = this.s, c = this.on ?? this.open(), path = pen.kind === NONE ? Skia.Path.Make() : pen.path(rule);
    c.clipPath(path, ClipOp.Intersect, true);
    const own_ = Skia.PathBuilder.Make().addPath(path).setFillType(rule);
    if (s.stamp) own_.transform([s.a, s.c, s.e, s.b, s.d, s.f, 0, 0, 1]);
    s.clips = [...(s.clips ?? []), own_.detach()];
    own_.dispose();
  }
  fillRect(x: number, y: number, w: number, h: number) {
    const paint = this.ready(this.fillWith, this.s.fill);
    if (!paint) return;
    const c = this.begin();
    c.drawRect(boxAt(x, y, w, h), paint);
    this.done(c);
  }
  strokeRect(x: number, y: number, w: number, h: number) {
    const paint = this.readyLine();
    if (!paint) return;
    const c = this.begin();
    c.drawRect(boxAt(x, y, w, h), paint);
    this.done(c);
  }
  clearRect(x: number, y: number, w: number, h: number) {
    const s = this.s, { width, height } = this.sheet;
    if (!this.depth && !s.clips && !s.b && !s.c) {
      const left = s.a * x + s.e, top = s.d * y + s.f;
      // All of it: what was drawn until now need not be drawn at all.
      if (left <= 0.01 && top <= 0.01 && left + s.a * w >= width - 0.01 && top + s.d * h >= height - 0.01) return void this.sheet.wipe();
    }
    (this.on ?? this.open()).drawRect(boxAt(x, y, w, h), CLEAN);
  }

  /* ── Pictures ── */
  drawImage(from: unknown, ...at: number[]) {
    const image = (from as Pictured | null)?.skia?.();
    if (!image) return;
    const s = this.s, wide = image.width(), high = image.height();
    let sx = 0, sy = 0, sw = wide, sh = high, x = at[0], y = at[1], w = wide, h = high;
    if (at.length === 4) {
      w = at[2];
      h = at[3];
    } else if (at.length >= 8) {
      [sx, sy, sw, sh, x, y, w, h] = at;
      // What lies outside the picture is not drawn, and the rest stays in its place.
      if (sx < 0 || sy < 0 || sx + sw > wide || sy + sh > high) {
        const kx = w / sw, ky = h / sh, left = Math.max(0, sx), top = Math.max(0, sy), right = Math.min(wide, sx + sw), foot = Math.min(high, sy + sh);
        if (right <= left || foot <= top) return;
        x += (left - sx) * kx;
        y += (top - sy) * ky;
        w = (right - left) * kx;
        h = (foot - top) * ky;
        sx = left;
        sy = top;
        sw = right - left;
        sh = foot - top;
      }
    }
    if (!w || !h) return;
    const paint = this.ready(this.pictureWith, BLACK);
    if (!paint) return;
    const c = this.begin();
    S.setXYWH(sx, sy, sw, sh);
    c.drawImageRectOptions(image, S, boxAt(x, y, w, h), s.smooth ? FilterMode.Linear : FilterMode.Nearest, s.smooth && s.fine !== "low" ? MipmapMode.Linear : MipmapMode.None, paint);
    this.done(c);
  }
  createImageData(w: number | PhoneImageData, h = 1) {
    return typeof w === "number" ? new PhoneImageData(Math.abs(Math.round(w)), Math.abs(Math.round(h))) : new PhoneImageData(w.width, w.height);
  }
  getImageData(x: number, y: number, w: number, h: number) {
    const image = this.sheet.skia();
    const bytes = image?.readPixels(x, y, { ...POINTS, width: w, height: h });
    return bytes ? new PhoneImageData(new Uint8ClampedArray(bytes.buffer as ArrayBuffer, bytes.byteOffset, bytes.length), w, h) : new PhoneImageData(w, h);
  }
  putImageData(image: PhoneImageData, x: number, y: number) {
    const { width: w, height: h, data } = image, bytes = Skia.Data.fromBytes(new Uint8Array(data.buffer as ArrayBuffer, data.byteOffset, data.length));
    const made = Skia.Image.MakeImage({ ...POINTS, width: w, height: h }, bytes, w * 4);
    bytes.dispose();
    if (!made) return;
    if (!x && !y && w === this.sheet.width && h === this.sheet.height) return this.sheet.put(made);
    // Neither moved nor cut nor mixed: the points are simply there.
    const c = this.on ?? this.open(), s = this.s, back = inverse(s.a, s.b, s.c, s.d, s.e, s.f);
    c.save();
    if (back) c.concat(back);
    c.drawImage(made, x, y, RAW);
    c.restore();
    made.dispose();
  }

  /* ── Colours ── */
  createLinearGradient(x0: number, y0: number, x1: number, y1: number) {
    return new PhoneGradient(x0, y0, -1, x1, y1, 0);
  }
  createRadialGradient(x0: number, y0: number, r0: number, x1: number, y1: number, r1: number) {
    return new PhoneGradient(x0, y0, Math.max(0, r0), x1, y1, Math.max(0, r1));
  }

  /* ── Words ── */
  private get rtl() {
    const { direction } = this.s;
    return direction === "inherit" ? document.documentElement.dir === "rtl" : direction === "rtl";
  }
  measureText(text: string) {
    const { font, spacing } = this.s, width = widthOf(text, font, this.rtl, parseFloat(spacing) || 0);
    return { width, actualBoundingBoxLeft: 0, actualBoundingBoxRight: width, fontBoundingBoxAscent: font.size, fontBoundingBoxDescent: font.size * 0.25, actualBoundingBoxAscent: font.size * 0.75, actualBoundingBoxDescent: font.size * 0.2 };
  }
  private write(text: string, x: number, y: number, paint: SkPaint | null, most?: number) {
    if (!paint || !text) return;
    const { font, align, baseline, spacing } = this.s, { rtl } = this, gap = parseFloat(spacing) || 0;
    const wide = widthOf(text, font, rtl, gap), { words, line } = wordsOf(text, font, rtl, gap, paint);
    const right = align === "right" || (align === "start" ? rtl : align === "end" && !rtl);
    const squeeze = most !== undefined && wide > most ? most / wide : 1, room = wide * squeeze;
    const c = this.begin(), left = x - (align === "center" ? room / 2 : right ? room : 0), top = y + lineUnder(baseline, font.size) - line;
    if (squeeze < 1) {
      c.save();
      c.translate(left, 0);
      c.scale(squeeze, 1);
      words.paint(c, 0, top);
      c.restore();
    } else words.paint(c, left, top);
    this.done(c);
    words.dispose();
  }
  fillText(text: string, x: number, y: number, most?: number) {
    this.write(text, x, y, this.ready(this.fillWith, this.s.fill), most);
  }
  strokeText(text: string, x: number, y: number, most?: number) {
    this.write(text, x, y, this.readyLine(), most);
  }
  isPointInPath(first: PhonePath | number, second: number, third?: number | CanvasFillRule) {
    // Asked in the canvas's own points, whatever the transform.
    const own = typeof first === "number", pen = own ? this.at : first.pen, x = own ? first : second, y = own ? second : Number(third), s = this.s;
    const back = inverse(s.a, s.b, s.c, s.d, s.e, s.f);
    return pen.kind >= CIRCLE && !!back && pen.path().contains(back[0] * x + back[1] * y + back[2], back[3] * x + back[4] * y + back[5]);
  }
}

/** The way back from a transform, row by row as Skia reads it; null when there is none (squeezed to nothing). */
function inverse(a: number, b: number, c: number, d: number, e: number, f: number): number[] | null {
  const size = a * d - b * c;
  if (!size || !Number.isFinite(size)) return null;
  return [d / size, -c / size, (c * f - d * e) / size, -b / size, a / size, (b * e - a * f) / size, 0, 0, 1];
}
const times = (m: number[], n: number[]) => [m[0] * n[0] + m[1] * n[3], m[0] * n[1] + m[1] * n[4], m[0] * n[2] + m[1] * n[5] + m[2], m[3] * n[0] + m[4] * n[3], m[3] * n[1] + m[4] * n[4], m[3] * n[2] + m[4] * n[5] + m[5], 0, 0, 1];
