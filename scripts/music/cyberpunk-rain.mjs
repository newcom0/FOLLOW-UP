// Cyberpunk, the second piece: rain on the wires. Slow and wide: a low brass of old synthesizers, an electric piano, a deep
// bass, half a beat, and the rain. In E minor like the first. 72 beats a minute, twenty bars of four.
import { biquad, dice, hiss, hz, line, midi, mix, pingPong, room, saw, SR, struck, sweep, thump, Track, voice } from "./synth.mjs";

export const name = "cyberpunk-rain";
export const scale = ["E", "F#", "G", "A", "B", "C", "D", "D#"];
const BPM = 72, BARS = 20, spb = 60 / BPM;

const CHORDS = {
  Em: ["E1", "E3", "B3", "D4", "G4"], C: ["C2", "E3", "B3", "C4", "G4"], G: ["G1", "D3", "B3", "D4", "A4"], D: ["D2", "F#3", "A3", "D4", "E4"],
  Am: ["A1", "E3", "A3", "C4", "G4"], B: ["B1", "D#3", "A3", "B3", "F#4"],
};
export const harmony = "Em C G D  Em C Am B  Em C G D  Am C Em D  C D Em Em".split(/\s+/);
export const lead = [
  ...line("B4/3! G4/1 | C5/2 B4/1 G4/1 | A4/3 E4/1 | F#4/2 D#4/1.5 -/.5", 16),
  ...line("B4/1.5! D5/.5 E5/2 | G5/1.5! F#5/.5 E5/2 | D5/3 B4/1 | A4/2 F#4/1.5 -/.5", 32),
  ...line("C5/1.5! B4/.5 A4/2 | E5/1.5! D5/.5 C5/2 | B4/4 | A4/2 F#4/1.5 -/.5 | E4/2, G4/2, | F#4/4, | E4/4,", 48),
];

