// The galaxy, the one it begins with: the tide. A slow organ that is hardly there at first, waves that come and go under it
// ("this is the music I want", Yasser of a quiet organ that grows, 27 December 2026), and a line that climbs step by step
// until all the pipes stand open, and goes out with the water. The notes, the chords and the line are our own. In D minor, as the press sounds of the theme are,
// 60 beats a minute, twenty-two bars of four.
import { pipe } from "./galaxy.mjs";
import { biquad, dice, hz, line, midi, mix, room, saw, SR, Track } from "./synth.mjs";

export const name = "galaxy-tide";
export const scale = ["D", "E", "F", "G", "A", "Bb", "C"];
const BPM = 60, BARS = 22, BEATS = 4, spb = 60 / BPM, TAU = Math.PI * 2;

/** The foot's note, the hands' chord, and the notes that rock over it, six to a bar. */
const CHORDS = {
  Dm: ["D2", "A3 D4 F4", "D4 A4 F5 A4 D5 A4"], "Dm/C": ["C2", "A3 D4 F4", "C4 A4 F5 A4 D5 A4"], "Dm/A": ["A1", "A3 D4 F4", "A3 F4 D5 A4 F5 D5"], Bb: ["Bb1", "Bb3 D4 F4", "Bb3 F4 D5 A4 F5 D5"],
  "Gm/Bb": ["Bb1", "Bb3 D4 G4", "Bb3 G4 D5 Bb4 G5 D5"], Am: ["C2", "A3 C4 E4", "C4 A4 E5 A4 C5 A4"], "F/A": ["A1", "A3 C4 F4", "A3 F4 C5 A4 F5 C5"], Gm: ["G1", "Bb3 D4 G4", "G3 D4 Bb4 G4 D5 Bb4"],
  C: ["C2", "G3 C4 E4", "C4 G4 E5 C5 G5 E5"], F: ["F2", "A3 C4 F4", "F4 C5 A5 F5 C6 A5"], "C/E": ["E2", "G3 C4 E4", "E4 C5 G5 E5 C6 G5"], Dadd: ["D2", "A3 E4 F4", "D4 A4 E5 A4 F5 A4"],
};
export const harmony = "Dm Dm/C Bb Gm/Bb  Dm Am Bb F/A  Gm Dm/A Bb C  F C/E Dm Bb  Gm F/A Bb C  Dadd Dm".split(/\s+/);
export const lead = line(
  `A4/3, D5/1, | E5/4 | D5/2 A4/2 | C5/4 |
   Bb4/1 D5/3 | F5/3 E5/1 | D5/2 F5/2 | G5/4 |
   A5/3! G5/1 | E5/2 G5/2 | F5/3! A5/1 | D6/4! |
   C6/1 Bb5/3! | A5/2! C6/2 | Bb5/2 D5/2 | E5/3 G5/1 |
   F5/2, E5/2, | A4/4,`,
  16,
);
/** How much of the organ is open in each bar. */
const OPEN = [0.16, 0.18, 0.2, 0.23, 0.27, 0.3, 0.33, 0.37, 0.42, 0.47, 0.53, 0.6, 0.72, 0.8, 0.88, 0.96, 1, 0.98, 0.84, 0.62, 0.38, 0.22];

