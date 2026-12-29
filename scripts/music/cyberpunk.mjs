// Cyberpunk: night music for machines in E minor. A running arpeggio, a bass, a wide pad that ducks under the kick drum,
// soft drums and, the second time, a tune. 100 beats a minute, twenty-four bars of four: A, A with the tune, B, back.
import { biquad, dice, hiss, hz, line, midi, mix, pingPong, room, saw, SR, sweep, thump, Track, voice } from "./synth.mjs";

export const name = "cyberpunk";
// E minor, with D sharp in the chord of B that leads back to it.
export const scale = ["E", "F#", "G", "A", "B", "C", "D", "D#"];
const BPM = 100, BARS = 24, spb = 60 / BPM;

const CHORDS = {
  Em: ["E2", "B3", "E4", "G4", "F#4"], C: ["C2", "C4", "E4", "G4", "B3"], Am: ["A1", "A3", "C4", "E4", "B3"], D: ["D2", "A3", "D4", "F#4", "E4"],
  B: ["B1", "B3", "D#4", "F#4", "A3"], G: ["G1", "B3", "D4", "G4", "A4"],
};
export const harmony = "Em C Am D Em C Am D  Em C Am D Em C Am B  C D Em G  C D Em B".split(/\s+/);
export const lead = [
  ...line("E5/1.5! F#5/.5 G5/2 | G5/.5 F#5/.5 E5/1 E5/1 D5/1 | C5/1.5 D5/.5 E5/2 | D5/1 A4/1 F#5/2 | G5/1.5! A5/.5 B5/2 | A5/.5 G5/.5 E5/1 G5/2 | E5/1 C5/1 A4/1 C5/1 | B4/1.5 D#5/.5 F#5/2", 32),
  ...line("E5/3 G5/1 | F#5/3 D5/1 | E5/2 B4/1.5 -/.5 | D5/1 E5/1 D5/1 B4/1", 64),
];
/** Which note of the chord each sixteenth of the arpeggio plays (0: a rest; over 4: an octave higher). */
const RUN = [1, 2, 3, 5, 3, 2, 6, 3, 1, 2, 5, 3, 7, 5, 3, 2];

