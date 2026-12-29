// The flag of Iraq as a round piece of silk in the wind, for the main circle of the home on the national day
// (./iraq.ts): red, white with «الله أكبر» in green, black. The words are drawn letter by letter after the official flag
// (law of 2008) and always whole: nothing is written over them, and the wind only lifts them a little.
import { TURN, type G } from "./base";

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

const SIDE = 480;
/** The cloth is a little bigger than the circle, so the wind never shows its edge. */
const OVER = 1.12;
let cloth: HTMLCanvasElement | null = null;

function weave() {
  const c = Object.assign(document.createElement("canvas"), { width: SIDE, height: SIDE });
  const g = c.getContext("2d");
  if (!g) return c;
  const r = SIDE / 2 / OVER, middle = SIDE / 2;
  g.fillStyle = "#ce1126";
  g.fillRect(0, 0, SIDE, middle);
  g.fillStyle = "#000000";
  g.fillRect(0, middle, SIDE, middle);
  g.fillStyle = "#ffffff";
  g.fillRect(0, middle - r / 3, SIDE, (r * 2) / 3);
  g.translate(middle, middle);
  g.scale((r * 1.46) / 990, (r * 1.46) / 990);
  g.translate(-512, -384);
  g.fillStyle = "#007a3d";
  for (const d of [ALEF, ...LETTERS]) g.fill(new Path2D(d), "evenodd");
  g.translate(SECOND, 0);
  g.fill(new Path2D(ALEF));
  return c;
}

const SLICES = 48;

export function flag(g: G, x: number, y: number, r: number, t: number) {
  cloth ??= weave();
  const half = r * OVER, wide = (half * 2) / SLICES, cut = SIDE / SLICES;
  /** The folds run from the pole to the free end, where they are higher. */
  const phase = (u: number) => u * 6.4 - t * 1.7;
  g.save();
  g.beginPath();
  g.arc(x, y, Math.max(0, r - 1), 0, TURN);
  g.clip();
  g.imageSmoothingQuality = "high";
  for (let i = 0; i < SLICES; i++) {
    const u = i / SLICES;
    g.drawImage(cloth, i * cut, 0, cut, SIDE, x - half + i * wide, y - half + Math.sin(phase(u)) * r * (0.014 + 0.022 * u), wide + 0.6, half * 2);
  }
  // Silk: light on one side of each fold, shade on the other.
  const shade = g.createLinearGradient(x - r, y - r * 0.12, x + r, y + r * 0.12);
  for (let i = 0; i <= 16; i++) {
    const slope = Math.cos(phase(i / 16));
    shade.addColorStop(i / 16, slope > 0 ? `rgb(255 255 255 / ${(slope * 0.15).toFixed(3)})` : `rgb(0 0 0 / ${(-slope * 0.2).toFixed(3)})`);
  }
  g.fillStyle = shade;
  g.fillRect(x - r, y - r, r * 2, r * 2);
  g.restore();
}
