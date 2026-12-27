// Babylon: an oud and a lyre in maqam Hijaz on D (D, E flat, F sharp, G, A, B flat, C), a reed flute in the middle part,
// a low drone and a soft frame drum. 72 beats a minute, sixteen bars of four: A, A again with the lyre, B, A.
import { biquad, dice, hiss, hz, line, midi, mix, pluck, room, SR, struck, thump, Track, voice } from "./synth.mjs";

export const name = "babylon";
export const scale = ["D", "Eb", "F#", "G", "A", "Bb", "C"];
const BPM = 72, BARS = 16, spb = 60 / BPM;

const A = "D4/1.5! Eb4/.5 F#4/1^ Eb4/.5 D4/.5 | Eb4/1^ F#4/.5 G4/.5 F#4/2~ | A4/1! G4/.5 F#4/.5 G4/.5^ F#4/.5 Eb4/1 | F#4/.5 Eb4/.5 D4/2~ A3/.5, C4/.5,";
const A2 = "D4/1! Eb4/.5 D4/.5 F#4/1^ G4/.5 F#4/.5 | Eb4/.5 F#4/.5 G4/.5 A4/.5 F#4/2~ | Bb4/1!^ A4/.5 G4/.5 A4/.5 G4/.5 F#4/1^ | G4/.5 F#4/.5 Eb4/.5^ C4/.5 D4/2~";
const B = "G3/.5, D4/.5, G4/.5, D4/.5, G3/.5, D4/.5, Bb3/.5, D4/.5, | D3/.5, A3/.5, D4/.5, A3/.5, D3/.5, A3/.5, F#4/.5, A3/.5, | G3/.5, D4/.5, G4/.5, D4/.5, C4/.5, G4/.5, Eb4/.5, C4/.5, | D3/.5, A3/.5, D4/.5, F#4/.5, G4/.5 F#4/.5 Eb4/.5^ C4/.5";
const A3 = "D4/1.5! Eb4/.5 F#4/1^ A4/.5 G4/.5 | F#4/1^ Eb4/.5 F#4/.5 G4/2~ | A4/1!^ G4/.5 F#4/.5 G4/.5 F#4/.5 Eb4/1^ | F#4/.5^ Eb4/.5 D4/1.5~ A3/.5, Bb3/.5, C4/.5,";
export const lead = [A, A2, B, A3].flatMap((t, i) => line(t, i * 16));
const NEY = "G4/.5 A4/.5 Bb4/1.5 A4/.5 G4/1 | A4/.5 Bb4/.5 C5/1 D5/2 | D5/1 C5/.5 Bb4/.5 A4/.5 Bb4/.5 A4/.5 G4/.5 | F#4/.5 G4/.5 A4/2.5 -/.5";
const ANSWER = "-/2 A4/.5, G4/.5, F#4/1, | Eb4/1, D4/2.5, -/.5";
export const ney = [...line(NEY, 32), ...line(ANSWER, 56)];
/** The lyre walks through open fifths under the tune: which one, bar by bar. */
const FIFTHS = ["D", "D", "G", "D", "D", "D", "G", "D", "G", "D", "G", "D", "D", "G", "G", "D"];
const WALK = { D: ["D3", "A3", "D4", "A4", "D5", "A4", "D4", "A3"], G: ["G2", "D3", "G3", "D4", "G4", "D4", "G3", "D3"] };

