// The galaxy, the second piece: weightless. Nothing pushes and nothing falls: glass that is made to sing with a wet finger,
// voices without words, single bright notes that answer each other from far away, and a very low breath under it all. In
// the scale of F with a raised fourth, 56 beats a minute, twenty bars of four.
import { biquad, dice, hz, line, midi, mix, pingPong, room, SR, struck, Track, voice } from "./synth.mjs";

export const name = "galaxy-drift";
export const scale = ["F", "G", "A", "B", "C", "D", "E"];
const BPM = 56, BARS = 20, spb = 60 / BPM, TAU = Math.PI * 2;

const CHORDS = {
  F: ["F1", "C3 E3 A3 B3 E4"], G: ["F1", "B2 D3 G3 A3 D4"], Am: ["A1", "C3 E3 G3 B3 E4"], Em: ["E2", "B2 D3 G3 B3 E4"],
  C: ["C2", "C3 E3 G3 B3 D4"], Dm: ["D2", "C3 F3 A3 C4 E4"],
};
/** A chord for every two bars. */
export const harmony = "F G Am Em F C Dm Am F G".split(" ");
export const lead = line(
  `E5/3 B4/1 | A4/4 | D5/3 G5/1 | E5/4 |
   C5/2 E5/2 | G5/3 E5/1 | B4/4, | -/4 |
   A4/1 B4/1 E5/2 | A5/4! | G5/2 E5/2 | D5/3 C5/1 |
   F5/3 E5/1 | C5/4 | B4/2 E5/2, | A4/4, | E5/4, | -/4`,
  8,
);

export function render() {
  const n = Math.round(BARS * 4 * spb * SR), rnd = dice(4242), at = (beat) => beat * spb * SR;
  const glass = new Track(n), choir = new Track(n), sung = new Track(n), stars = new Track(n), deep = new Track(n), wind = new Track(n);

  // Glass: almost one pure tone, that trembles slowly and takes its time to come and go.
  const bowl = (f, secs) => {
    const long = Math.round((secs + 3) * SR), out = new Float32Array(long), beat = 0.23 + rnd() * 0.5, turn = rnd() * 6, w = (TAU * f) / SR, off = 1 + (rnd() - 0.5) * 0.0024;
    for (let i = 0; i < long; i++) {
      const t = i / SR, g = Math.min(1, t / 2.4) * Math.min(1, (long - i) / (2.8 * SR));
      out[i] = (Math.sin(w * i) + 0.7 * Math.sin(w * off * i + 1) + 0.13 * Math.sin(2.003 * w * i) + 0.05 * Math.sin(3.01 * w * i)) * g * g * (3 - 2 * g) * (0.78 + 0.22 * Math.sin(TAU * beat * t + turn));
    }
    return out;
  };
  // A voice on "oo" that opens to "ah": the tones of a throat, those near its two resonances the loudest.
  const throat = (p, f, open) => {
    const first = 330 + 330 * open, second = 820 + 330 * open;
    let s = 0;
    for (let k = 1; k * f < 3400; k++) { const h = k * f; s += Math.sin(TAU * k * p) * (1 / (1 + ((h - first) / 130) ** 2) + 0.45 / (1 + ((h - second) / 160) ** 2) + 0.06 / k); }
    return s;
  };
  harmony.forEach((c, k) => {
    const [low, held] = CHORDS[c], start = k * 8, notes = held.split(" ").map(midi), long = 8 * spb, full = [0.6, 0.7, 0.85, 0.9, 1, 1, 1, 0.9, 0.75, 0.6][k];
    notes.forEach((m, i) => {
      const pan = (i % 2 ? 1 : -1) * (0.25 + i * 0.14);
      glass.add(bowl(hz(m), long), at(start), 0.5 * full, pan);
      if (i > 1) glass.add(bowl(hz(m + 12), long), at(start), 0.17 * full, -pan);
      if (k > 0 && i < 4) for (const side of [-1, 1]) choir.add(voice([{ beat: 0, long: 7.7, midi: m + side * 0.05, vel: 0.62 + 0.3 * full }], spb, { tone: throat, attack: 1.5, release: 1.1, tremble: 0.004, rate: 4.4 + rnd() * 0.8, breath: 0.12 }, rnd), at(start), 0.3 * full, side * (0.3 + i * 0.15));
    });
    // Under it a breath, once every two bars.
    const size = Math.round((long + 2) * SR), sub = new Float32Array(size), f = hz(midi(low));
    for (let i = 0; i < size; i++) { const g = Math.min(1, i / (2 * SR)) * Math.min(1, (size - i) / (2 * SR)); sub[i] = (Math.sin((TAU * f * i) / SR) + 0.35 * Math.sin((TAU * 2 * f * i) / SR) + 0.12 * Math.sin((TAU * 3 * f * i) / SR)) * g * (0.7 + 0.3 * Math.sin((Math.PI * i) / size)); }
    deep.add(sub, at(start), 1);
    // Far away small lights answer each other, on the notes of the moment.
    for (let i = 0; i < 9; i++) {
      const m = notes[1 + Math.floor(rnd() * 4)] + 24 + (rnd() < 0.3 ? 12 : 0), when = start + Math.floor(rnd() * 16) / 2 + rnd() * 0.05;
      stars.add(struck(hz(m), [[1, 0.6, 2.6], [2.76, 0.12, 0.9], [5.4, 0.06, 0.3]], { attack: 0.004 }, rnd), at(when), 0.18 + rnd() * 0.4, rnd() * 1.7 - 0.85);
    }
  });

  // The line: a glass that slides from note to note.
  const phrases = [];
  for (const note of lead) { const l = phrases.at(-1); if (l && note.beat - (l.at(-1).beat + l.at(-1).long) < 0.1) l.push(note); else phrases.push([note]); }
  const singing = (p, f, open) => Math.sin(TAU * p) + (0.2 + 0.2 * open) * Math.sin(TAU * 2 * p) + 0.1 * open * Math.sin(TAU * 3 * p);
  for (const l of phrases) for (const [cents, pan] of [[-5, -0.35], [5, 0.35]]) sung.add(voice(l.map((x) => ({ ...x, midi: x.midi + cents / 100 })), spb, { tone: singing, slide: 0.12, attack: 0.4, release: 0.9, tremble: 0.005, rate: 4.2 + pan * 0.4, breath: 0.08 }, rnd), at(l[0].beat), 0.4, pan);

  // The wind between the stars, that there is not.
  const loop = n / SR;
  for (const [side, turn] of [[wind.L, 0], [wind.R, 1.7]]) for (let i = 0; i < n; i++) side[i] = (rnd() * 2 - 1) * (0.55 + 0.45 * Math.sin((TAU * 3 * i) / SR / loop + turn));
  wind.through(() => { const a = biquad("band", 520, 0.8), b = biquad("low", 1400, 0.6); return (x) => b(a(x)); });

  for (const t of [glass, choir]) t.through(() => biquad("high", 120, 0.7));
  const echo = pingPong(mix(n, { stars: [stars, -26], sung: [sung, -27] }), spb * 1.5, { back: 0.55, dull: 3000 });
  const hall = room(mix(n, { glass: [glass, -25], choir: [choir, -23], sung: [sung, -24], stars: [stars, -27], echo: [echo, -30] }), { long: 7.5, dark: 0.26, size: 2.1, wait: 0.05 });
  hall.through(() => biquad("high", 120, 0.7));
  return mix(n, { glass: [glass, -25], choir: [choir, -26], sung: [sung, -25], stars: [stars, -32], deep: [deep, -25.5], wind: [wind, -43], echo: [echo, -31], hall: [hall, -23.5] });
}
