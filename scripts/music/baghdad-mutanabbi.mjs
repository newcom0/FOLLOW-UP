// Baghdad, the second piece: a morning in Mutanabbi Street, with its books and its coffee houses. Lighter than the evening
// on the river, on the same D: maqam Kurd (D, E flat, F, G, A, B flat, C). A santur, an oud, a joza, a darbuka and a
// tambourine; the rhythm is maqsum. 100 beats a minute, thirty-two bars of four: A A2, A A2 together, B B2, A A2.
import { biquad, dice, hiss, hz, line, midi, mix, pluck, room, SR, struck, thump, Track, voice } from "./synth.mjs";

export const name = "baghdad-mutanabbi";
export const scale = ["D", "Eb", "F", "G", "A", "Bb", "C"];
const BPM = 100, BARS = 32, spb = 60 / BPM;

const A = "A4/1! G4/.5 F4/.5 G4/.5 A4/.5 Bb4/1 | A4/.5! G4/.5 F4/.5 Eb4/.5 F4/1 G4/1 | F4/1! Eb4/.5 D4/.5 Eb4/.5 F4/.5 G4/1 | F4/.5! Eb4/.5 D4/2 -/1";
const A2 = "A4/1! G4/.5 F4/.5 G4/.5 A4/.5 Bb4/1 | C5/.5! Bb4/.5 A4/.5 G4/.5 A4/2 | Bb4/.5! A4/.5 G4/.5 F4/.5 G4/.5 F4/.5 Eb4/.5 F4/.5 | Eb4/.5! F4/.5 D4/2 -/1";
const B = "D5/1! C5/.5 D5/.5 Eb5/1 D5/1 | C5/.5! Bb4/.5 C5/.5 D5/.5 C5/2 | Bb4/1! A4/.5 Bb4/.5 C5/1 Bb4/1 | A4/.5! G4/.5 A4/.5 Bb4/.5 A4/2";
const B2 = "G4/.5! A4/.5 Bb4/.5 C5/.5 D5/1 C5/1 | Bb4/.5! A4/.5 G4/.5 F4/.5 G4/1 A4/1 | F4/.5! G4/.5 F4/.5 Eb4/.5 F4/.5 Eb4/.5 D4/.5 C4/.5 | Eb4/1! D4/2 F4/1";
const LAST = "A4/1! G4/.5 F4/.5 G4/.5 A4/.5 Bb4/1 | C5/.5! Bb4/.5 A4/.5 G4/.5 A4/2 | Bb4/.5! A4/.5 G4/.5 F4/.5 G4/.5 F4/.5 Eb4/.5 C4/.5 | Eb4/.5! D4/3.5";
export const lead = [A, A2, A, A2, B, B2, A, LAST].flatMap((t, i) => line(t, i * 16));
const ROUND = "D Eb Eb D  D F Gm D".split(/\s+/), HIGH = "Bb F Gm D  Gm Eb Eb D".split(/\s+/);
const FEET = [...ROUND, ...ROUND, ...HIGH, ...ROUND];
const CHORD = { D: ["D3", "A3", "D4"], Eb: ["Eb3", "Bb3", "Eb4"], F: ["F3", "C4", "F4"], Gm: ["G3", "D4", "G4"], Bb: ["Bb2", "F3", "Bb3"] };

