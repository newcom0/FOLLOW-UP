// Noir, the second piece: the lift. Somebody goes up who should not be there: a double bass on tiptoe, fingers that snap,
// plucked strings that answer, a low clarinet, and the bell of a floor now and then. Our own tune, in A minor.
// 108 beats a minute, twenty-eight bars of four.
import { biquad, dice, hiss, hz, line, midi, mix, pluck, room, SR, struck, thump, Track, voice } from "./synth.mjs";

export const name = "noir-lift";
// A minor with its leading note, and the steps between that make it creep.
export const scale = ["A", "B", "C", "D", "E", "F", "G", "G#", "Bb", "Eb", "C#"];
const BPM = 108, BARS = 28, spb = 60 / BPM;

/** The bass's walk in two bars: [beat, steps over the root]. */
const CREEP = [[0, 0], [1.5, 7], [2, 8], [2.5, 7], [4, 3], [5.5, 2], [6, 1], [6.5, 2], [7, -1]];
/** Two bars each: the root, and the notes that the strings pluck over it. */
export const harmony = "Am Am Am Am Dm Dm Am Am F F Am Am Am Am".split(" ");
const CHORDS = { Am: ["A1", "C4", "E4", "A4"], Dm: ["D2", "D4", "F4", "A4"], F: ["F1", "C4", "F4", "A4"], E: ["E1", "B3", "E4", "G#4"] };
export const lead = [
  ...line("-/1 E4/.5 A4/.5 C5/1.5 B4/.5 | A4/1 G#4/.5 A4/.5 E4/2 | -/1 E4/.5 A4/.5 Eb5/1.5 D5/.5 | C5/1 B4/.5 C5/.5 A4/2", 16),
  ...line("-/1 A4/.5 D5/.5 F5/1.5 E5/.5 | D5/1 C#5/.5 D5/.5 A4/2 | -/1 A4/.5 D5/.5 G#5/1.5 G5/.5 | F5/1 E5/.5 F5/.5 D5/2", 32),
  ...line("E5/1.5 D5/.5 C5/1 B4/1 | A4/3 -/1 | C5/1.5 B4/.5 Bb4/1 A4/1 | E4/3 -/1", 48),
  ...line("F4/1 A4/1 C5/1 F5/1 | E5/2 G#4/2 | A4/1 C5/1 F5/1 A5/1 | G#5/3 -/1", 64),
  ...line("-/1 E4/.5 A4/.5 C5/1.5 B4/.5 | A4/1 G#4/.5 A4/.5 E4/2 | -/1 E5/.5 D5/.5 C5/1.5 B4/.5 | Bb4/1 A4/.5 G#4/.5 A4/2 | -/4 | -/2 E4/1 G#4/1 | A4/4 | -/4", 80),
];

