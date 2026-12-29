// Words on a canvas, in the site's own font. Skia's paragraph joins the Arabic letters and puts mixed Arabic and English
// in their order, as a browser does. The font files are the app's own, read once, the first time somebody writes.
import { Image } from "react-native";
import { FontWeight, Skia, TextAlign, TextDirection, type SkPaint, type SkParagraph, type SkTypefaceFontProvider } from "@shopify/react-native-skia";

const FAMILY = "Readex Pro";
const FILES: Record<number, () => number> = {
  200: () => require("@expo-google-fonts/readex-pro/200ExtraLight/ReadexPro_200ExtraLight.ttf"),
  300: () => require("@expo-google-fonts/readex-pro/300Light/ReadexPro_300Light.ttf"),
  400: () => require("@expo-google-fonts/readex-pro/400Regular/ReadexPro_400Regular.ttf"),
  500: () => require("@expo-google-fonts/readex-pro/500Medium/ReadexPro_500Medium.ttf"),
  600: () => require("@expo-google-fonts/readex-pro/600SemiBold/ReadexPro_600SemiBold.ttf"),
  700: () => require("@expo-google-fonts/readex-pro/700Bold/ReadexPro_700Bold.ttf"),
};
/** Of the font's own height above and under the line, together 1.25 of its size: the share above. */
const ABOVE = 1 / 1.25;

let shelf: SkTypefaceFontProvider | null = null;
const coming = new Map<number, Promise<void>>();
const here = new Set<number>();
/** Reads one weight of the font. */
function load(weight: number): Promise<void> {
  let one = coming.get(weight);
  if (!one) {
    one = Skia.Data.fromURI(Image.resolveAssetSource(FILES[weight]!())!.uri).then((data) => {
      const face = Skia.Typeface.MakeFreeTypeFaceFromData(data);
      if (!face) return;
      shelf ??= Skia.TypefaceFontProvider.Make();
      shelf.registerFont(face, FAMILY);
      here.add(weight);
      measured.clear();
    }).catch(() => {});
    coming.set(weight, one);
  }
  return one;
}
const nearest = (weight: number) => Math.min(700, Math.max(200, Math.round(weight / 100) * 100));
/** Every weight that a drawing on this app uses, or the ones asked for: words that are written before they are here have the phone's own letters. */
export const fontsReady = (weights: readonly number[] = [400, 700]) => Promise.all(weights.map((w) => load(nearest(w)))).then(() => {});

export interface Font {
  weight: number;
  size: number;
  families: string[];
  key: string;
}
const fonts = new Map<string, Font | null>();
/** Reads `700 48px "Readex Pro Variable", sans-serif`. */
export function fontOf(text: string): Font | null {
  let font = fonts.get(text);
  if (font === undefined) {
    const m = /([\d.]+)px(?:\/\S+)?\s+(.+)$/.exec(text);
    if (!m) font = null;
    else {
      const before = text.slice(0, m.index), given = /\b([1-9]00)\b/.exec(before);
      const weight = nearest(given ? Number(given[1]) : /bold/.test(before) ? 700 : 400);
      const mono = /^\s*(ui-)?monospace/.test(m[2]);
      font = { weight, size: Number(m[1]), families: mono ? ["monospace"] : [FAMILY], key: `${weight}/${m[1]}/${mono}` };
    }
    if (fonts.size > 300) fonts.clear();
    fonts.set(text, font);
  }
  return font;
}
export const PLAIN = fontOf("10px sans-serif")!;

function lay(text: string, font: Font, rtl: boolean, spacing: number, paint?: SkPaint): SkParagraph {
  if (!here.has(font.weight) && font.families[0] === FAMILY) void load(font.weight);
  const style = { fontFamilies: font.families, fontSize: font.size, fontStyle: { weight: font.weight as FontWeight }, letterSpacing: spacing };
  const maker = Skia.ParagraphBuilder.Make({ textAlign: TextAlign.Left, textDirection: rtl ? TextDirection.RTL : TextDirection.LTR, maxLines: 1, textStyle: style }, shelf ?? undefined);
  maker.pushStyle(style, paint).addText(text);
  const words = maker.build();
  // Wider than any screen: a line is never broken here.
  words.layout(100_000);
  return words;
}

const measured = new Map<string, number>();
export function widthOf(text: string, font: Font, rtl: boolean, spacing: number): number {
  const key = `${font.key}/${rtl}/${spacing}/${text}`;
  let wide = measured.get(key);
  if (wide === undefined) {
    const words = lay(text, font, rtl, spacing);
    wide = words.getMaxIntrinsicWidth();
    words.dispose();
    if (measured.size > 800) measured.clear();
    measured.set(key, wide);
  }
  return wide;
}
/** The words ready to be drawn with this paint, and how far their line is under their top. */
export function wordsOf(text: string, font: Font, rtl: boolean, spacing: number, paint: SkPaint) {
  const words = lay(text, font, rtl, spacing, paint);
  return { words, line: words.getLineMetrics()[0]?.baseline ?? font.size };
}
/** How far the line of the letters is under the place that `textBaseline` names. */
export function lineUnder(baseline: CanvasTextBaseline, size: number): number {
  if (baseline === "middle") return (ABOVE - 0.5) * size;
  if (baseline === "top" || baseline === "hanging") return ABOVE * size;
  if (baseline === "bottom" || baseline === "ideographic") return (ABOVE - 1) * size;
  return 0;
}
