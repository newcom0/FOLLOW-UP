// Noir, the first piece: the top floor. A slow waltz late at night: a vibraphone with its motor on, a double bass that only
// marks the bars, brushes, and low strings behind them. Our own tune, in C minor.
// 80 beats a minute, twenty-four bars of three: a verse, a verse, and the way back.
import { biquad, dice, hiss, hz, line, midi, mix, pluck, room, SR, struck, Track, voice } from "./synth.mjs";

export const name = "noir";
// C minor, with its leading note and the flat second that a late band leans on.
export const scale = ["C", "D", "Eb", "F", "G", "Ab", "Bb", "B", "Db"];
const BPM = 80, BARS = 24, spb = 60 / BPM;

/** The bass's note, and three or four over it. */
const CHORDS = {
  Cm: ["C2", "Eb3", "G3", "Bb3", "D4"], Ab: ["Ab1", "Eb3", "G3", "C4", "Bb4"], Fm: ["F2", "Eb3", "Ab3", "C4", "G4"], Do: ["D2", "F3", "Ab3", "C4", "Eb4"],
  G: ["G1", "F3", "Ab3", "B3", "Eb4"], Db: ["Db2", "F3", "Ab3", "C4", "Eb4"], Eb: ["Eb2", "G3", "Bb3", "D4", "F4"], Bb: ["Bb1", "D3", "Ab3", "C4", "F4"],
};
export const harmony = "Cm Cm Ab Ab Fm Do G G  Cm Cm Ab Db Eb Fm G Cm  Fm Bb Eb Ab Do G Cm G".split(/\s+/);
export const lead = [
  ...line("G4/2 C5/1 | D5/2.5 Eb5/.5 | C5/3 | -/1 G4/1 Ab4/1 | C5/2 Bb4/1 | Ab4/1.5 G4/.5 F4/1 | B4/3 | -/1 D5/1 B4/1"),
  ...line("G4/2 C5/1 | D5/1.5 Eb5/.5 G5/1 | Eb5/3 | F5/1.5 Eb5/.5 Db5/1 | D5/2 Bb4/1 | C5/1 Ab4/1 F4/1 | D5/1.5 C5/.5 B4/1 | C5/2 -/1", 24),
  ...line("Ab4/1 C5/1 G5/1 | F5/2 D5/1 | Eb5/1.5 D5/.5 Bb4/1 | C5/3 | Ab4/1 C5/1 F5/1 | D5/1.5 Eb5/.5 B4/1 | C5/3 | -/1 G4/1 B4/1", 48),
];

export function render() {
  const n = Math.round(BARS * 3 * spb * SR), rnd = dice(1948), at = (beat) => beat * spb * SR, off = (ms) => (rnd() * 2 - 1) * ms * 0.001 * SR;
  const vibes = new Track(n), soft = new Track(n), bass = new Track(n), strings = new Track(n), brush = new Track(n), ride = new Track(n);

  // A bar of metal over its pipe: its own note, one two octaves up, and a touch of the stick.
  const bar = (m, vel, secs) => struck(hz(m), [[1, 0.85, secs], [3.98, 0.2 * vel, secs * 0.4], [9.9, 0.05 * vel * vel, 0.12]], { attack: 0.003, click: 0.035 * vel, clickAt: 2100 }, rnd);
  for (const l of lead) vibes.add(bar(l.midi, 0.75 + 0.2 * rnd(), 1.5 + l.long * 0.8), at(l.beat) + off(8) + 0.012 * SR, l.beat % 3 ? 0.82 : 1, 0.14);
  harmony.forEach((c, b) => {
    const [root, ...up] = CHORDS[c].map(midi);
    // The left hand's sticks: the chord, opened from below, after the bar has begun.
    up.slice(0, 3).forEach((m, k) => soft.add(bar(m + (b % 4 === 2 ? 12 : 0), 0.4, 2.4), at(b * 3 + 1) + k * 0.03 * SR + off(6), 0.62 - k * 0.08, -0.3 + k * 0.12));
    bass.add(pluck(hz(root), 2.1, { bright: 0.18, at: 0.24, ring: 2.4, soft: 0.5, noise: 0.18 }, rnd), at(b * 3) + off(6), 1, -0.08);
    if (b % 2) {
      const next = midi(CHORDS[harmony[(b + 1) % BARS]][0]);
      bass.add(pluck(hz(next > root ? next - 1 : next + 1), 0.7, { bright: 0.18, at: 0.24, ring: 0.9, soft: 0.5, noise: 0.22 }, rnd), at(b * 3 + 2) + off(8), 0.6, -0.08);
    } else bass.add(pluck(hz(root + 7), 0.9, { bright: 0.18, at: 0.24, ring: 1.1, soft: 0.5, noise: 0.2 }, rnd), at(b * 3 + 2) + off(8), 0.48, -0.08);
  });
  // Low strings hold two notes of each chord, and hand them on without a break.
  const bow = (p, f, open) => { let s = 0; const top = Math.min(16, Math.floor(4200 / f)); for (let k = 1; k <= top; k++) s += (Math.sin(6.283185307 * k * p + k * k * 0.7) / k) * Math.exp(-(k - 1) * (0.34 - 0.16 * open)); return s; };
  for (const [part, side] of [[1, -0.55], [2, 0.55]]) {
    const notes = harmony.map((c, b) => ({ beat: b * 3, long: 3, midi: midi(CHORDS[c][part]), vel: 0.72 }));
    for (let b = 0; b < BARS; b += 4) strings.add(voice(notes.slice(b, b + 4), spb, { tone: bow, slide: 0.12, attack: 0.5, release: 0.7, tremble: 0.006, rate: 4.6 }, rnd), at(b * 3), 0.5, side);
  }

  // Brushes: once round the skin in every bar, and two taps.
  const stir = (secs) => { const long = Math.round(secs * SR), out = new Float32Array(long), f = biquad("band", 2300, 0.5), g = biquad("low", 5600, 0.7); for (let i = 0; i < long; i++) out[i] = g(f(rnd() * 2 - 1)) * Math.sin((Math.PI * i) / long) ** 1.3; return out; };
  for (let b = 0; b < BARS; b++) {
    brush.add(stir(spb * 1.7), at(b * 3) + off(8), 0.6, 0.2);
    for (const beat of [1, 2]) brush.add(hiss(0.1, "band", 2900, 0.6, rnd), at(b * 3 + beat) + off(7), beat === 1 ? 1.2 : 0.8, 0.26);
    ride.add(struck(4900, [[1, 0.2, 0.6], [1.34, 0.16, 0.5], [1.73, 0.12, 0.4]], { attack: 0.001, click: 0.35, clickAt: 7300 }, rnd), at(b * 3) + off(5), 0.5, -0.45);
  }

  // The motor of the vibraphone: its light grows and falls, slowly.
  for (const t of [vibes, soft]) t.through(() => { let i = 0; return (x) => x * (0.8 + 0.2 * Math.sin((6.283185307 * 4.4 * i++) / SR)); });
  strings.through(() => biquad("low", 1500, 0.6));
  const dry = mix(n, { vibes: [vibes, -20], soft: [soft, -27], bass: [bass, -21.5], strings: [strings, -31], brush: [brush, -36], ride: [ride, -41] });
  const hall = room(mix(n, { vibes: [vibes, -20], soft: [soft, -25], strings: [strings, -28], brush: [brush, -36], ride: [ride, -40], bass: [bass, -36] }), { long: 2.6, dark: 0.42, size: 1.15, wait: 0.022 });
  return mix(n, { dry: [dry, -18], hall: [hall, -25.5] });
}
