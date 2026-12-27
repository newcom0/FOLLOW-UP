// The galaxy, the first piece: beyond the horizon. A pipe organ in a hall as large as the sky, a clock that never stops, a
// quick figure over it, and a slow line that climbs until the whole organ sounds, and is alone with the clock again. Our
// own notes, in the spirit of the great space films. In D minor, 75 beats a minute, twenty-four bars of five.
import { biquad, dice, hz, line, midi, mix, room, saw, SR, struck, Track } from "./synth.mjs";

export const name = "galaxy";
export const scale = ["D", "E", "F", "G", "A", "Bb", "C"];
const BPM = 75, BARS = 24, BEATS = 5, spb = 60 / BPM, TAU = Math.PI * 2;

/** The foot's note, the hands' chord, and the four notes of the quick figure. */
const CHORDS = {
  Dm: ["D2", "A3 D4 F4", "D5 F5 A5 E5"], "Dm/C": ["C2", "A3 D4 F4", "D5 F5 A5 C5"], "Dm/F": ["F2", "A3 D4 F4", "D5 A5 F5 E5"],
  Bb: ["Bb1", "Bb3 D4 F4", "D5 F5 Bb5 A5"], Am: ["A1", "A3 C4 E4", "C5 E5 A5 G5"], "Am/C": ["C2", "A3 C4 E4", "E5 A5 C6 G5"],
  "F/C": ["C2", "A3 C4 F4", "C5 F5 A5 G5"], F: ["F1", "A3 C4 F4", "C5 F5 A5 G5"], "F/A": ["A1", "A3 C4 F4", "C5 A5 F5 G5"],
  Gm: ["G1", "Bb3 D4 G4", "D5 G5 Bb5 A5"], C: ["C2", "G3 C4 E4", "C5 E5 G5 D5"], "C/E": ["E2", "G3 C4 E4", "C5 G5 E5 D5"],
};
export const harmony = "Dm Dm/C Bb Am  Dm F/C Bb Gm  Dm C/E F Bb  Gm Dm/F Bb C  Dm Am/C Bb F/A  Gm Bb Dm Dm".split(/\s+/);
export const lead = line(
  `A4/3 D5/2 | C5/4 A4/1 | D5/3 F5/2 | G5/2 F5/1 D5/2 |
   E5/3 D5/2 | G5/3 E5/2 | A5/4 G5/1 | F5/3 D5/2 |
   Bb4/2 D5/1 G5/2 | A5/3! F5/2 | Bb5/3! A5/1 F5/1 | G5/3! E5/2 |
   A5/3! D6/2! | C6/4! A5/1 | F5/2 Bb5/3! | A5/3 G5/1 F5/1 |
   D5/3 Bb4/2, | C5/3, D5/2, | A4/5,`,
  20,
);
/** How much of the organ sounds in each bar: it opens slowly, and closes. */
const OPEN = [0.3, 0.31, 0.33, 0.36, 0.4, 0.43, 0.46, 0.5, 0.55, 0.59, 0.64, 0.69, 0.73, 0.79, 0.87, 0.94, 1, 1, 0.98, 0.88, 0.68, 0.52, 0.4, 0.32];
const FIGURE = [0, 1, 2, 0, 1, 3, 0, 1, 2, 1];

/** One pipe: a wave of its own, a little air as it begins to speak, and never quite in tune with the others. */
const waves = new Map();
function wave(kind) {
  const parts = { flute: [1, 0.12, 0.09, 0.02], principal: [1, 0.55, 0.32, 0.2, 0.12, 0.08, 0.04], reed: [0.8, 0.75, 0.85, 0.6, 0.55, 0.4, 0.34, 0.25, 0.2, 0.14, 0.1, 0.07], foot: [1, 0.42, 0.3, 0.14, 0.1, 0.05] }[kind];
  if (!waves.has(kind)) waves.set(kind, Float32Array.from({ length: 2049 }, (_, i) => parts.reduce((s, g, k) => s + g * Math.sin((TAU * (k + 1) * i) / 2048 + k * 0.7), 0)));
  return waves.get(kind);
}
export function pipe(f, secs, kind, rnd, { attack = 0.09, release = 0.22, chiff = 0.12 } = {}) {
  const n = Math.round((secs + release) * SR), out = new Float32Array(n), w = wave(kind), step = (f * 2 ** ((rnd() - 0.5) / 260)) / SR, air = biquad("band", Math.min(9000, f * 3), 1.4);
  let p = rnd();
  const wind = 0.0011 + rnd() * 0.0008, slow = 0.6 + rnd() * 0.5, shift = rnd() * 6;
  for (let i = 0; i < n; i++) {
    const t = i / SR;
    p += step * (1 + wind * Math.sin(TAU * slow * t + shift));
    p -= Math.floor(p);
    const x = p * 2048, k = x | 0, g = Math.min(1, t / attack) * Math.min(1, (n - i) / (release * SR));
    out[i] = (w[k] + (w[k + 1] - w[k]) * (x - k) + (t < 0.16 ? air(rnd() * 2 - 1) * chiff * 7 * Math.exp(-t * 26) : 0)) * g * g * (3 - 2 * g);
  }
  return out;
}

