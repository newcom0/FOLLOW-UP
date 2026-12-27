// Babylon, the second piece: a procession on its street. Two reed pipes blown together, a low lyre that walks, kettledrums,
// frame drums and small rings, in the same maqam Hijaz on D as the first. 100 beats a minute, twenty-four bars of four:
// A, B, A with everyone.
import { biquad, dice, hiss, hz, line, midi, mix, pluck, room, SR, struck, thump, Track, voice } from "./synth.mjs";

export const name = "babylon-procession";
export const scale = ["D", "Eb", "F#", "G", "A", "Bb", "C"];
const BPM = 100, BARS = 24, spb = 60 / BPM;

const A = "D5/2! Eb5/1 D5/1 | C5/1 D5/1 Bb4/1 A4/1 | Bb4/1.5! A4/.5 G4/1 F#4/1 | G4/1 A4/3 | D5/2! Eb5/1 F#5/1 | Eb5/1 D5/1 C5/1 Bb4/1 | A4/1 Bb4/.5 A4/.5 G4/.5 F#4/.5 Eb4/1 | D4/3! -/1";
const B = "G4/2! A4/1 Bb4/1 | A4/1 G4/1 F#4/2 | G4/1 A4/1 Bb4/1 C5/1 | D5/3! -/1 | D5/1! C5/1 Bb4/1 A4/1 | Bb4/1 A4/1 G4/1 F#4/1 | Eb4/1 F#4/1 G4/1 F#4/.5 Eb4/.5 | D4/1 A4/1 C5/2!";
const C = "D5/2! Eb5/1 D5/1 | C5/1 D5/1 Bb4/1 A4/1 | Bb4/1.5! A4/.5 G4/1 F#4/1 | G4/1 A4/3 | D5/2! Eb5/1 F#5/1 | G5/1! F#5/1 Eb5/1 D5/1 | C5/1 Bb4/.5 A4/.5 G4/.5 F#4/.5 Eb4/1 | D4/4!";
export const lead = [A, B, C].flatMap((t, i) => line(t, i * 32));
/** Where the lyre walks, bar by bar: its low string, and the two it goes over. */
const FEET = "D D G D D C D D  G D G D D G C D  D D G D D C D D".split(/\s+/);
const WALK = { D: ["D2", "A2", "D3", "Eb3"], G: ["G2", "D3", "G3", "A3"], C: ["C3", "G3", "C4", "Bb3"] };

