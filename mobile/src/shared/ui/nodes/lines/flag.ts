// The flag of Iraq as a round piece of silk in the wind, for the main circle of the home on the national day
// (./iraq.ts): red, white with «الله أكبر» in green, black. The words are drawn letter by letter after the official flag
// (law of 2008) and always whole: nothing is written over them, and the wind only lifts them a little.
import { FillType, Skia, TileMode } from "@shopify/react-native-skia";
import { clipDisc, type Pen } from "../pen";

/** The letters on a sheet where the white stripe is 550 high and its middle is at (512, 384). */
const ALEF = "M920 236C935 244 950 254 971 258C971 266 962 270 955 277V441C970 443 980 436 989 428C992 455 1006 475 1007 499H920Z";
const LETTERS = [
  // لله
  "M890 245C882 257 870 268 858 277V438H835V296L802 323V438H780V343L737 379L745 381V405C735 403 720 403 712 407C690 417 685 450 687 499H890ZM745.5 433A9.5 7.5 0 1 0 726.5 433A9.5 7.5 0 1 0 745.5 433Z",
  "M746 273C758 277 768 279 778 274C784 271 789 265 793 262C800 266 808 272 816 271C824 268 824 260 826 253C832 251 834 258 833 264C832 274 826 281 816 280C806 280 800 274 795 275C786 282 778 287 768 286C758 285 750 280 746 273Z",
  "M787 221C794 221 796 226 795 234C795 241 794 247 792 251C787 246 783 236 783 228C783 223 785 221 787 221Z",
  // كبر
  "M383 236C386 248 396 262 406 268C398 269 394 270 390 273L260 398H405C404 378 418 364 451 353C482 364 497 374 497 400V499H93C93 530 62 552 18 544C45 534 61 518 61 495C61 475 50 445 35 426C50 420 65 412 78 403C72 418 76 432 90 437C105 442 130 441 152 441V425C152 412 148 408 142 407C158 401 170 392 181 380V438H459V402C459 386 443 386 443 402V420C443 425 440 427 436 427H224V390Z",
  "M155 528.5A12.5 12.5 0 1 0 130 528.5A12.5 12.5 0 1 0 155 528.5Z",
];
/** From the first alef to the second. */
const SECOND = -393;
/** The cloth is a little bigger than the circle, so the wind never shows its edge. */
const OVER = 1.12;
const SLICES = 24;

/** The cloth for a circle of the size 100, its middle at 0. */
function weave(pen: Pen) {
  "worklet";
  const r = 100, half = r * OVER, { c } = pen;
  pen.fillStyle = "#ce1126";
  pen.rect(-half, -half, half * 2, half);
  pen.fillStyle = "#000000";
  pen.rect(-half, 0, half * 2, half);
  pen.fillStyle = "#ffffff";
  pen.rect(-half, -r / 3, half * 2, (r * 2) / 3);
  c.save();
  c.scale((r * 1.46) / 990, (r * 1.46) / 990);
  c.translate(-512, -384);
  const paint = Skia.Paint();
  paint.setAntiAlias(true);
  paint.setColor(Skia.Color("#007a3d"));
  for (const [i, d] of [ALEF, ...LETTERS, ALEF].entries()) {
    if (i > LETTERS.length) c.translate(SECOND, 0);
    const letter = Skia.Path.MakeFromSVGString(d);
    if (!letter) continue;
    const whole = Skia.PathBuilder.MakeFromPath(letter).setFillType(FillType.EvenOdd).build();
    c.drawPath(whole, paint);
  }
  c.restore();
}

export function flag(pen: Pen, x: number, y: number, r: number, t: number) {
  "worklet";
  const { c } = pen, half = r * OVER, wide = (half * 2) / SLICES;
  /** The folds run from the pole to the free end, where they are higher. */
  const phase = (u: number) => u * 6.4 - t * 1.7;
  c.save();
  clipDisc(c, x, y, r - 1);
  for (let i = 0; i < SLICES; i++) {
    const u = i / SLICES;
    c.save();
    c.clipRect({ x: x - half + i * wide, y: y - half, width: wide + 0.5, height: half * 2 }, 1, false);
    pen.still("cloth", x, y + Math.sin(phase(u)) * r * (0.014 + 0.022 * u), r / 100, 0, 1, weave);
    c.restore();
  }
  // Silk: light on one side of each fold, shade on the other.
  const colors: Float32Array[] = [], stops: number[] = [];
  for (let i = 0; i <= 12; i++) {
    const slope = Math.cos(phase(i / 12));
    stops.push(i / 12);
    colors.push(slope > 0 ? Float32Array.of(1, 1, 1, slope * 0.15) : Float32Array.of(0, 0, 0, -slope * 0.2));
  }
  const shade = Skia.Paint(), light = Skia.Shader.MakeLinearGradient({ x: x - r, y: y - r * 0.12 }, { x: x + r, y: y + r * 0.12 }, colors, stops, TileMode.Clamp);
  shade.setShader(light);
  c.drawRect({ x: x - r, y: y - r, width: r * 2, height: r * 2 }, shade);
  c.restore();
  light.dispose();
  shade.dispose();
}
