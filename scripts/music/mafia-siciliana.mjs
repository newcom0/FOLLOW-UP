// Mafia, the second piece: the family at the long table. A mandolin that trembles, two guitars, an accordion and a double
// bass, in the rocking six-eight of the old songs of Sicily. Our own tune, in D minor like the first.
// A bar is two beats of three; 56 of those beats a minute. Thirty-two bars: a verse, a verse, a brighter middle, the verse.
import { biquad, dice, hiss, hz, line, midi, mix, pluck, room, SR, Track, voice } from "./synth.mjs";

export const name = "mafia-siciliana";
// D minor, with C sharp on the way home, and E flat: the lowered second of the south.
export const scale = ["D", "E", "F", "G", "A", "Bb", "C", "C#", "Eb"];
/** Counted in the small beats: six in a bar. */
const SMALL = 168, BARS = 32, spb = 60 / SMALL;

/** The bass and its other note, then the guitar's chord. */
const CHORDS = {
  Dm: ["D2", "A2", "A3", "D4", "F4"], Gm: ["G2", "D2", "Bb3", "D4", "G4"], A: ["A2", "E2", "A3", "C#4", "G4"], Eb: ["Eb2", "Bb2", "G3", "Bb3", "Eb4"],
  Bb: ["Bb2", "F2", "Bb3", "D4", "F4"], F: ["F2", "C3", "A3", "C4", "F4"], C: ["C3", "G2", "G3", "C4", "E4"],
};
export const harmony = "Dm Dm Gm Dm Eb Gm A A  Dm Dm Gm Dm Eb A Dm Dm  F C F Bb F C Gm A  Dm Dm Gm Dm Eb A Dm Dm".split(/\s+/);
const VERSE = "A4/1.5! Bb4/.5 A4/1 D5/2 E5/1 | F5/2! E5/1 D5/3 | G5/1.5! F5/.5 D5/1 Bb4/2 G4/1 | A4/5 -/1 |";
export const lead = [
  `${VERSE} G4/1.5! Bb4/.5 Eb5/1 G5/2! F5/1 | Eb5/2 D5/1 Bb4/2 G4/1 | A4/2 C#5/1 E5/2! G5/1 | E5/5 -/1`,
  `${VERSE} G4/1.5! Bb4/.5 Eb5/1 G5/2! Bb5/1 | A5/1.5! G5/.5 E5/1 C#5/2 E5/1 | D5/5! -/1 | -/6`,
  "C5/1.5! D5/.5 C5/1 F5/2 A5/1 | G5/1.5 F5/.5 E5/1 C5/3 | A5/1.5! Bb5/.5 A5/1 F5/2 C5/1 | D5/5 -/1 | C5/1.5! D5/.5 C5/1 A5/2 F5/1 | G5/2 E5/1 C5/3 | Bb4/1.5 D5/.5 G5/1 F5/1 Eb5/1 D5/1 | C#5/2! E5/1 A4/2 -/1",
  `${VERSE} G4/1.5! Bb4/.5 Eb5/1 G5/2! Bb5/1 | A5/1.5! G5/.5 E5/1 C#5/2 E5/1 | D5/5, -/1 | -/6`,
].flatMap((t, i) => line(t, i * 48));