export function render() {
  const n = Math.round(BARS * BEATS * spb * SR), rnd = dice(1977), at = (beat) => beat * spb * SR;
  const soft = new Track(n), full = new Track(n), figure = new Track(n), sung = new Track(n), foot = new Track(n), strings = new Track(n), clock = new Track(n);
  const bar = BEATS * spb;
  /** How open it is at a moment: from one bar's to the next one's, without a step. */
  const open = (i) => { const x = (i / n) * BARS, k = Math.floor(x), u = x - k; return OPEN[k] + (OPEN[(k + 1) % BARS] - OPEN[k]) * u; };

  harmony.forEach((c, b) => {
    const [low, hands, quick] = CHORDS[c], start = b * BEATS, held = hands.split(" ").map(midi), four = quick.split(" ").map(midi);
    held.forEach((m, k) => {
      const pan = (k - 1) * 0.4;
      soft.add(pipe(hz(m), bar, "flute", rnd, { attack: 0.35, release: 0.7 }), at(start), 0.5, pan);
      soft.add(pipe(hz(m + 12), bar, "flute", rnd, { attack: 0.4, release: 0.7 }), at(start), 0.22, -pan);
      // The large pipes join in the second half.
      if (b >= 7 && b < 22) for (const [up, loud] of [[0, 0.6], [12, 0.42], [19, 0.16], [24, 0.18]]) full.add(pipe(hz(m + up), bar, "principal", rnd, { attack: 0.16, release: 0.5 }), at(start), loud, pan * (up ? -1 : 1));
      if (b >= 13 && b < 21) full.add(pipe(hz(m), bar, "reed", rnd, { attack: 0.22, release: 0.5 }), at(start), 0.3, -pan);
      // Bows behind it, that breathe once a bar.
      if (b >= 8 && b < 23) for (const side of [-1, 1]) {
        const long = Math.round((bar + 0.8) * SR), out = new Float32Array(long), s = saw(), f = hz(m + side * 0.06), dull = biquad("low", 1500, 0.6);
        s(0, rnd());
        for (let i = 0; i < long; i++) { const g = Math.min(1, i / (0.8 * SR)) * Math.min(1, (long - i) / (0.8 * SR)); out[i] = dull(s(f)) * g * (0.55 + 0.45 * Math.sin((Math.PI * i) / long)); }
        strings.add(out, at(start), 0.5, side * (0.75 - k * 0.2));
      }
    });
    // The quick figure: two notes a beat, from the third bar on, higher pipes as it grows.
    if (b >= 2 && b < 23) FIGURE.forEach((k, i) => {
      const beat = start + i / 2, m = four[k], loud = i % 3 === 0 && i < 9 ? 0.62 : 0.44;
      figure.add(pipe(hz(m), spb * 0.46, "flute", rnd, { attack: 0.018, release: 0.16, chiff: 0.3 }), at(beat), loud, i % 2 ? 0.45 : -0.45);
      if (b >= 9 && b < 21) figure.add(pipe(hz(m + 12), spb * 0.4, "flute", rnd, { attack: 0.015, release: 0.14, chiff: 0.2 }), at(beat), loud * 0.4, i % 2 ? -0.6 : 0.6);
      if (b >= 13 && b < 20) figure.add(pipe(hz(m), spb * 0.44, "principal", rnd, { attack: 0.015, release: 0.12 }), at(beat), loud * 0.35, 0);
    });
    // The feet: a note that is felt more than heard.
    const root = midi(low);
    foot.add(pipe(hz(root), bar, "foot", rnd, { attack: 0.3, release: 0.6, chiff: 0 }), at(start), b < 4 ? 0.5 : 0.8);
    if (b >= 8 && b < 22) foot.add(pipe(hz(root + 12), bar, "foot", rnd, { attack: 0.2, release: 0.5, chiff: 0 }), at(start), 0.4);
    if (b >= 15 && b < 21) foot.add(pipe(hz(root + 12), bar, "reed", rnd, { attack: 0.25, release: 0.5 }), at(start), 0.22);
  });

  for (const note of lead) {
    const long = note.long * spb, m = note.midi, b = Math.floor(note.beat / BEATS);
    sung.add(pipe(hz(m), long, "principal", rnd, { attack: 0.12, release: 0.45 }), at(note.beat), note.vel * 0.7, -0.15);
    sung.add(pipe(hz(m), long, "flute", rnd, { attack: 0.16, release: 0.5 }), at(note.beat), note.vel * 0.7, 0.2);
    if (b >= 12 && b < 21) { sung.add(pipe(hz(m + 12), long, "principal", rnd, { attack: 0.12, release: 0.45 }), at(note.beat), note.vel * 0.28, 0.3); sung.add(pipe(hz(m - 12), long, "reed", rnd, { attack: 0.16, release: 0.4 }), at(note.beat), note.vel * 0.34, -0.3); }
  }
  // The clock: small, dry and near; every fifth one is lower.
  for (let k = 0; k < BARS * BEATS; k++) {
    const one = k % BEATS === 0;
    clock.add(struck(one ? 1480 : k % 2 ? 2350 : 2090, [[1, 0.5, 0.05], [2.7, 0.3, 0.025], [5.1, 0.16, 0.012]], { attack: 0.0004, click: 0.9, clickAt: 4600 }, rnd), at(k), one ? 0.95 : 0.7, k % 2 ? 0.16 : -0.16);
  }

  for (const [t, power] of [[soft, 0.3], [figure, 0.7], [sung, 0.7], [full, 1.3], [strings, 1.1], [foot, 0.5]]) t.shaped((i) => open(i) ** power);
  strings.through(() => biquad("high", 160, 0.7));
  const hall = room(mix(n, { soft: [soft, -24], full: [full, -23], figure: [figure, -25], sung: [sung, -22.5], strings: [strings, -27], clock: [clock, -40] }), { long: 6.2, dark: 0.3, size: 1.9, wait: 0.045 });
  hall.through(() => biquad("high", 110, 0.7));
  return mix(n, { soft: [soft, -26], full: [full, -24.5], figure: [figure, -26.5], sung: [sung, -24], strings: [strings, -28.5], foot: [foot, -24.5], clock: [clock, -38], hall: [hall, -23.5] });
}
