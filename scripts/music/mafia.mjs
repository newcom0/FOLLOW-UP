// Mafia, the first piece: the back room after midnight. A small jazz band of the forties: a double bass that walks, brushes
// on a snare, a piano far down in the room, and a trumpet with a mute that takes its time. Our own tune, in D minor.
// 76 beats a minute, swung, twenty-four bars of four: a verse, a verse, a bridge.
import { biquad, dice, hiss, hz, line, midi, mix, pluck, room, SR, struck, thump, Track, voice } from "./synth.mjs";

export const name = "mafia";
// D minor with its leading note, and the flat fifth and flat second that the band leans on.
export const scale = ["D", "E", "F", "G", "A", "Bb", "C", "C#", "Ab", "Eb", "B"];
const BPM = 76, BARS = 24, spb = 60 / BPM;

/** The bass's note, and the piano's four. */
const CHORDS = {
  Dm: ["D2", "F3", "A3", "C4", "E4"], Dm6: ["D2", "F3", "A3", "B3", "E4"], Gm: ["G1", "F3", "Bb3", "D4", "A4"], A7: ["A1", "G3", "C#4", "F4", "Bb4"],
  Bb: ["Bb1", "F3", "A3", "D4", "G4"], Eo: ["E2", "G3", "Bb3", "D4", "A4"], Eb: ["Eb2", "G3", "Bb3", "D4", "A4"], C7: ["C2", "E3", "Bb3", "D4", "A4"], F: ["F2", "E3", "A3", "C4", "G4"],
};
export const harmony = "Dm Dm6 Gm Gm Eo A7 Dm A7  Dm Dm6 Gm C7 F Bb Eo A7  Gm C7 F Bb Eb Eo A7 Dm6".split(/\s+/);
export const lead = [
  ...line("-/1 A4/1 D5/1.67! C#5/.33 | D5/.67 E5/.33 F5/2 -/1 | -/1 Bb4/1 D5/1.67! C5/.33 | Bb4/3 -/1 | -/.67 G4/.33 Bb4/1 A4/1 G4/1 | C#5/2.67! Bb4/.33 A4/1 | D5/3 -/1 | -/4"),
  ...line("-/1 A4/1 D5/1.67! C#5/.33 | D5/.67 F5/.33 A5/2! -/1 | -/.67 A5/.33 G5/1 F5/1 D5/1 | E5/2.67 D5/.33 C5/1 | A4/2 C5/1 E5/1 | D5/2.67! C5/.33 Bb4/1 | G4/1 Bb4/1 Ab4/.67! G4/.33 E4/1 | A4/3 -/1", 32),
  ...line("-/.67 D5/.33 F5/1.67! D5/.33 Bb4/1 | E5/2.67 C5/.33 Bb4/1 | A4/1 C5/1 E5/1.67! G5/.33 | F5/2 D5/1 -/1 | -/.67 Bb4/.33 D5/1 Eb5/1! D5/1 | G4/2.67 A4/.33 Bb4/1 | A4/1 C#5/1 E5/1 G4/1 | F4/3, -/1", 64),
];