export function render() {
  const n = Math.round(BARS * 4 * spb * SR), rnd = dice(1932), at = (beat) => beat * spb * SR, off = (ms) => (rnd() * 2 - 1) * ms * 0.001 * SR;
  const santur = new Track(n), oud = new Track(n), feet = new Track(n), joza = new Track(n), drum = new Track(n), fingers = new Track(n), rings = new Track(n);
  const strike = (m, when, vel, pan) => {
    for (const [cents, late] of [[-4, 0], [0, 0.002], [4, 0.004]]) santur.add(struck(hz(m) * 2 ** (cents / 1200), [[1, 0.5, 1.4], [2.003, 0.3, 0.9], [3.01, 0.18, 0.6], [4.03, 0.11, 0.42], [5.06, 0.07, 0.3], [7.1, 0.035, 0.14]], { click: 0.2, clickAt: 4200 }, rnd), when + late * SR, vel * 0.32, pan);
  };
  const course = (track, m, when, vel, secs, pan) => {
    for (const [cents, late] of [[-2.5, 0], [2.5, 0.004]]) track.add(pluck(hz(m) * 2 ** (cents / 1200), secs, { bright: 0.34 + vel * 0.5, at: 0.14, ring: 1.5, soft: 0.34, noise: 0.26 }, rnd), when + late * SR, vel * 0.5, pan + cents * 0.03);
  };

  for (const note of lead) {
    const part = Math.floor(note.beat / 16), when = at(note.beat) + off(5), secs = Math.min(1.9, note.long * spb + 0.8);
    // First the santur alone, then the oud with it; in the high part they ask and answer.
    if (part < 4 || part > 5 || Math.floor(note.beat / 4) % 2 === 1) {
      strike(note.midi + 12, when, note.vel, 0.28);
      if (note.long >= 2) for (let k = 2; k < note.long * 4; k++) strike(note.midi + 12, at(note.beat + k / 4) + off(4), 0.2 + 0.16 * Math.sin((Math.PI * k) / (note.long * 4)), 0.28);
    }
    if (part > 1 && (part < 4 || part > 5 || Math.floor(note.beat / 4) % 2 === 0)) {
      course(oud, note.midi, when, note.vel * 0.95, secs, -0.22);
      if (note.vel === 1) course(oud, note.midi - 12, when + 0.008 * SR, 0.42, secs, -0.22);
    }
  }
  oud.through(() => { const a = biquad("peak", 118, 2, 4), b = biquad("peak", 420, 2, 3); return (x) => b(a(x)); });

  FEET.forEach((foot, bar) => {
    const [one, five, high] = CHORD[foot].map(midi);
    for (const [beat, m, v] of [[0, one, 1], [1, high, 0.42], [1.5, five, 0.5], [2, one, 0.8], [3, high, 0.45], [3.5, five, 0.4]]) course(feet, m - 12, at(bar * 4 + beat) + off(5), v * 0.8, 0.9, -0.05);
  });

  const bow = (p, f, open) => { let s = 0; const top = Math.min(18, Math.floor(7200 / f)); for (let k = 1; k <= top; k++) s += (Math.sin(6.283185307 * k * p + k * k * 0.5) / k ** 0.95) * Math.exp(-(k - 1) * (0.25 - 0.13 * open)); return s; };
  for (const [from, loud] of [[64, 0.36], [80, 0.38], [96, 0.24], [112, 0.26]]) joza.add(voice(lead.filter((x) => x.beat >= from && x.beat < from + 16), spb, { tone: bow, slide: 0.026, attack: 0.04, release: 0.09, tremble: 0.009, rate: 5.5, scoop: 0.03, breath: 0.06 }, rnd), at(from), loud, 0.08);
  joza.through(() => { const a = biquad("peak", 560, 2.4, 5), b = biquad("peak", 1450, 2, 4), c = biquad("low", 5600, 0.7); return (x) => c(b(a(x))); });

  const dum = () => thump({ from: 170, to: 96, fall: 0.026, ring: 0.42, second: 0.35, skin: 0.3 }, rnd);
  const tak = () => struck(405, [[1, 0.4, 0.1], [1.59, 0.42, 0.09], [2.3, 0.36, 0.07], [3.2, 0.26, 0.05], [4.4, 0.16, 0.04]], { click: 0.9, clickAt: 4200 }, rnd);
  for (let bar = 0; bar < BARS; bar++) {
    const b = bar * 4, full = bar >= 8, turn = bar % 8 === 7;
    // Maqsum: dum tak, tak, dum, tak.
    for (const [beat, what, v] of [[0, "d", 1], [0.5, "t", 0.72], [1.5, "t", 0.8], [2, "d", 0.85], [3, "t", 0.85]]) if (full || beat === 0 || beat === 2 || beat === 3) drum.add(what === "d" ? dum() : tak(), at(b + beat) + off(4), what === "d" ? v : v * 0.52, what === "d" ? 0 : 0.18);
    if (full) for (let k = 0; k < 16; k++) if (![0, 2, 6, 8, 12].includes(k) && (k % 2 === 0 || (turn && k > 11))) fingers.add(tak(), at(b + k / 4) + off(4), (turn && k > 11 ? 0.42 : 0.26) * (0.85 + rnd() * 0.3), 0.34);
    if (full) for (const [beat, v] of [[0, 0.4], [1, 0.3], [1.5, 0.9], [2.5, 0.3], [3, 1], [3.5, 0.35]]) rings.add(hiss(v > 0.8 ? 0.12 : 0.055, "high", 7000, 0.8, rnd), at(b + beat) + off(5), v, -0.4);
  }

  const dry = mix(n, { santur: [santur, -20.5], oud: [oud, -21.5], feet: [feet, -24.5], joza: [joza, -23], drum: [drum, -24], fingers: [fingers, -32.5], rings: [rings, -36] });
  return mix(n, { dry: [dry, -18], hall: [room(dry, { long: 1.6, dark: 0.4, size: 1, wait: 0.018 }), -28.5] });
}