export function render() {
  const n = Math.round(BARS * 4 * spb * SR), rnd = dice(1959), at = (beat) => beat * spb * SR;
  const off = (ms) => (rnd() * 2 - 1) * ms * 0.001 * SR;
  const oud = new Track(n), lyre = new Track(n), drone = new Track(n), drum = new Track(n), flute = new Track(n);

  // Every string of an oud is two, a hair apart.
  const course = (m, when, vel, secs) => {
    for (const [cents, late, pan] of [[-2.5, 0, -0.18], [2.5, 0.004, 0.02]]) {
      const f = hz(m) * 2 ** (cents / 1200);
      oud.add(pluck(f, secs, { bright: 0.3 + vel * 0.6, at: 0.14, ring: 2.2, soft: 0.34, noise: 0.28 }, rnd), when + late * SR, vel * 0.5, pan);
    }
  };
  const up = (m) => { const s = scale.map((x) => midi(`${x}4`) % 12); let k = m + 1; while (!s.includes(k % 12)) k++; return k; };
  for (const note of lead) {
    const when = at(note.beat) + off(7), secs = Math.min(3.2, note.long * spb + 1.4);
    if (note.grace) course(up(note.midi), when - 0.075 * SR, note.vel * 0.45, 0.4);
    course(note.midi, when, note.vel * (0.94 + rnd() * 0.12), secs);
    if (note.vel === 1) course(note.midi - 12, when + 0.01 * SR, 0.5, secs + 0.6);
    // The plectrum goes back and forth on the long notes, softer first and then louder.
    if (note.tremolo) for (let k = 4, last = note.long * 8 - 2; k < last; k++) course(note.midi, at(note.beat + k / 8) + off(5), 0.16 + 0.2 * Math.sin((Math.PI * (k - 3)) / (last - 3)) + (k % 2 ? 0 : 0.05), 0.9);
  }
  oud.through(() => { const low = biquad("peak", 112, 2.2, 5), mid = biquad("peak", 245, 2.5, 4), box = biquad("peak", 560, 2, 2.5), end = biquad("low", 9500, 0.6); return (x) => end(box(mid(low(x)))); });

  for (let bar = 0; bar < BARS; bar++) {
    // It rests in the first part, so that its coming in is heard.
    const loud = bar < 4 ? 0.35 : bar < 8 ? 0.8 : bar < 12 ? 0.55 : 0.75;
    WALK[FIFTHS[bar]].forEach((name, k) => {
      if (bar < 4 && k % 4) return;
      lyre.add(pluck(hz(midi(name)), 3.6, { bright: 0.45, at: 0.36, ring: 4.5, soft: 0.24, noise: 0.12 }, rnd), at(bar * 4 + k / 2) + off(9), loud * (k % 4 === 0 ? 1 : 0.62 + rnd() * 0.16), 0.34 - k * 0.03);
    });
  }

  // The drone: tones that turn a whole number of times in the loop, each breathing at its own slow pace.
  const loop = n / SR, whole = (f) => Math.round(f * loop) / loop;
  for (const [note, loud] of [["D2", 0.7], ["A2", 0.55], ["D3", 0.6], ["A3", 0.22]])
    for (let k = 1; k <= 9; k++) {
      const f = whole(hz(midi(note)) * k), slow = 2 + Math.floor(rnd() * 5), p = rnd() * 6.28, q = rnd() * 6.28, g = (loud / k ** 1.45) * (k === 5 ? 0.35 : k % 2 ? 1 : 0.8);
      for (let i = 0; i < n; i++) {
        const t = i / SR, s = Math.sin(6.283185307 * f * t + p) * g, b = 6.283185307 * (slow / loop) * t;
        drone.L[i] += s * (0.62 + 0.38 * Math.sin(b + q));
        drone.R[i] += s * (0.62 + 0.38 * Math.sin(b + q + 1.4));
      }
    }

  // The frame drum: "dum" in the middle of the skin, "tek" at its edge, with its small rings.
  const dum = () => thump({ from: 128, to: 82, fall: 0.03, ring: 0.62, second: 0.42, skin: 0.35 }, rnd);
  const tek = () => struck(236, [[1, 0.5, 0.16], [1.59, 0.42, 0.12], [2.14, 0.32, 0.1], [2.65, 0.24, 0.07], [3.6, 0.16, 0.05]], { click: 0.8, clickAt: 3200 }, rnd);
  const rings = () => hiss(0.16, "high", 6200, 0.7, rnd);
  for (let bar = 0; bar < BARS; bar++) {
    const full = bar % 4 === 3, quiet = bar >= 8 && bar < 12;
    const beats = [[0, "d", 1], [1.5, "t", 0.5], [2, "d", quiet ? 0 : 0.55], [3, "t", 0.72], ...(quiet ? [] : [[1, "k", 0.22], [2.5, "k", 0.26], [3.5, "k", 0.24]]), ...(full ? [[3.25, "k", 0.3], [3.5, "t", 0.42], [3.75, "k", 0.36]] : [])];
    for (const [beat, what, vel] of beats) {
      if (!vel) continue;
      const when = at(bar * 4 + beat) + off(5);
      if (what === "d") drum.add(dum(), when, vel, 0.05);
      else drum.add(tek(), when, vel * 0.55, what === "k" ? -0.22 : 0.18);
      drum.add(rings(), when, vel * (what === "d" ? 0.05 : 0.09), 0.3);
    }
  }

  // The flute: mostly its own pure tone, with breath in it. Each line in one breath.
  const lines = [];
  for (const note of ney) { const l = lines.at(-1); if (l && note.beat - (l.at(-1).beat + l.at(-1).long) < 0.1) l.push(note); else lines.push([note]); }
  const tone = (p, f, open) => { const w = p * 6.283185307; return Math.sin(w) + (0.16 + 0.22 * open) * Math.sin(2 * w + 0.4) + (0.05 + 0.13 * open) * Math.sin(3 * w + 0.9) + 0.03 * Math.sin(4 * w); };
  for (const l of lines) flute.add(voice(l, spb, { tone, slide: 0.032, attack: 0.075, release: 0.13, tremble: 0.0095, rate: 4.9, scoop: 0.035, breath: 0.5 }, rnd), at(l[0].beat), 0.5, -0.08);

  const dry = mix(n, { oud: [oud, -20], lyre: [lyre, -26.5], flute: [flute, -21.5], drum: [drum, -26] });
  const hall = room(dry, { long: 2.6, dark: 0.42, size: 1.25, wait: 0.024 });
  return mix(n, { dry: [dry, -18], hall: [hall, -29], drone: [drone, -31] });
}
