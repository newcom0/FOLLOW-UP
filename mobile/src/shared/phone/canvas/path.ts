// A path as the canvas of a browser knows it, on Skia. Most paths in the scenes are one simple thing (a dot, a box, a
// short line): that is remembered as it is, and drawn with one call; only a longer path is built with Skia's own pen.
import { FillType, Skia, type SkPath, type SkPathBuilder } from "@shopify/react-native-skia";

export const NONE = 0, MOVE = 1, LINE = 2, CIRCLE = 3, OVAL = 4, BOX = 5, MANY = 6;
const TURN = Math.PI * 2, HALF = Math.PI / 2;
/** A whole turn, give or take what is lost in counting. */
const isWhole = (sweep: number) => Math.abs(sweep) > TURN - 1e-6;

/** How far an arc goes from `start` to `end`, by the browser's rules. */
function sweepOf(start: number, end: number, back: boolean) {
  const far = end - start;
  if (back) {
    if (far <= -TURN) return -TURN;
    const left = far % TURN;
    return left > 0 ? left - TURN : left;
  }
  if (far >= TURN) return TURN;
  const left = far % TURN;
  return left < 0 ? left + TURN : left;
}

export class Pen {
  kind = NONE;
  // MOVE: a, b. LINE: from a, b to c, d. CIRCLE: a, b, its radius c. OVAL: a, b, its radii c, d. BOX: a, b, its sides c, d.
  a = 0;
  b = 0;
  c = 0;
  d = 0;
  /** The transform it was begun under (context.ts): its number, and the transform itself once that has changed. */
  under = 0;
  m: [number, number, number, number, number, number] = [1, 0, 0, 1, 0, 0];
  private to: SkPathBuilder | null = null;
  private made: SkPath | null = null;
  private rule = FillType.Winding;

  clear() {
    if (this.made) this.drop();
    this.kind = NONE;
  }
  private drop() {
    this.made?.dispose();
    this.made = null;
  }
  /** From here on it is more than one thing. */
  private many(): SkPathBuilder {
    if (this.made) this.drop();
    const to = (this.to ??= Skia.PathBuilder.Make());
    if (this.kind === MANY) return to;
    const { kind, a, b, c, d } = this;
    this.kind = MANY;
    to.reset();
    if (kind === MOVE || kind === LINE) {
      to.moveTo(a, b);
      if (kind === LINE) to.lineTo(c, d);
    } else if (kind === CIRCLE) arcInto(to, a, b, c, c, 0, 0, TURN, false);
    else if (kind === OVAL) arcInto(to, a, b, c, d, 0, 0, TURN, false);
    else if (kind === BOX) boxInto(to, a, b, c, d);
    return to;
  }

  moveTo(x: number, y: number) {
    if (this.kind > MOVE) return void this.many().moveTo(x, y);
    this.kind = MOVE;
    this.a = x;
    this.b = y;
  }
  lineTo(x: number, y: number) {
    if (this.kind === MANY) {
      if (this.made) this.drop();
      this.to!.lineTo(x, y);
    } else if (this.kind === NONE) this.moveTo(x, y);
    else if (this.kind === MOVE) {
      this.kind = LINE;
      this.c = x;
      this.d = y;
    } else this.many().lineTo(x, y);
  }
  quadTo(cx: number, cy: number, x: number, y: number) {
    if (this.kind === NONE) this.moveTo(cx, cy);
    this.many().quadTo(cx, cy, x, y);
  }
  cubicTo(ax: number, ay: number, bx: number, by: number, x: number, y: number) {
    if (this.kind === NONE) this.moveTo(ax, ay);
    this.many().cubicTo(ax, ay, bx, by, x, y);
  }
  arcTo(x1: number, y1: number, x2: number, y2: number, r: number) {
    if (this.kind === NONE) this.moveTo(x1, y1);
    this.many().arcToTangent(x1, y1, x2, y2, r);
  }
  ellipse(x: number, y: number, rx: number, ry: number, turn: number, start: number, end: number, back: boolean) {
    const sweep = sweepOf(start, end, back);
    if (this.kind === NONE && isWhole(sweep) && (turn === 0 || rx === ry)) {
      this.kind = rx === ry ? CIRCLE : OVAL;
      this.a = x;
      this.b = y;
      this.c = rx;
      this.d = ry;
      return;
    }
    const joined = this.kind !== NONE;
    arcInto(this.many(), x, y, rx, ry, turn, start, sweep, joined);
  }
  rect(x: number, y: number, w: number, h: number) {
    if (this.kind > MOVE) {
      boxInto(this.many(), x, y, w, h);
      return;
    }
    this.kind = BOX;
    this.a = x;
    this.b = y;
    this.c = w;
    this.d = h;
  }
  roundRect(x: number, y: number, w: number, h: number, radii: number | readonly number[] = 0) {
    const r = typeof radii === "number" ? [radii] : radii;
    const of = [r[0] ?? 0, r[1] ?? r[0] ?? 0, r[2] ?? r[0] ?? 0, r[3] ?? r[1] ?? r[0] ?? 0];
    // Corners that do not fit beside each other become smaller, all of them alike.
    const k = Math.min(1, w / (of[0] + of[1] || 1), w / (of[2] + of[3] || 1), h / (of[0] + of[3] || 1), h / (of[1] + of[2] || 1));
    const [p, q, s, t] = of.map((v) => v * k);
    const to = this.many(), right = x + w, foot = y + h;
    to.moveTo(x + p, y);
    to.lineTo(right - q, y);
    if (q) to.conicTo(right, y, right, y + q, Math.SQRT1_2);
    to.lineTo(right, foot - s);
    if (s) to.conicTo(right, foot, right - s, foot, Math.SQRT1_2);
    to.lineTo(x + t, foot);
    if (t) to.conicTo(x, foot, x, foot - t, Math.SQRT1_2);
    to.lineTo(x, y + p);
    if (p) to.conicTo(x, y, x + p, y, Math.SQRT1_2);
    to.close();
  }
  close() {
    // A dot, an oval and a box are closed as they are.
    if (this.kind === LINE || this.kind === MANY) this.many().close();
  }
  add(other: Pen, matrix?: readonly number[]) {
    if (other.kind === NONE) return;
    const path = other.path();
    if (matrix) this.many().addPath(path, Skia.Matrix(matrix));
    else this.many().addPath(path);
  }
  /** What is written like the `d` of an SVG path. */
  write(d: string) {
    const path = Skia.Path.MakeFromSVGString(d);
    if (!path) return;
    this.many().addPath(path);
    path.dispose();
  }
  transform(m: number[]) {
    this.many().transform(m);
  }
  /** The path for Skia. It belongs to the pen, and is gone when the pen goes on. */
  path(rule = FillType.Winding): SkPath {
    if (this.made && this.rule === rule) return this.made;
    const to = this.many();
    to.setFillType(rule);
    this.rule = rule;
    return (this.made = to.build());
  }
}

