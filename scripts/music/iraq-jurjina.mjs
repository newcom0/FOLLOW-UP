// Iraq, the second piece: a dance of our own in jurjina, the rhythm in tens (three, two, two, three) of so many songs of
// Baghdad. A qanun, an oud, a reed pipe, a darbuka with quick fingers, a tambourine and clapping, in maqam Bayat on D (its
// E is half flat). A beat here is an eighth: thirty-two bars of ten. A, A with another turn, B higher, A together.
import { biquad, dice, hiss, hz, line, midi, mix, pluck, room, SR, struck, thump, Track, voice } from "./synth.mjs";

export const name = "iraq-jurjina";
export const scale = ["D", "Ed", "F", "G", "A", "Bb", "C"];
const BAR = 10, BARS = 32, spb = 0.19;

const A = "A4/3! G4/2 F4/2 G4/3 | A4/3! Bb4/2 A4/2 G4/3 | F4/3! G4/2 F4/1 Ed4/1 D4/3 | Ed4/3 F4/2 D4/2 D4/3 | A4/3! G4/2 F4/2 G4/3 | A4/2! Bb4/1 C5/2 Bb4/2 A4/3 | G4/2! F4/1 G4/2 F4/1 Ed4/1 F4/2 Ed4/1 |";
const TURN = "D4/1 F4/2! G4/2 A4/2 A4/3 | Bb4/2! A4/1 G4/2 A4/2 G4/2 F4/1 | G4/2! F4/1 Ed4/2 F4/2 G4/3 | F4/2! Ed4/1 D4/2 Ed4/2 D4/3 | D4/1 F4/2! G4/2 A4/2 A4/3 | C5/2! Bb4/1 A4/2 Bb4/2 A4/2 G4/1 | F4/2! G4/1 F4/2 Ed4/2 D4/1 Ed4/2 | D4/7! A4/3";
const HIGH = "D5/5! C5/2 Bb4/3 | A4/3 Bb4/2 C5/2 D5/3 | C5/2! Bb4/1 A4/2 G4/2 A4/3 | A4/10~ | G4/3! A4/2 Bb4/2 C5/3 | Bb4/2! A4/1 G4/2 A4/2 F4/3 | G4/2! F4/1 Ed4/2 F4/2 G4/3 | A4/7! G4/1 F4/1 G4/1";
export const lead = [`${A} D4/7! -/3`, TURN, HIGH, `${A} D4/10!`].flatMap((t, i) => line(t, i * 80));
/** The oud's low string, bar by bar. */
const FEET = "D D D D D F C D  D G C D D F C D  D F G D C F C D  D D D D D F C D".split(/\s+/);
const LOW = { D: ["D2", "A2", "D3"], F: ["F2", "C3", "F3"], G: ["G2", "D3", "G3"], C: ["C3", "G2", "C3"] };