export function render() {
  const n = Math.round(BARS * 6 * spb * SR), rnd = dice(1901), at = (beat) => beat * spb * SR, off = (ms) => (rnd() * 2 - 1) * ms * 0.001 * SR;
  const mandolin = new Track(n), guitar = new Track(n), bass = new Track(n), box = new Track(n), shake = new Track(n);

  // Two strings for each note, a hair apart. Long notes are played again and again, softer first: the mandolin's tremble.
  const course = (m, secs, vel) => [-5, 5].map((cents) => pluck(hz(m) * 2 ** (cents / 1200), secs, { bright: 0.5 + 0.3 * vel, at: 0.13, ring: 1.1, soft: 0.3, noise: 0.3 }, rnd));
  const picks = (m, beat, long, vel, down = 0) => {
    const beats = long >= 1.9 ? Math.round((long * spb) / 0.077) : 1;
    for (let k = 0; k < beats; k++) {
      const u = beats === 1 ? 1 : k / beats, swell = beats === 1 ? 1 : k === 0 ? 0.95 : 0.34 + 0.34 * Math.sin(Math.PI * Math.min(1, u * 0.95 + 0.1));
      course(m, beats === 1 ? 1.3 : 0.5, vel).forEach((s, i) => mandolin.add(s, at(beat) + k * 0.077 * SR + off(beats === 1 ? 5 : 3) + i * 0.0025 * SR, vel * swell * down_(down), 0.22 + (i ? 0.1 : -0.1) - down * 0.3));
    }
  };
  const down_ = (d) => (d ? 0.55 : 1);
  for (const note of lead) {
    picks(note.midi, note.beat, note.long, note.vel);
    // In the middle and at the end a second one goes with it, a third or so below, inside the chord.
    if (note.beat >= 96 && note.beat < 180) {
      const chord = CHORDS[harmony[Math.floor(note.beat / 6)]].slice(2).flatMap((x) => [midi(x), midi(x) + 12]).filter((m) => m < note.midi - 2).sort((a, b) => b - a);
      if (chord.length) picks(chord[0], note.beat, note.long, note.vel * 0.8, 1);
    }
  }

  harmony.forEach((c, bar) => {
    const [one, five, ...up] = CHORDS[c].map(midi), b = bar * 6;
    // Bass, chord, chord; the other bass, chord, chord.
    for (const [beat, m] of [[0, one], [3, five]]) {
      bass.add(pluck(hz(m), 1.4, { bright: 0.18, at: 0.25, ring: 1.6, soft: 0.48, noise: 0.18 }, rnd), at(b + beat) + off(7), 1, -0.08);
      guitar.add(pluck(hz(m + 12), 1.3, { bright: 0.4, at: 0.2, ring: 1.5, soft: 0.42, noise: 0.25 }, rnd), at(b + beat) + off(6), 0.7, -0.4);
      for (const [k, vel] of [[1, 0.55], [2, 0.7]]) for (const [j, m2] of (k === 2 ? [...up].reverse() : up).entries()) guitar.add(pluck(hz(m2), 0.75, { bright: 0.42, at: 0.18, ring: 0.7, soft: 0.42, noise: 0.28 }, rnd), at(b + beat + k) + off(5) + j * 0.009 * SR, vel * 0.6, -0.45 + j * 0.06);
    }
    // A tambourine that is hardly shaken, from the second verse.
    if (bar >= 8) for (const [beat, g] of [[0, 0.5], [2, 0.4], [3, 0.9], [5, 0.45]]) shake.add(hiss(0.07, "high", 6200, 0.8, rnd), at(b + beat) + off(6), g, 0.5);
  });

  // The accordion: two reeds that beat against each other, holding the chord, and breathing with the bellows.
  const reed = (p, f) => { let s = 0; const top = Math.min(18, Math.floor(6000 / f)); for (let k = 1; k <= top; k++) s += (Math.sin(6.283185307 * k * p + k * 0.9) / k ** 0.95) * (k % 2 ? 1 : 0.72); return s; };
  const parts = [0, 1, 2].map((v) => harmony.map((c, bar) => ({ beat: bar * 6, long: 6, midi: midi(CHORDS[c][2 + v]), vel: bar < 8 ? 0.45 : bar < 16 ? 0.62 : bar < 24 ? 0.85 : 0.6 })));
  for (const [v, notes] of parts.entries()) for (const cents of [-7, 8]) box.add(voice(notes.map((x) => ({ ...x, midi: x.midi + cents / 100 })), spb, { tone: reed, slide: 0.012, attack: 0.16, release: 0.12, tremble: 0.0015, rate: 5 }, rnd), 0, 0.3, 0.5 - v * 0.16);
  box.shaped((i) => 0.7 + 0.3 * Math.sin((6.283185307 * BARS * i) / n - 1.2) ** 2);
  box.through(() => { const a = biquad("high", 240, 0.7), b = biquad("low", 3000, 0.6); return (x) => b(a(x)); });
  mandolin.through(() => biquad("high", 240, 0.7));

  const dry = mix(n, { mandolin: [mandolin, -20.5], guitar: [guitar, -25], bass: [bass, -24], box: [box, -30], shake: [shake, -40] });
  return mix(n, { dry: [dry, -18], court: [room(mix(n, { mandolin: [mandolin, -21], guitar: [guitar, -26], box: [box, -27] }), { long: 2.1, dark: 0.36, size: 1.15, wait: 0.024 }), -28] });
}
