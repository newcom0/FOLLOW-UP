// `window.print()` on a phone: what is on the page (or one part of it) as a PDF of A4 pages, opened in the phone's app for
// PDF files, which prints it. The pages are a picture of what is drawn, cut between the lines, never through one.
import { AlphaType, ColorType, ImageFormat, Skia, type SkImage } from "@shopify/react-native-skia";
import { currentLocale } from "@/shared/lib/boot";
import { pdfOfPictures, type PdfPicture } from "@/shared/lib/pdf-file";
import { today } from "@/shared/lib/utils";
import { Platform, StyleSheet, type ViewStyle } from "react-native";
import { done, said, working } from "./ask";
import { openOrSave } from "./save";

interface Native {
  type?: unknown;
  stateNode?: { canonical?: { currentProps?: { style?: ViewStyle; __p?: { className?: string } } } } | null;
}
type Drawn = { __nativeTag?: number; __internalInstanceHandle?: Native; setNativeProps?(p: { style: ViewStyle }): void; children: ArrayLike<Drawn>; scrollHeight: number; clientHeight: number };
/** The page's longest part that scrolls: all of it, not only what is in sight. */
function longest(el: Drawn): Drawn {
  let best = el, most = 0;
  const look = (e: Drawn) => {
    if (e.scrollHeight > e.clientHeight + 1 && e.scrollHeight > most && e.children[0]) {
      most = e.scrollHeight;
      best = e.children[0];
    }
    for (let i = 0; i < e.children.length; i++) look(e.children[i]);
  };
  look(el);
  return best;
}

const num = (v: unknown) => (typeof v === "number" ? v : 0);
/**
 * Makes the page ready for its picture, and gives back what undoes it. What the website leaves off the paper
 * (`print:hidden`) is not drawn. And the picture is taken with every text moved by its own padding, down and to the
 * right (Android only): those texts are moved back by as much while it is taken.
 */
function readyForPicture(el: Drawn): () => void {
  const undo: (() => void)[] = [];
  const wear = (e: Drawn, now: ViewStyle, after: ViewStyle) => {
    e.setNativeProps?.({ style: now });
    undo.push(() => e.setNativeProps?.({ style: after }));
  };
  const look = (e: Drawn) => {
    const it = e.__internalInstanceHandle, props = it?.stateNode?.canonical?.currentProps, style = StyleSheet.flatten(props?.style) ?? {};
    if (/(^| )print:hidden( |$)/.test(props?.__p?.className ?? "")) return wear(e, { opacity: 0 }, { opacity: style.opacity ?? 1 });
    if (Platform.OS === "android" && (it?.type === "RCTText" || it?.type === "AndroidTextInput")) {
      const x = num(style.paddingLeft ?? style.padding) + num(style.borderLeftWidth ?? style.borderWidth);
      const y = num(style.paddingTop ?? style.padding) + num(style.borderTopWidth ?? style.borderWidth);
      const own = Array.isArray(style.transform) ? style.transform : [];
      if (x || y) wear(e, { transform: [{ translateX: -x }, { translateY: -y }, ...own] }, { transform: own });
      return;
    }
    for (let i = 0; i < e.children.length; i++) look(e.children[i]);
  };
  look(el);
  return () => undo.forEach((f) => f());
}

/** An A4 page standing, with a margin of 12 mm: what is on it is this much higher than wide. */
const PAGE = { width: 1240, height: 1754, margin: 71 };
/** Whether nothing is drawn in a row of dots (every dot of it the same), for the rows `from` to `to`; null: not readable. */
function calmRows(image: SkImage, from: number, to: number): ((row: number) => boolean) | null {
  const width = image.width();
  const dots = image.readPixels(0, from, { width, height: to - from, colorType: ColorType.RGBA_8888, alphaType: AlphaType.Unpremul }) as Uint8Array | null;
  if (!dots) return null;
  const all = new Uint32Array(dots.buffer, dots.byteOffset, width * (to - from));
  return (row) => {
    const at = (row - from) * width;
    let x = 1;
    while (x < width && all[at + x] === all[at]) x++;
    return x === width;
  };
}
/** Where a page may end: the last empty row before `to`, or `to`. */
function endBefore(image: SkImage, to: number, from: number) {
  const calm = calmRows(image, from, to);
  for (let y = to - 1; calm && y >= from; y--) if (calm(y)) return y;
  return to;
}
/** Where the first page starts: a little above the first row with something in it (buttons left off the paper leave a gap). */
function startOf(image: SkImage, within: number) {
  const calm = calmRows(image, 0, within);
  let y = 0;
  while (calm && y < within && calm(y)) y++;
  return y < within ? Math.max(0, y - 8) : 0;
}