export function render() {
  const n = Math.round(BARS * 4 * spb * SR), rnd = dice(1931), at = (beat) => beat * spb * SR, off = (ms) => (rnd() * 2 - 1) * ms * 0.001 * SR;
  const reed = new Track(n), bass = new Track(n), strings = new Track(n), snaps = new Track(n), hat = new Track(n), kick = new Track(n), bell = new Track(n);
  /** Off the beat they are late by a third: it swings. */
  const swing = (beat) => beat + (beat % 1 === 0.5 ? 0.13 : 0);

  harmony.forEach((c, pair) => {
    const from = pair * 8;
    if (c === "F") {
      // The way up: F, then E, each for a bar, climbing by its own chord.
      for (const [k, key] of ["F", "E"].entries()) {
        const root = midi(CHORDS[key][0]) + 12;
        [0, 4, 7, 12].forEach((step, beat) => bass.add(pluck(hz(root + (key === "E" && step === 4 ? 4 : step)), 0.8, { bright: 0.26, at: 0.22, ring: 1, soft: 0.46, noise: 0.26 }, rnd), at(from + k * 4 + beat) + off(6), 0.8 + beat * 0.07, -0.1));
      }
    } else {
      const root = midi(CHORDS[c][0]);
      for (const [beat, step] of CREEP) bass.add(pluck(hz(root + step < 33 ? root + step + 12 : root + step), 0.55, { bright: 0.24, at: 0.22, ring: 0.8, soft: 0.46, noise: 0.28 }, rnd), at(from + swing(beat)) + off(5), beat % 4 ? 0.78 : 1, -0.1);
    }
    // The strings: short, together, where the bass is silent.
    for (const [k, beat] of (pair % 2 ? [1, 3.5, 5, 7.5] : [1, 3.5, 5]).entries()) {
      const chord = c === "F" && beat >= 4 ? CHORDS.E : CHORDS[c];
      chord.slice(1).forEach((m, i) => strings.add(pluck(hz(midi(m)), 0.32, { bright: 0.42, at: 0.13, ring: 0.42, soft: 0.4, noise: 0.3 }, rnd), at(from + swing(beat)) + off(7) + i * 0.004 * SR, 0.62 - k * 0.05, 0.5 - i * 0.32));
    }
  });

  // A clarinet low in its pipe: only every second overtone, and a little air.
  const pipe = (p, f, open) => { let s = 0; const top = Math.min(17, Math.floor(5200 / f)); for (let k = 1; k <= top; k += 2) s += (Math.sin(6.283185307 * k * p) / k ** 0.9) * Math.exp(-(k - 1) * (0.2 - 0.09 * open)); for (let k = 2; k <= 6; k += 2) s += (Math.sin(6.283185307 * k * p) / k) * 0.12; return s; };
  const phrases = [];
  for (const note of lead) { const l = phrases.at(-1); if (l && note.beat - (l.at(-1).beat + l.at(-1).long) < 0.1) l.push(note); else phrases.push([note]); }
  for (const l of phrases) reed.add(voice(l, spb, { tone: pipe, slide: 0.03, attack: 0.04, release: 0.11, tremble: 0.005, rate: 4.8, scoop: 0.02, breath: 0.035 }, rnd), at(l[0].beat) + 0.02 * SR, 0.45, 0.15);

  for (let b = 0; b < BARS * 4; b++) {
    if (b % 2) snaps.add(hiss(0.035, "band", 2100, 2.6, rnd), at(b) + off(4), 1.6, 0.34);
    hat.add(hiss(0.03, "high", 7600, 0.8, rnd), at(b) + off(4), b % 2 ? 0.7 : 0.4, -0.38);
    if (b % 4 === 3) hat.add(hiss(0.05, "high", 7000, 0.8, rnd), at(b + 0.63) + off(4), 0.5, -0.38);
    if (b % 8 === 0) kick.add(thump({ from: 88, to: 50, fall: 0.03, ring: 0.28, second: 0.15, skin: 0.08 }, rnd), at(b), 0.8);
  }
  // The bell of a floor: every fourth bar, one note; at the top, two.
  for (const [beat, notes] of [[15, ["E6"]], [47, ["E6"]], [79, ["E6", "C6"]], [111, ["E6"]]]) notes.forEach((m, k) => bell.add(struck(hz(midi(m)), [[1, 0.7, 1.4], [2.76, 0.22, 0.6], [5.4, 0.08, 0.2]], { attack: 0.001, click: 0.06, clickAt: 5200 }, rnd), at(beat + k * 0.5), 0.8, -0.2));

  reed.through(() => biquad("low", 4200, 0.6));
  const dry = mix(n, { reed: [reed, -21], bass: [bass, -20.5], strings: [strings, -26], snaps: [snaps, -34], hat: [hat, -42], kick: [kick, -33], bell: [bell, -36] });
  const shaft = room(mix(n, { reed: [reed, -22], strings: [strings, -23], snaps: [snaps, -29], bell: [bell, -30], hat: [hat, -42], bass: [bass, -36] }), { long: 2.1, dark: 0.38, size: 1.05, wait: 0.026 });
  return mix(n, { dry: [dry, -18], shaft: [shaft, -26] });
}