export function render() {
  const n = Math.round(BARS * 4 * spb * SR), rnd = dice(2077), at = (beat) => beat * spb * SR;
  const bass = new Track(n), arp = new Track(n), pad = new Track(n), tune = new Track(n), kick = new Track(n), snare = new Track(n), hats = new Track(n);
  const calm = (bar) => bar >= 16 && bar < 20;

  // One note of a synthesizer: saws a hair apart through a filter that closes.
  const synth = (m, secs, { saws = [0], from, to, close, ring = 0.2, attack = 0.004, release = 0.05, sub = 0 }) => {
    const long = Math.round((secs + release) * SR), out = new Float32Array(long), f = hz(m), pass = sweep(), waves = saws.map((c) => { const s = saw(); s(0, rnd()); return [s, f * 2 ** (c / 1200)]; });
    for (let i = 0; i < long; i++) {
      const t = i / SR;
      let x = 0;
      for (const [s, g] of waves) x += s(g);
      x = x / Math.sqrt(waves.length) + (sub ? sub * Math.sin(6.283185307 * f * t) : 0);
      const g = Math.min(1, t / attack) * Math.min(1, (long - i) / (release * SR));
      out[i] = pass(x, to + (from - to) * Math.exp(-t / close), ring) * g;
    }
    return out;
  };

  harmony.forEach((c, bar) => {
    const [root, ...up] = CHORDS[c].map(midi), b = bar * 4;
    // Brighter as the piece goes on, and dark again at the end, where it begins again.
    const open = calm(bar) ? 0.55 : [0.6, 0.75, 1, 1.1, 0.8, 0.7][Math.floor(bar / 4)];
    // The bass: eighths, the octave on the off-beats of the last beat.
    if (!calm(bar)) for (let k = 0; k < 8; k++) bass.add(synth(root + (k === 5 || k === 7 ? 12 : 0), spb * 0.42, { saws: [-4, 4], from: 900 * open, to: 170, close: 0.09, ring: 0.25, sub: 0.8, release: 0.04 }), at(b + k / 2), k % 2 ? 0.78 : 1);
    else bass.add(synth(root, spb * 3.7, { saws: [-5, 5], from: 420, to: 150, close: 1.2, sub: 0.6, attack: 0.05, release: 0.3 }), at(b), 0.9);
    RUN.forEach((k, i) => {
      const m = up[(k - 1) % 4] + (k > 4 ? 12 : 0);
      arp.add(synth(m, spb * 0.17, { saws: [-6, 6], from: 5200 * open + (i % 4 ? 0 : 900), to: 520, close: 0.06, ring: 0.42, release: 0.09 }), at(b + i / 4), i % 4 ? 0.62 : 0.9, i % 2 ? 0.3 : -0.3);
    });
    up.slice(0, 3).forEach((m, k) => {
      for (const side of [-1, 1]) pad.add(synth(m, spb * 3.75, { saws: [-13, -5, 0, 6, 12].map((x) => x * side + side), from: 700, to: 1500 * open, close: 1.1, ring: 0.08, attack: 0.28, release: 0.75 }), at(b), 0.6, side * (0.75 - k * 0.12));
    });
  });

  // The tune: one voice with an open, hollow tone that slides between its notes.
  const parts = [];
  for (const note of lead) { const l = parts.at(-1); if (l && note.beat - (l.at(-1).beat + l.at(-1).long) < 0.1 && note.beat !== 64) l.push(note); else parts.push([note]); }
  const hollow = (p, f, open) => { let s = 0; const top = Math.min(16, Math.floor(6500 / f)); for (let k = 1; k <= top; k++) s += (Math.sin(6.283185307 * k * p) / k) * (k % 2 ? 1 : 0.55) * Math.exp(-(k - 1) * (0.34 - 0.18 * open)); return s; };
  for (const l of parts) for (const c of [-0.06, 0.06]) tune.add(voice(l.map((x) => ({ ...x, midi: x.midi + c })), spb, { tone: hollow, slide: 0.03, attack: 0.022, release: 0.12, tremble: 0.0085, rate: 5.4 }, rnd), at(l[0].beat), 0.3, c * 5);

  const hits = [];
  for (let bar = 0; bar < BARS; bar++) {
    const b = bar * 4;
    for (let beat = 0; beat < 4; beat++) {
      if (!calm(bar) || beat === 0) { hits.push(b + beat); kick.add(thump({ from: 190, to: 50, fall: 0.026, ring: 0.36, second: 0.05, skin: 0.5 }, rnd), at(b + beat), 1); }
      if (bar >= 4 && !calm(bar) && beat % 2) {
        snare.add(hiss(0.2, "band", 2100, 0.6, rnd), at(b + beat), 1.6, 0.05);
        snare.add(thump({ from: 260, to: 178, fall: 0.02, ring: 0.14, second: 0.6, skin: 0.2 }, rnd), at(b + beat), 0.5);
      }
      if (bar >= 2 && !calm(bar)) for (const [k, v] of [[0, 0.3], [0.25, 0.22], [0.5, 0.9], [0.75, 0.3]]) hats.add(hiss(k === 0.5 ? 0.09 : 0.035, "high", 8200, 0.8, rnd), at(b + beat + k), v * (0.9 + rnd() * 0.2), -0.25);
    }
    // A short roll into the next part.
    if (bar === 7 || bar === 15 || bar === 19) for (const [k, v] of [[3, 0.5], [3.25, 0.6], [3.5, 0.75], [3.75, 0.95]]) snare.add(hiss(0.12, "band", 1900, 0.7, rnd), at(b + k), v, 0.15);
  }
  // Everything steps back for a moment when the kick drum comes.
  const last = new Float32Array(n).fill(9);
  for (const h of hits) { const s = Math.round(at(h)); for (let i = 0; i < spb * 4 * SR; i++) { const j = (s + i) % n; if (i / SR < last[j]) last[j] = i / SR; else if (i) break; } }
  const duck = (deep) => (i) => 1 - deep * Math.exp(-Math.max(0, last[i] - 0.03) / 0.13) * Math.min(1, last[i] / 0.006 + 0.25);
  pad.shaped(duck(0.72));
  bass.shaped(duck(0.55));
  arp.shaped(duck(0.3));
  // The low end belongs to the bass and the kick drum.
  for (const t of [pad, arp]) t.through(() => biquad("high", 170, 0.7));
  bass.through(() => (x) => Math.tanh(x * 2.2) * 0.6);

  const echo = pingPong(mix(n, { arp: [arp, -24], tune: [tune, -23] }), spb * 0.75, { back: 0.45, dull: 3000 });
  const hall = room(mix(n, { pad: [pad, -24], tune: [tune, -23], snare: [snare, -24], arp: [arp, -27] }), { long: 2.4, dark: 0.3, size: 1.2, wait: 0.02 });
  return mix(n, { bass: [bass, -23], kick: [kick, -25], pad: [pad, -25], arp: [arp, -26], tune: [tune, -22.5], snare: [snare, -27], hats: [hats, -31.5], echo: [echo, -31], hall: [hall, -30] });
}
