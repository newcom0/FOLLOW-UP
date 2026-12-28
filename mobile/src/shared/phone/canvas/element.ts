// `document.createElement("canvas")`, `new Image()` and `createImageBitmap` for the phone, over Skia. A canvas is a Skia
// picture (what was drawn, written down): on the screen (./view.tsx) the graphics card draws it as it is, and it becomes
// points in the memory only when somebody asks for those: to draw it on another canvas, to save it, to read it.
import { ImageFormat, Skia, type SkCanvas, type SkImage, type SkPicture } from "@shopify/react-native-skia";
import { PhoneContext, type Pictured, type Sheet } from "./context";

const FORMATS: Record<string, ImageFormat> = { "image/png": ImageFormat.PNG, "image/jpeg": ImageFormat.JPEG, "image/webp": ImageFormat.WEBP };
/** So many pictures inside each other, then one of points: a canvas that is drawn on and on without being wiped. */
const DEEP = 8;

export class PhoneCanvas implements Sheet, Pictured {
  readonly tagName = "CANVAS";
  readonly nodeName = "CANVAS";
  style: Record<string, string> = {};
  readonly dataset: Record<string, string> = {};
  /** Called after something was drawn, at the end of the same moment: who shows it. */
  shown: (() => void) | null = null;
  private wide = 300;
  private high = 150;
  private context: PhoneContext | null = null;
  private recorder: ReturnType<typeof Skia.PictureRecorder> | null = null;
  private on: SkCanvas | null = null;
  /** What was drawn, as a picture or as points (never both), and the points made of it for others. */
  private drawn: SkPicture | null = null;
  private points: SkImage | null = null;
  private shot: SkImage | null = null;
  private deep = 0;
  private due = false;

  get width() {
    return this.wide;
  }
  set width(v: number) {
    this.wide = Math.max(0, Math.trunc(v) || 0);
    this.fresh();
  }
  get height() {
    return this.high;
  }
  set height(v: number) {
    this.high = Math.max(0, Math.trunc(v) || 0);
    this.fresh();
  }
  /** Its box in the window, told by ./tag.tsx; off the page it is as large as its points. */
  private box: { x: number; y: number; w: number; h: number } | null = null;
  laid(box: { x: number; y: number; w: number; h: number }) {
    this.box = box;
  }
  get clientWidth() {
    return this.box?.w ?? this.wide;
  }
  get clientHeight() {
    return this.box?.h ?? this.high;
  }
  get offsetWidth() {
    return this.clientWidth;
  }
  get offsetHeight() {
    return this.clientHeight;
  }
  private fresh() {
    if (this.context) this.context.reset();
    else this.wipe();
  }
  getContext(kind: string): PhoneContext | null {
    // The graphics card's own language has a view of its own: shared/scenes/glass.tsx.
    if (kind !== "2d") return null;
    return (this.context ??= new PhoneContext(this as unknown as HTMLCanvasElement, this));
  }

  /* ── For the context ── */
  open(): SkCanvas {
    if (this.on) return this.on;
    this.recorder ??= Skia.PictureRecorder();
    const on = (this.on = this.recorder.beginRecording(Skia.XYWHRect(0, 0, Math.max(1, this.wide), Math.max(1, this.high))));
    if (this.drawn) on.drawPicture(this.drawn);
    else if (this.points) on.drawImage(this.points, 0, 0);
    this.changed();
    return on;
  }
  wipe() {
    if (this.on) {
      this.recorder!.finishRecordingAsPicture().dispose();
      this.on = null;
      this.context?.closed();
    } else if (!this.drawn && !this.points) return;
    this.drop();
    this.deep = 0;
    this.changed();
  }
  put(image: SkImage) {
    this.wipe();
    this.points = image;
    this.changed();
  }
  private drop() {
    this.drawn?.dispose();
    this.points?.dispose();
    this.shot?.dispose();
    this.drawn = this.points = this.shot = null;
  }
  private changed() {
    this.shot?.dispose();
    this.shot = null;
    if (!this.shown || this.due) return;
    this.due = true;
    queueMicrotask(() => {
      this.due = false;
      this.shown?.();
    });
  }
  private finish() {
    if (!this.on) return;
    const over = this.drawn || this.points, made = this.recorder!.finishRecordingAsPicture();
    this.on = null;
    this.context!.closed();
    this.drop();
    this.drawn = made;
    this.deep = over ? this.deep + 1 : 0;
    if (this.deep < DEEP) return;
    const flat = this.flat(made);
    if (!flat) return;
    this.drop();
    this.points = flat;
    this.deep = 0;
  }
  private flat(from: SkPicture): SkImage | null {
    const sheet = this.wide && this.high ? Skia.Surface.Make(this.wide, this.high) : null;
    if (!sheet) return null;
    sheet.getCanvas().drawPicture(from);
    const image = sheet.makeImageSnapshot();
    sheet.dispose();
    return image;
  }

  /* ── For who shows it or draws it elsewhere ── */
  /** What is drawn now, to be shown; null when it is empty. It is the canvas's own: do not free it, do not keep it. */
  picture(): SkPicture | null {
    this.finish();
    if (this.points && !this.drawn) {
      const recorder = Skia.PictureRecorder();
      recorder.beginRecording(Skia.XYWHRect(0, 0, this.wide, this.high)).drawImage(this.points, 0, 0);
      const made = recorder.finishRecordingAsPicture();
      this.points.dispose();
      this.points = null;
      this.drawn = made;
    }
    return this.drawn;
  }
  skia(): SkImage | null {
    this.finish();
    if (this.points) return this.points;
    if (!this.drawn) return null;
    return (this.shot ??= this.flat(this.drawn));
  }
  /** Everything it holds is given back. It may be drawn on again. */
  free() {
    this.shown = null;
    this.fresh();
    this.recorder?.dispose();
    this.recorder = null;
  }