export function render() {
  const n = Math.round(BARS * 4 * spb * SR), rnd = dice(2049), at = (beat) => beat * spb * SR, off = (ms) => (rnd() * 2 - 1) * ms * 0.001 * SR;
  const pad = new Track(n), keys = new Track(n), brass = new Track(n), deep = new Track(n), kick = new Track(n), snare = new Track(n), hats = new Track(n), rain = new Track(n), drops = new Track(n);

  // Saws a hair apart that open slowly and close again: one note of the wide chord.
  const wide = (m, secs, open) => {
    const long = Math.round((secs + 1.6) * SR), out = new Float32Array(long), f = hz(m), pass = sweep(), waves = [-11, -4, 5, 12].map((c) => { const s = saw(); s(0, rnd()); return [s, f * 2 ** (c / 1200)]; });
    for (let i = 0; i < long; i++) {
      const t = i / SR, u = Math.min(1, t / secs), g = Math.min(1, t / 0.7) * Math.min(1, (long - i) / (1.5 * SR));
      let x = 0;
      for (const [s, h] of waves) x += s(h);
      out[i] = pass(x / 2, 260 + open * 1100 * Math.sin(Math.PI * Math.min(1, u * 0.9 + 0.08)), 0.12) * g * g * (3 - 2 * g);
    }
    return out;
  };
  // An electric piano: a soft bar with a small, bright tine that dies at once.
  const tine = (m, vel) => struck(hz(m), [[1, 0.8, 2.6], [2, 0.16 * vel, 1.2], [3, 0.08 * vel, 0.7], [14, 0.16 * vel * vel, 0.12]], { attack: 0.002 }, rnd);
  harmony.forEach((c, bar) => {
    const [root, ...up] = CHORDS[c].map(midi), b = bar * 4, open = bar < 4 ? 0.5 : bar < 8 ? 0.75 : bar < 16 ? 1 : 0.55;
    up.forEach((m, k) => { for (const side of [-1, 1]) pad.add(wide(m + side * 0.03, spb * 4, open), at(b), 0.5, side * (0.8 - k * 0.15)); });
    // The piano drops its notes round the beat, never quite the same.
    const fall = bar % 2 ? [[0.5, 3], [1.25, 2], [2, 1], [3.5, 2]] : [[0, 1], [0.75, 2], [1.5, 3], [2.75, 2], [3.25, 3]];
    for (const [beat, k] of fall) keys.add(tine(up[k] + 12, 0.55 + rnd() * 0.3), at(b + beat) + off(14), 0.55 + rnd() * 0.2, 0.35 - k * 0.2);
    // The bass: almost only its lowest tone.
    const low = Math.round((spb * 3.6 + 0.3) * SR), sub = new Float32Array(low), f = hz(root + (root < 28 + 4 ? 12 : 0));
    for (let i = 0; i < low; i++) { const w = (6.283185307 * f * i) / SR, g = Math.min(1, i / (0.03 * SR)) * Math.min(1, (low - i) / (0.35 * SR)); sub[i] = Math.tanh(1.5 * (Math.sin(w) + 0.28 * Math.sin(2 * w) + 0.1 * Math.sin(3 * w))) * g * (0.72 + 0.28 * Math.exp(-i / (0.5 * SR))); }
    deep.add(sub, at(b), 1);
  });

  // The brass: all the tones of a horn, brighter as it swells, two of them side by side.
  const horn = (p, f, open) => { let s = 0; const top = Math.min(22, Math.floor(7000 / f)); for (let k = 1; k <= top; k++) s += (Math.sin(6.283185307 * k * p) / k) * Math.exp(-(k - 1) * (0.5 - 0.36 * open)); return s; };
  const phrases = [];
  for (const note of lead) { const l = phrases.at(-1); if (l && note.beat - (l.at(-1).beat + l.at(-1).long) < 0.1) l.push(note); else phrases.push([note]); }
  for (const l of phrases) for (const [cents, pan] of [[-8, -0.4], [7, 0.4]]) brass.add(voice(l.map((x) => ({ ...x, midi: x.midi + cents / 100 })), spb, { tone: horn, slide: 0.07, attack: 0.16, release: 0.4, tremble: 0.006, rate: 4.6 + pan * 0.5, scoop: 0.05 }, rnd), at(l[0].beat), 0.32, pan);

  for (let bar = 4; bar < BARS; bar++) {
    const b = bar * 4, last = bar >= 18;
    if (last) continue;
    kick.add(thump({ from: 150, to: 46, fall: 0.03, ring: 0.5, second: 0.05, skin: 0.35 }, rnd), at(b), 1);
    kick.add(thump({ from: 140, to: 46, fall: 0.03, ring: 0.4, second: 0.05, skin: 0.3 }, rnd), at(b + 2.5), 0.6);
    snare.add(hiss(0.32, "band", 1700, 0.55, rnd), at(b + 2) + 0.012 * SR, 1.5, 0.05);
    snare.add(thump({ from: 230, to: 165, fall: 0.02, ring: 0.18, second: 0.6, skin: 0.25 }, rnd), at(b + 2) + 0.012 * SR, 0.55);
    if (bar >= 8) for (let k = 0; k < 8; k++) hats.add(hiss(k === 5 ? 0.16 : 0.04, "high", 7800, 0.8, rnd), at(b + k / 2 + (k % 2 ? 0.05 : 0)) + off(5), k % 2 ? 0.75 : 0.4, -0.3);
  }

  // Rain: a soft hiss that comes and goes, and drops on tin near by.
  const loop = n / SR;
  for (const [side, turn] of [[rain.L, 0], [rain.R, 2.1]]) for (let i = 0; i < n; i++) side[i] = (rnd() * 2 - 1) * (0.75 + 0.25 * Math.sin((6.283185307 * 2 * i) / SR / loop + turn));
  rain.through(() => { const a = biquad("high", 900, 0.6), b = biquad("low", 5200, 0.6); return (x) => b(a(x)); });
  for (let k = 0; k < 190; k++) drops.add(struck(1500 + rnd() ** 2 * 4200, [[1, 0.5, 0.03 + rnd() * 0.05], [1.6, 0.2, 0.02]], { attack: 0.0006, click: 0.2, clickAt: 5200 }, rnd), rnd() * n, 0.2 + rnd() ** 3 * 0.8, rnd() * 1.6 - 0.8);

  for (const t of [pad, keys]) t.through(() => biquad("high", 140, 0.7));
  const echo = pingPong(mix(n, { keys: [keys, -24], brass: [brass, -25] }), spb * 0.75, { back: 0.5, dull: 2400 });
  const hall = room(mix(n, { pad: [pad, -25], brass: [brass, -23], keys: [keys, -25], snare: [snare, -25], drops: [drops, -34] }), { long: 3.6, dark: 0.34, size: 1.45, wait: 0.03 });
  return mix(n, { pad: [pad, -24], keys: [keys, -25.5], brass: [brass, -23], deep: [deep, -24], kick: [kick, -26], snare: [snare, -29], hats: [hats, -36], rain: [rain, -39], drops: [drops, -41], echo: [echo, -30.5], hall: [hall, -27] });
}