/** The pages of a picture, each a JPEG; `ground` is the paper's colour. */
export function pagesOfPicture(image: SkImage, ground: string): PdfPicture[] {
  const { width, height, margin } = PAGE, room = width - 2 * margin, scale = Math.min(room / image.width(), 2.2);
  const most = Math.floor((height - 2 * margin) / scale), pages: PdfPicture[] = [];
  const surface = Skia.Surface.MakeOffscreen(width, height) ?? Skia.Surface.Make(width, height)!;
  const paint = Skia.Paint(), canvas = surface.getCanvas();
  for (let at = startOf(image, Math.min(most, image.height())); at < image.height(); ) {
    let end = Math.min(image.height(), at + most);
    if (end < image.height()) end = endBefore(image, end, end - Math.floor(most * 0.3));
    canvas.clear(Skia.Color(ground));
    const part = Skia.XYWHRect(0, at, image.width(), end - at);
    canvas.drawImageRect(image, part, Skia.XYWHRect((width - image.width() * scale) / 2, margin, part.width * scale, part.height * scale), paint);
    surface.flush();
    const shot = surface.makeImageSnapshot();
    pages.push({ jpeg: new Uint8Array(shot.encodeToBytes(ImageFormat.JPEG, 88)), width, height });
    shot.dispose();
    at = Math.max(end, at + 1);
  }
  surface.dispose();
  paint.dispose();
  return pages;
}

/** The website's file writer lays its pages on their side; the same document standing has the same length. */
function standing(pdf: Uint8Array<ArrayBuffer>) {
  const turn = (from: string, to: string) => {
    const a = new TextEncoder().encode(from), b = new TextEncoder().encode(to);
    for (let i = 0; i <= pdf.length - a.length; i++) {
      let n = 0;
      while (n < a.length && pdf[i + n] === a[n]) n++;
      if (n === a.length) pdf.set(b, i);
    }
  };
  turn("[0 0 842 595]", "[0 0 595 842]");
  turn("q 842 0 0 595 0 0 cm", "q 595 0 0 842 0 0 cm");
  return pdf;
}

/** One part of the page, or all of it, as a PDF. */
export async function paperOf(el: Element | null, title: string): Promise<Blob> {
  const part = (el as unknown as Drawn | null) ?? longest(document.body as unknown as Drawn);
  if (!part.__nativeTag) throw new Error("There is nothing to print.");
  const undo = readyForPicture(part);
  // Two frames, so that the phone has drawn it like that.
  await new Promise((ok) => requestAnimationFrame(() => requestAnimationFrame(ok)));
  const image = await Skia.Image.MakeImageFromViewTag(part.__nativeTag).finally(undo);
  if (!image) throw new Error("There is nothing to print.");
  try {
    const ground = getComputedStyle(document.body).getPropertyValue("--bg") || "#ffffff";
    return new Blob([standing(pdfOfPictures(pagesOfPicture(image, ground), { title, lang: currentLocale() }))], { type: "application/pdf" });
  } finally {
    image.dispose();
  }
}

export function printPage(el: Element | null = null) {
  const title = document.title || said("منصة المشاريع", "Projects platform");
  const sheet = working(said("جارٍ تجهيز الصفحات…", "Preparing the pages…"), undefined);
  // The window's own turn first, then the work.
  setTimeout(() => {
    void paperOf(el, title)
      .finally(() => sheet.close())
      .then((file) => openOrSave(file, `${title} ${today()}.pdf`))
      .catch(() => done(said("تعذّر تجهيز الصفحات. حاول مرة أخرى.", "The pages couldn't be prepared. Please try again."), "danger"));
  }, 30);
}