function boxInto(to: SkPathBuilder, x: number, y: number, w: number, h: number) {
  to.moveTo(x, y);
  to.lineTo(x + w, y);
  to.lineTo(x + w, y + h);
  to.lineTo(x, y + h);
  to.close();
}
/** An arc in pieces of a quarter turn at most: each is exactly a piece of the oval. */
function arcInto(to: SkPathBuilder, x: number, y: number, rx: number, ry: number, turn: number, start: number, sweep: number, joined: boolean) {
  const n = Math.max(1, Math.ceil(Math.abs(sweep) / HALF - 1e-6)), step = sweep / n, w = Math.cos(step / 2);
  const cos = Math.cos(turn), sin = Math.sin(turn);
  const px = (u: number, v: number) => x + u * cos - v * sin, py = (u: number, v: number) => y + u * sin + v * cos;
  const u0 = rx * Math.cos(start), v0 = ry * Math.sin(start);
  if (joined) to.lineTo(px(u0, v0), py(u0, v0));
  else to.moveTo(px(u0, v0), py(u0, v0));
  if (!sweep) return;
  for (let i = 0; i < n; i++) {
    const mid = start + step * (i + 0.5), end = start + step * (i + 1);
    const cu = (rx * Math.cos(mid)) / w, cv = (ry * Math.sin(mid)) / w, eu = rx * Math.cos(end), ev = ry * Math.sin(end);
    to.conicTo(px(cu, cv), py(cu, cv), px(eu, ev), py(eu, ev), w);
  }
}

/** `new Path2D()`, `new Path2D("M 0 0 …")`, `new Path2D(another)`. */
export class PhonePath {
  readonly pen = new Pen();
  constructor(from?: string | PhonePath) {
    if (typeof from === "string") this.pen.write(from);
    else if (from) this.pen.add(from.pen);
  }
  moveTo(x: number, y: number) {
    this.pen.moveTo(x, y);
  }
  lineTo(x: number, y: number) {
    this.pen.lineTo(x, y);
  }
  quadraticCurveTo(cx: number, cy: number, x: number, y: number) {
    this.pen.quadTo(cx, cy, x, y);
  }
  bezierCurveTo(ax: number, ay: number, bx: number, by: number, x: number, y: number) {
    this.pen.cubicTo(ax, ay, bx, by, x, y);
  }
  arc(x: number, y: number, r: number, start: number, end: number, back = false) {
    this.pen.ellipse(x, y, r, r, 0, start, end, back);
  }
  arcTo(x1: number, y1: number, x2: number, y2: number, r: number) {
    this.pen.arcTo(x1, y1, x2, y2, r);
  }
  ellipse(x: number, y: number, rx: number, ry: number, turn: number, start: number, end: number, back = false) {
    this.pen.ellipse(x, y, rx, ry, turn, start, end, back);
  }
  rect(x: number, y: number, w: number, h: number) {
    this.pen.rect(x, y, w, h);
  }
  roundRect(x: number, y: number, w: number, h: number, radii?: number | number[]) {
    this.pen.roundRect(x, y, w, h, radii);
  }
  closePath() {
    this.pen.close();
  }
  addPath(other: PhonePath, m?: { a?: number; b?: number; c?: number; d?: number; e?: number; f?: number }) {
    this.pen.add(other.pen, m && [m.a ?? 1, m.c ?? 0, m.e ?? 0, m.b ?? 0, m.d ?? 1, m.f ?? 0, 0, 0, 1]);
  }
}