export function render() {
  const n = Math.round(BARS * 4 * spb * SR), rnd = dice(1946), at = (beat) => beat * spb * SR, off = (ms) => (rnd() * 2 - 1) * ms * 0.001 * SR;
  const horn = new Track(n), piano = new Track(n), bass = new Track(n), brush = new Track(n), ride = new Track(n), kick = new Track(n), vinyl = new Track(n);

  // The bass walks: a note on every beat, on its way to the next chord's.
  harmony.forEach((c, bar) => {
    const [root, a, , , d] = CHORDS[c].map(midi), next = midi(CHORDS[harmony[(bar + 1) % BARS]][0]), low = root < 28 ? root + 12 : root, to = next < 28 ? next + 12 : next;
    const third = low + ((a - low) % 12), way = to > low ? to - 1 : to + 1;
    const walk = bar % 2 ? [low, low + 7, third, way] : [low, third, low + 7, way];
    walk.forEach((m, beat) => bass.add(pluck(hz(m), 1.15, { bright: 0.2, at: 0.24, ring: 1.5, soft: 0.48, noise: 0.22 }, rnd), at(bar * 4 + beat) + off(9), beat ? 0.85 : 1, -0.12));
    // Now and then a little step before the beat.
    if (bar % 4 === 3) bass.add(pluck(hz(way), 0.4, { bright: 0.22, at: 0.24, ring: 0.7, soft: 0.48, noise: 0.3 }, rnd), at(bar * 4 + 3.67) + off(5), 0.6, -0.12);

    // The piano answers where the trumpet breathes: two soft chords, never on the first beat.
    const key = (m, vel) => struck(hz(m) * 2 ** ((rnd() * 5 - 2.5) / 1200), [[1, 0.8, 2.3], [2.002, 0.32 * vel, 1.5], [3.006, 0.17 * vel, 1], [4.013, 0.1 * vel, 0.7], [5.02, 0.06 * vel, 0.45], [7.05, 0.03 * vel, 0.2]], { attack: 0.003, click: 0.05 * vel, clickAt: 1600 }, rnd);
    for (const [beat, vel] of bar % 2 ? [[0.67, 0.5], [2.67, 0.72]] : [[1.67, 0.7], [3, 0.42]]) for (const [k, m] of CHORDS[c].slice(1).map(midi).entries()) piano.add(key(m, vel), at(bar * 4 + beat) + off(7) + k * 0.006 * SR, vel, 0.45 - k * 0.1);
    // One high note alone at the end of a line.
    if (bar % 8 === 7) for (const [k, m] of [d + 12, d + 15, d + 12].entries()) piano.add(key(m, 0.5), at(bar * 4 + 1 + k * 0.67) + off(6), 0.4, 0.3);
  });

  // The trumpet, with its mute in: thin and near, most of its sound above the note itself.
  const mute = (p, f, open) => { let s = 0; const top = Math.min(20, Math.floor(8200 / f)); for (let k = 1; k <= top; k++) { const at_ = (k * f - 1750) / 900; s += (Math.sin(6.283185307 * k * p + k * 0.4) / k ** 0.75) * (0.34 + 1.05 * Math.exp(-at_ * at_)) * Math.exp(-(k - 1) * (0.2 - 0.13 * open)); } return s; };
  const phrases = [];
  for (const note of lead) { const l = phrases.at(-1); if (l && note.beat - (l.at(-1).beat + l.at(-1).long) < 0.1) l.push(note); else phrases.push([note]); }
  // It is late by a hair, as someone who has all night.
  for (const l of phrases) horn.add(voice(l, spb, { tone: mute, slide: 0.035, attack: 0.045, release: 0.13, tremble: 0.009, rate: 5.1, scoop: 0.045, breath: 0.05 }, rnd), at(l[0].beat) + 0.028 * SR, 0.4, 0.12);
  horn.through(() => { const a = biquad("high", 320, 0.7), b = biquad("low", 6200, 0.7); return (x) => b(a(x)); });

  // The brushes go round on the skin, and tap on two and four; the ride is only touched.
  const stir = (secs) => { const long = Math.round(secs * SR), out = new Float32Array(long), f = biquad("band", 2600, 0.5), g = biquad("low", 6500, 0.7); for (let i = 0; i < long; i++) out[i] = g(f(rnd() * 2 - 1)) * Math.sin((Math.PI * i) / long) ** 1.4; return out; };
  for (let b = 0; b < BARS * 4; b++) {
    brush.add(stir(spb * 0.95), at(b) + off(8), b % 2 ? 0.75 : 0.5, b % 2 ? 0.28 : 0.08);
    if (b % 2) brush.add(hiss(0.11, "band", 3000, 0.6, rnd), at(b) + off(6), 1.5, 0.2);
    ride.add(struck(5100, [[1, 0.2, 0.5], [1.34, 0.16, 0.4], [1.73, 0.12, 0.3], [2.4, 0.1, 0.25]], { attack: 0.001, click: 0.4, clickAt: 7600 }, rnd), at(b) + off(5), 0.55, -0.45);
    if (b % 2) ride.add(struck(5100, [[1, 0.2, 0.35], [1.34, 0.16, 0.3], [1.73, 0.12, 0.2]], { attack: 0.001, click: 0.3, clickAt: 7600 }, rnd), at(b + 0.67) + off(6), 0.4, -0.45);
    if (b % 4 === 0) kick.add(thump({ from: 95, to: 52, fall: 0.03, ring: 0.3, second: 0.15, skin: 0.1 }, rnd), at(b), 0.8);
  }
  // An old record: its dust, very far down.
  for (let k = 0; k < 420; k++) vinyl.add(hiss(0.002 + rnd() * 0.004, "band", 1800 + rnd() * 4200, 0.9, rnd), rnd() * n, 0.15 + rnd() ** 4, rnd() * 1.2 - 0.6);

  piano.through(() => biquad("low", 3600, 0.6));
  const dry = mix(n, { horn: [horn, -21], piano: [piano, -25.5], bass: [bass, -22], brush: [brush, -34], ride: [ride, -39], kick: [kick, -33] });
  const club = room(mix(n, { horn: [horn, -21], piano: [piano, -23], brush: [brush, -34], ride: [ride, -40], bass: [bass, -34] }), { long: 1.5, dark: 0.46, size: 0.9, wait: 0.014 });
  return mix(n, { dry: [dry, -18], club: [club, -27.5], vinyl: [vinyl, -48] });
}