export function render() {
  const n = Math.round(BARS * BEATS * spb * SR), rnd = dice(2067), at = (beat) => beat * spb * SR, bar = BEATS * spb;
  const soft = new Track(n), full = new Track(n), rock = new Track(n), sung = new Track(n), foot = new Track(n), bows = new Track(n), water = new Track(n);
  const open = (i) => { const x = (i / n) * BARS, k = Math.floor(x), u = x - k; return OPEN[k] + (OPEN[(k + 1) % BARS] - OPEN[k]) * u * u * (3 - 2 * u); };

  harmony.forEach((c, b) => {
    const [low, hands, waves] = CHORDS[c], start = b * BEATS, held = hands.split(" ").map(midi), six = waves.split(" ").map(midi);
    held.forEach((m, k) => {
      const pan = (k - 1) * 0.45;
      // Each chord begins before the last one is gone: there is no edge between them.
      soft.add(pipe(hz(m), bar, "flute", rnd, { attack: 1.1, release: 1.5, chiff: 0.03 }), at(start) - 0.25 * SR, 0.5, pan);
      soft.add(pipe(hz(m - 12), bar, "flute", rnd, { attack: 1.2, release: 1.5, chiff: 0 }), at(start) - 0.25 * SR, 0.26, -pan);
      if (b >= 8 && b < 21) for (const [up, loud] of [[0, 0.5], [12, 0.3]]) full.add(pipe(hz(m + up), bar, "principal", rnd, { attack: 0.7, release: 1.1, chiff: 0.05 }), at(start), loud, pan * (up ? -1 : 1));
      if (b >= 12 && b < 20) for (const [up, loud] of [[19, 0.12], [24, 0.15]]) full.add(pipe(hz(m + up), bar, "principal", rnd, { attack: 0.6, release: 1, chiff: 0.05 }), at(start), loud, -pan);
      if (b >= 14 && b < 19) full.add(pipe(hz(m), bar, "reed", rnd, { attack: 0.8, release: 0.9 }), at(start), 0.22, pan);
      if (b >= 6 && b < 21) for (const side of [-1, 1]) {
        const long = Math.round((bar + 1.6) * SR), out = new Float32Array(long), s = saw(), f = hz(m + side * 0.06), dull = biquad("low", 1100, 0.6);
        s(0, rnd());
        for (let i = 0; i < long; i++) { const g = Math.min(1, i / (1.5 * SR)) * Math.min(1, (long - i) / (1.5 * SR)); out[i] = dull(s(f)) * g * g * (3 - 2 * g); }
        bows.add(out, at(start) - 0.4 * SR, 0.5, side * (0.8 - k * 0.2));
      }
    });
    // Up and down like water: six to a bar over its four beats, the third and the fifth the highest of each wave.
    if (b >= 2) six.forEach((m, i) => {
      const beat = start + (i * BEATS) / 6, loud = [0.6, 0.42, 0.62, 0.4, 0.56, 0.38][i] * (0.92 + rnd() * 0.16);
      rock.add(pipe(hz(m), spb * 0.62, "flute", rnd, { attack: 0.07, release: 0.55, chiff: 0.1 }), at(beat), loud, i % 2 ? 0.4 : -0.4);
      if (b >= 10 && b < 20) rock.add(pipe(hz(m + 12), spb * 0.5, "flute", rnd, { attack: 0.06, release: 0.5, chiff: 0.08 }), at(beat), loud * 0.34, i % 2 ? -0.6 : 0.6);
    });
    const root = midi(low);
    foot.add(pipe(hz(root), bar, "foot", rnd, { attack: 1, release: 1.3, chiff: 0 }), at(start) - 0.2 * SR, b < 3 ? 0.55 : 0.8);
    if (b >= 11 && b < 20) foot.add(pipe(hz(root + 12), bar, "foot", rnd, { attack: 0.8, release: 1.1, chiff: 0 }), at(start), 0.4);
  });

  for (const note of lead) {
    const long = note.long * spb, m = note.midi, b = Math.floor(note.beat / BEATS);
    sung.add(pipe(hz(m), long, "flute", rnd, { attack: 0.3, release: 0.9, chiff: 0.06 }), at(note.beat), note.vel * 0.8, 0.12);
    if (b >= 8) sung.add(pipe(hz(m), long, "principal", rnd, { attack: 0.3, release: 0.8, chiff: 0.04 }), at(note.beat), note.vel * 0.5, -0.2);
    if (b >= 12 && b < 20) for (const [up, kind, loud, pan] of [[12, "principal", 0.24, 0.35], [-12, "reed", 0.24, -0.35]]) sung.add(pipe(hz(m + up), long, kind, rnd, { attack: 0.3, release: 0.7, chiff: 0.04 }), at(note.beat), note.vel * loud, pan);
  }
  // The sea itself: a wave every two bars, that comes from one side and goes to the other.
  for (const [side, turn] of [[water.L, 0], [water.R, 0.9]]) for (let i = 0; i < n; i++) {
    const w = 0.5 + 0.5 * Math.sin((TAU * (BARS / 2) * i) / n + turn - 1.2);
    side[i] = (rnd() * 2 - 1) * (0.12 + 0.88 * w ** 3);
  }
  water.through(() => { const a = biquad("band", 420, 0.5), b = biquad("low", 1500, 0.6); return (x) => b(a(x)); });

  for (const [t, power] of [[soft, 0.45], [rock, 0.8], [sung, 0.75], [full, 1.2], [bows, 1.1], [foot, 0.6]]) t.shaped((i) => open(i) ** power);
  bows.through(() => biquad("high", 170, 0.7));
  const hall = room(mix(n, { soft: [soft, -23.5], full: [full, -24], rock: [rock, -26], sung: [sung, -23], bows: [bows, -26.5] }), { long: 7.4, dark: 0.32, size: 2.1, wait: 0.05 });
  hall.through(() => biquad("high", 110, 0.7));
  return mix(n, { soft: [soft, -25], full: [full, -25.5], rock: [rock, -29], sung: [sung, -24.5], bows: [bows, -28], foot: [foot, -24], water: [water, -40], hall: [hall, -22.5] });
}