  /* ── Saved ── */
  private encoded(type: string, quality?: number) {
    const kind = FORMATS[type] ? type : "image/png", image = this.skia() ?? this.empty();
    // At 100 a WebP is written without any loss, many times larger: a browser never does that here.
    return { image, kind, format: FORMATS[kind], q: kind === "image/png" ? 100 : Math.min(99, Math.round((quality !== undefined && quality >= 0 && quality <= 1 ? quality : kind === "image/jpeg" ? 0.92 : 0.8) * 100)) };
  }
  private empty() {
    const recorder = Skia.PictureRecorder();
    recorder.beginRecording(Skia.XYWHRect(0, 0, this.wide, this.high));
    const nothing = recorder.finishRecordingAsPicture(), image = this.flat(nothing);
    nothing.dispose();
    return image;
  }
  toDataURL(type = "image/png", quality?: number): string {
    if (!this.wide || !this.high) return "data:,";
    const { image, kind, format, q } = this.encoded(type, quality);
    return image ? `data:${kind};base64,${image.encodeToBase64(format, q)}` : "data:,";
  }
  toBlob(done: (blob: Blob | null) => void, type = "image/png", quality?: number) {
    if (!this.wide || !this.high) return void setTimeout(() => done(null));
    const { image, kind, format, q } = this.encoded(type, quality), bytes = image?.encodeToBytes(format, q);
    setTimeout(() => done(bytes?.length ? new Blob([bytes as Uint8Array<ArrayBuffer>], { type: kind }) : null));
  }

  /* ── What the website's code says to any element ── */
  readonly isConnected = true;
  setAttribute(name: string, value: string) {
    if (name === "width" || name === "height") this[name] = Number(value);
  }
  addEventListener() {}
  removeEventListener() {}
  remove() {}
  getBoundingClientRect() {
    const { x, y, w: width, h: height } = this.box ?? { x: 0, y: 0, w: this.wide, h: this.high };
    return { x, y, left: x, top: y, right: x + width, bottom: y + height, width, height };
  }
}

/* ── Pictures from files ── */

/** What is at an address, or in a file: ../files.ts finds it (the website's own pictures through ../public.ts). */
async function dataOf(from: string | Blob) {
  if (typeof from === "string" && /^https?:/.test(from)) return Skia.Data.fromURI(from);
  const files = require("../files") as typeof import("../files");
  return Skia.Data.fromURI(await files.uriOf(from));
}
async function read(from: string | Blob): Promise<SkImage> {
  const data = await dataOf(from), image = Skia.Image.MakeImageFromEncoded(data);
  data.dispose();
  if (!image || !image.width() || !image.height()) throw new DOMException("The source image cannot be decoded.", "EncodingError");
  return image;
}

type Told = ((e: { type: string }) => void) | null;
export class PhoneImage implements Pictured {
  readonly tagName = "IMG";
  onload: Told = null;
  onerror: Told = null;
  complete = true;
  alt = "";
  crossOrigin: string | null = null;
  decoding = "auto";
  naturalWidth = 0;
  naturalHeight = 0;
  style: Record<string, string> = {};
  /** Set by hand, else its own. */
  private sized: { width?: number; height?: number } = {};
  private image: SkImage | null = null;
  private from = "";
  private coming: Promise<void> = Promise.resolve();
  private heard = new Map<string, Set<NonNullable<Told>>>();
  constructor(width?: number, height?: number) {
    this.sized = { width, height };
  }
  get width() {
    return this.sized.width ?? this.naturalWidth;
  }
  set width(v: number) {
    this.sized.width = v;
  }
  get height() {
    return this.sized.height ?? this.naturalHeight;
  }
  set height(v: number) {
    this.sized.height = v;
  }
  get src() {
    return this.from;
  }
  set src(to: string) {
    this.from = to;
    this.complete = false;
    const coming = read(to).then(
      (image) => {
        if (this.coming !== coming) return image.dispose();
        this.image = image;
        this.naturalWidth = image.width();
        this.naturalHeight = image.height();
        this.told("load");
      },
      (error) => {
        if (this.coming === coming) this.told("error");
        throw error;
      },
    );
    coming.catch(() => {});
    this.coming = coming;
  }
  private told(type: "load" | "error") {
    this.complete = true;
    (type === "load" ? this.onload : this.onerror)?.({ type });
    this.heard.get(type)?.forEach((l) => l({ type }));
  }
  decode() {
    return this.coming;
  }
  addEventListener(type: string, l: NonNullable<Told>) {
    if (!this.heard.has(type)) this.heard.set(type, new Set());
    this.heard.get(type)!.add(l);
  }
  removeEventListener(type: string, l: NonNullable<Told>) {
    this.heard.get(type)?.delete(l);
  }
  skia() {
    return this.image;
  }
}

/** `createImageBitmap(…)`: of a file, or of what a canvas or an image shows now. */
export async function bitmapOf(source: unknown) {
  let image: SkImage;
  const shown = (source as Partial<Pictured>).skia?.();
  if (shown) {
    // Its own copy: the canvas goes on, and its picture with it.
    const sheet = Skia.Surface.Make(shown.width(), shown.height())!;
    sheet.getCanvas().drawImage(shown, 0, 0);
    image = sheet.makeImageSnapshot();
    sheet.dispose();
  } else image = await read(source as Blob);
  let gone = false;
  return {
    width: image.width(),
    height: image.height(),
    skia: () => (gone ? null : image),
    close() {
      if (!gone) image.dispose();
      gone = true;
    },
  };
}