export function render() {
  const n = Math.round(BARS * BAR * spb * SR), rnd = dice(1932), at = (beat) => beat * spb * SR, off = (ms) => (rnd() * 2 - 1) * ms * 0.001 * SR;
  const qanun = new Track(n), oud = new Track(n), reed = new Track(n), drum = new Track(n), fingers = new Track(n), rings = new Track(n), claps = new Track(n), bows = new Track(n);

  // Three strings to a note, and the octave below with the strong ones.
  const strings = (m, when, vel, secs) => {
    for (const [cents, late, pan] of [[-3, 0, 0.1], [0, 0.003, 0.25], [3.5, 0.006, 0.4]]) qanun.add(pluck(hz(m) * 2 ** (cents / 1200), secs, { bright: 0.6 + vel * 0.4, at: 0.11, ring: 1.7, soft: 0.22, noise: 0.16 }, rnd), when + late * SR, vel * 0.36, pan);
  };
  for (const note of lead) {
    const when = at(note.beat) + off(5), secs = Math.min(1.8, note.long * spb + 0.9);
    strings(note.midi + 12, when, note.vel, secs);
    if (note.vel === 1 || note.beat >= 240) strings(note.midi, when + 0.006 * SR, note.vel * 0.7, secs);
    // A long note is played again and again, as a qanun does it.
    if (note.tremolo || note.long >= 7) for (let k = 2; k < Math.min(note.long, 9) * 2; k++) strings(note.midi + 12, at(note.beat + k / 2) + off(5), 0.22 + 0.16 * Math.sin((Math.PI * k) / 18), 0.6);
  }

  FEET.forEach((foot, bar) => {
    const [one, five, up] = LOW[foot].map(midi), b = bar * BAR;
    for (const [beat, m, v] of [[0, one, 1], [3, up, 0.6], [5, five, 0.85], [7, up, 0.65], [9, one, 0.35]])
      for (const [cents, pan] of [[-2.5, -0.35], [2.5, -0.15]]) oud.add(pluck(hz(m) * 2 ** (cents / 1200), 1.1, { bright: 0.45, at: 0.14, ring: 1.3, soft: 0.36, noise: 0.28 }, rnd), at(b + beat) + off(5), v * 0.5, pan);
  });
  oud.through(() => { const low = biquad("peak", 118, 2, 4), box = biquad("peak", 420, 2, 3); return (x) => box(low(x)); });

  // The reed comes in for the high part and stays to the end.
  const pipe = (p, f, open) => { let s = 0; const top = Math.min(16, Math.floor(6500 / f)); for (let k = 1; k <= top; k++) s += (Math.sin(6.283185307 * k * p) / k ** 0.85) * (k % 2 ? 1 : 0.6) * Math.exp(-(k - 1) * (0.42 - 0.24 * open)); return s; };
  for (let from = 160; from < 320; from += 40) {
    const l = lead.filter((x) => x.beat >= from && x.beat < from + 40);
    for (const [cents, pan] of [[-6, -0.3], [6, -0.1]]) reed.add(voice(l.map((x) => ({ ...x, midi: x.midi + cents / 100 })), spb, { tone: pipe, slide: 0.02, attack: 0.026, release: 0.06, tremble: 0.009, rate: 5.8 + pan, scoop: 0.025, breath: 0.1 }, rnd), at(from), from < 240 ? 0.32 : 0.24, pan);
  }
  reed.through(() => { const nose = biquad("peak", 1300, 1.5, 4), top = biquad("low", 5600, 0.7); return (x) => top(nose(x)); });

  // Bowed strings hold the low note's octave from the second part on.
  const bow = (p, f) => { let s = 0; const top = Math.min(12, Math.floor(4600 / f)); for (let k = 1; k <= top; k++) s += Math.sin(6.283185307 * k * p + k * k * 0.6) / k ** 1.35; return s; };
  const held = FEET.slice(8).map((f, i) => ({ beat: 80 + i * BAR, long: BAR, midi: midi(LOW[f][0]) + (f === "C" ? 12 : 24), vel: 0.7 })).reduce((all, x) => { const was = all.at(-1); if (was?.midi === x.midi) was.long += BAR; else all.push(x); return all; }, []);
  for (const [cents, pan] of [[-8, -0.6], [8, 0.6]]) bows.add(voice(held.map((x) => ({ ...x, midi: x.midi + cents / 100 })), spb, { tone: bow, slide: 0.05, attack: 0.25, release: 0.25, tremble: 0.005, rate: 5 + pan * 0.4 }, rnd), at(80), 0.3, pan);

  const dum = () => thump({ from: 176, to: 98, fall: 0.026, ring: 0.42, second: 0.35, skin: 0.3 }, rnd);
  const tak = () => struck(410, [[1, 0.4, 0.1], [1.59, 0.42, 0.09], [2.3, 0.36, 0.07], [3.2, 0.26, 0.05], [4.4, 0.16, 0.04]], { click: 1, clickAt: 4200 }, rnd);
  const clap = () => { const out = new Float32Array(Math.round(0.2 * SR)); for (const [late, v] of [[0, 0.6], [0.011, 0.8], [0.021, 1]]) { const one = hiss(0.09, "band", 1500, 0.9, rnd), from = Math.round((late + rnd() * 0.004) * SR); for (let i = 0; i < one.length && i + from < out.length; i++) out[i + from] += one[i] * v; } return out; };
  for (let bar = 0; bar < BARS; bar++) {
    const b = bar * BAR, turn = bar % 8 === 7, full = bar >= 8;
    // Dum, tak, dum, tak: on the first, the fourth, the sixth and the eighth of the ten.
    for (const [beat, what, v] of [[0, "d", 1], [3, "t", 0.85], [5, "d", 0.8], [7, "t", 0.9]]) drum.add(what === "d" ? dum() : tak(), at(b + beat) + off(4), what === "d" ? v : v * 0.55, what === "d" ? 0 : 0.18);
    // The fingers fill what is between them, twice as fast at a turn.
    for (let k = 0; k < BAR * 2; k++) {
      const beat = k / 2;
      if ([0, 3, 5, 7].includes(beat) || (k % 2 && !(full && (turn ? beat > 7 : beat === 1.5 || beat === 8.5)))) continue;
      fingers.add(tak(), at(b + beat) + off(4), (turn && beat > 7 ? 0.3 + (beat - 7) * 0.12 : 0.24) * (0.85 + rnd() * 0.3), 0.34);
    }
    if (full) for (const [beat, v] of [[0, 0.5], [2, 0.3], [3, 0.9], [5, 0.5], [7, 1], [9, 0.35]]) rings.add(hiss(v > 0.8 ? 0.13 : 0.06, "high", 7000, 0.8, rnd), at(b + beat) + off(5), v, -0.4);
    if (bar >= 16) for (const beat of [3, 7]) for (const pan of [-0.5, 0.45]) claps.add(clap(), at(b + beat) + off(9), 0.7, pan);
  }

  const dry = mix(n, { qanun: [qanun, -20.5], oud: [oud, -23], reed: [reed, -23.5], drum: [drum, -23.5], fingers: [fingers, -32], rings: [rings, -36], claps: [claps, -32], bows: [bows, -32] });
  return mix(n, { dry: [dry, -18], hall: [room(dry, { long: 1.7, dark: 0.38, size: 1.05, wait: 0.02 }), -28.5] });
}