export function render() {
  const n = Math.round(BARS * 4 * spb * SR), rnd = dice(605), at = (beat) => beat * spb * SR, off = (ms) => (rnd() * 2 - 1) * ms * 0.001 * SR;
  const pipes = new Track(n), low = new Track(n), lyre = new Track(n), kettle = new Track(n), frame = new Track(n), rings = new Track(n), men = new Track(n);

  // A reed: a hard, narrow wave that opens as it is blown harder. Two pipes a hair apart, as they are played in pairs.
  const reed = (p, f, open) => { let s = 0; const top = Math.min(18, Math.floor(7000 / f)); for (let k = 1; k <= top; k++) s += (Math.sin(6.283185307 * k * p) / k ** 0.8) * (k % 2 ? 1 : 0.7) * Math.exp(-(k - 1) * (0.42 - 0.26 * open)); return s; };
  const phrases = [];
  for (const note of lead) { const l = phrases.at(-1); if (l && note.beat - (l.at(-1).beat + l.at(-1).long) < 0.1 && note.beat % 16) l.push(note); else phrases.push([note]); }
  for (const l of phrases)
    for (const [cents, pan, late] of [[-7, -0.35, 0], [6, 0.3, 0.012]])
      pipes.add(voice(l.map((x) => ({ ...x, midi: x.midi + cents / 100 })), spb, { tone: reed, slide: 0.022, attack: 0.03, release: 0.07, tremble: 0.007, rate: 5.6 + pan, scoop: 0.02, breath: 0.12 }, rnd), at(l[0].beat) + late * SR, 0.3, pan);
  pipes.through(() => { const nose = biquad("peak", 1150, 1.6, 5), top = biquad("low", 5200, 0.7), cut = biquad("high", 220, 0.7); return (x) => cut(top(nose(x))); });

  FEET.forEach((foot, bar) => {
    const s = WALK[foot].map(midi), loud = bar < 8 ? 0.8 : 1;
    // Low, up, back, and a half step that leans on the next bar.
    for (const [beat, k, v] of [[0, 0, 1], [1, 2, 0.6], [1.5, 1, 0.5], [2, 0, 0.85], [3, 2, 0.6], [3.5, 3, 0.55]])
      low.add(pluck(hz(s[k]), 1.5, { bright: 0.35, at: 0.2, ring: 1.6, soft: 0.42, noise: 0.25 }, rnd), at(bar * 4 + beat) + off(6), v * loud, -0.12);
    // The small lyre answers from the second part on.
    if (bar >= 8) for (const [beat, k] of [[0.5, 1], [1, 2], [2.5, 1], [3, 2]]) lyre.add(pluck(hz(s[k] + 12), 2, { bright: 0.55, at: 0.34, ring: 2.4, soft: 0.26, noise: 0.14 }, rnd), at(bar * 4 + beat) + off(8), 0.6, 0.42);
  });

  // The men who walk behind hold the low note of the bar, without words.
  const hum = (p, f) => { let s = 0; const top = Math.min(24, Math.floor(3400 / f)); for (let k = 1; k <= top; k++) { const h = k * f; s += (Math.sin(6.283185307 * k * p + k * 0.8) / k) * (0.25 + Math.exp(-(((h - 560) / 190) ** 2)) + 0.6 * Math.exp(-(((h - 980) / 200) ** 2))); } return s; };
  const held = FEET.map((f, bar) => ({ beat: bar * 4, long: 4, midi: midi(WALK[f][0]) + (f === "C" ? 0 : 12), vel: bar < 8 ? 0.45 : 0.8 })).reduce((all, x) => { const was = all.at(-1); if (was?.midi === x.midi && was.vel === x.vel) was.long += 4; else all.push(x); return all; }, []);
  for (const [cents, pan] of [[-11, -0.5], [-3, 0.15], [9, 0.55]])
    men.add(voice(held.map((x) => ({ ...x, midi: x.midi + cents / 100 })), spb, { tone: hum, slide: 0.09, attack: 0.3, release: 0.35, tremble: 0.005, rate: 4.4 + pan }, rnd), off(15) + 0.02 * SR, 0.4, pan);

  const boom = () => thump({ from: 104, to: 58, fall: 0.04, ring: 0.95, second: 0.4, skin: 0.4 }, rnd);
  const dum = () => thump({ from: 150, to: 92, fall: 0.03, ring: 0.5, second: 0.42, skin: 0.35 }, rnd);
  const tek = () => struck(262, [[1, 0.5, 0.14], [1.59, 0.42, 0.11], [2.14, 0.32, 0.09], [2.65, 0.24, 0.06], [3.6, 0.16, 0.05]], { click: 0.9, clickAt: 3400 }, rnd);
  for (let bar = 0; bar < BARS; bar++) {
    const all = bar >= 16, turn = bar % 8 === 7, b = bar * 4;
    kettle.add(boom(), at(b), 1, -0.1);
    if (bar >= 8) kettle.add(boom(), at(b + 2.5) + off(4), 0.5, 0.1);
    // Dum tek, tek dum, tek: the walk of the frame drums.
    for (const [beat, what, v] of [[0, "d", 1], [0.5, "t", 0.7], [1.5, "t", 0.75], [2, "d", 0.85], [3, "t", 0.8], ...(all ? [[0.75, "t", 0.24], [2.5, "t", 0.3], [2.75, "t", 0.24], [3.5, "t", 0.36]] : []), ...(turn ? [[3.25, "t", 0.5], [3.5, "t", 0.6], [3.75, "t", 0.75]] : [])])
      frame.add(what === "d" ? dum() : tek(), at(b + beat) + off(5), what === "d" ? v : v * 0.5, what === "d" ? 0.05 : 0.25);
    // Bronze rings on a frame: between the steps, and on every half step at the end.
    if (bar >= 4) for (let k = 0; k < 8; k++) if (k % 2 || all) rings.add(hiss(k % 2 ? 0.11 : 0.05, "high", 6800, 0.8, rnd), at(b + k / 2) + off(6), k % 2 ? 0.9 : 0.4, -0.4);
  }
  // Two bronze plates where a part begins.
  for (const bar of [0, 8, 16]) rings.add(struck(820, [[1, 0.3, 2.2], [1.47, 0.28, 1.9], [2.09, 0.26, 1.5], [2.56, 0.22, 1.3], [3.35, 0.2, 1], [4.6, 0.16, 0.8], [6.1, 0.12, 0.5]], { attack: 0.003, click: 0.5, clickAt: 6000 }, rnd), at(bar * 4), 0.8, 0.3);

  const dry = mix(n, { pipes: [pipes, -21], low: [low, -22], lyre: [lyre, -29], kettle: [kettle, -25], frame: [frame, -25], rings: [rings, -36], men: [men, -29] });
  return mix(n, { dry: [dry, -18], hall: [room(dry, { long: 2.3, dark: 0.4, size: 1.3, wait: 0.028 }), -28] });
}
