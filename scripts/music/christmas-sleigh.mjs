// Christmas, the second piece: a ride on the sleigh. "Jingle Bells" (James Lord Pierpont, 1857), then "Deck the Halls" (an
// old Welsh tune). Both are in the public domain; what is round them is ours: small bells and a wooden flute, plucked
// strings, sleigh bells and the horse's hooves. In C, 176 beats a minute, forty-eight bars of four.
import { biquad, dice, hiss, hz, line, midi, mix, pluck, room, SR, struck, Track, voice } from "./synth.mjs";

export const name = "christmas-sleigh";
// C major, with the F sharp that leads to G.
export const scale = ["C", "D", "E", "F", "F#", "G", "A", "B"];
const BPM = 176, BARS = 48, spb = 60 / BPM, DECK = 32;

const RIDE = "G4/1! E5/1 D5/1 C5/1 | G4/3 G4/.5, G4/.5, | G4/1! E5/1 D5/1 C5/1 | A4/4 | A4/1! F5/1 E5/1 D5/1 | B4/4 | G5/1! G5/1 F5/1 D5/1 | E5/4 | G4/1! E5/1 D5/1 C5/1 | G4/4 | G4/1! E5/1 D5/1 C5/1 | A4/3 A4/1, | A4/1! F5/1 E5/1 D5/1 | G5/1 G5/1 G5/1 G5/1 | A5/1! G5/1 F5/1 D5/1 | C5/2 G5/2 |";
const JINGLE = "E5/1! E5/1 E5/2 | E5/1! E5/1 E5/2 | E5/1 G5/1 C5/1.5 D5/.5 | E5/4! | F5/1! F5/1 F5/1.5 F5/.5 | F5/1 E5/1 E5/1 E5/.5 E5/.5 |";
const HALLS = "G5/1.5! F5/.5 E5/1 D5/1 | C5/1 D5/1 E5/1 C5/1 |";
const FALALA = "D5/.5 E5/.5 F5/.5 D5/.5 E5/1.5 D5/.5 | C5/1 B4/1 C5/2 |";
export const lead = [
  RIDE, `${JINGLE} E5/1 D5/1 D5/1 E5/1 | D5/2 G5/2! | ${JINGLE} G5/1! G5/1 F5/1 D5/1 | C5/4!`,
  `${HALLS} ${FALALA} ${HALLS} ${FALALA} D5/1.5! E5/.5 F5/1 D5/1 | E5/1.5 F5/.5 G5/1 D5/1 | E5/.5 F#5/.5 G5/1 A5/.5 B5/.5 C6/1! | B5/1 A5/1 G5/2 | ${HALLS} A5/.5! A5/.5 A5/.5 A5/.5 G5/1.5 F5/.5 | E5/1 D5/1 C5/2!`,
].flatMap((t, i) => line(t, i * 64));
/** The harmony, two chords to a bar in the second tune: the bass and its other note, then the chord. */
const CHORDS = { C: ["C3", "G2", "E4", "G4", "C5"], F: ["F2", "C3", "F4", "A4", "C5"], G: ["G2", "D3", "D4", "G4", "B4"], D: ["D3", "A2", "D4", "F#4", "A4"] };
export const harmony = "C C C F F G G C  C C C F F G G C  C C C C F C D G  C C C C F C G C  C C GC GC C C GC GC  G CG CD G C C FC CG".split(/\s+/).flatMap((x) => [x[0], x.at(-1)]);

export function render() {
  const n = Math.round(BARS * 4 * spb * SR), rnd = dice(1857), at = (beat) => beat * spb * SR, off = (ms) => (rnd() * 2 - 1) * ms * 0.001 * SR;
  const bells = new Track(n), flute = new Track(n), low = new Track(n), strum = new Track(n), sleigh = new Track(n), hooves = new Track(n), warm = new Track(n);

  // Small bells struck with a wooden hammer.
  const bell = (m, vel) => struck(hz(m) * 2 ** ((rnd() * 4 - 2) / 1200), [[1, 0.7, 1.5], [2.76, 0.2 * vel, 0.6], [5.4, 0.12 * vel, 0.22], [8.9, 0.05 * vel, 0.1]], { attack: 0.001, click: 0.1 * vel, clickAt: 4200 }, rnd);
  for (const note of lead) {
    bells.add(bell(note.midi + 12, note.vel), at(note.beat) + off(5), note.vel, (note.midi - 72) * 0.02);
    if (note.beat >= 64) bells.add(bell(note.midi, note.vel * 0.7), at(note.beat) + 0.008 * SR + off(5), note.vel * 0.4, -0.25);
  }
  // The flute sings the choruses with them.
  const tone = (p, f, open) => { const w = p * 6.283185307; return Math.sin(w) + (0.12 + 0.16 * open) * Math.sin(2 * w + 0.4) + (0.04 + 0.1 * open) * Math.sin(3 * w + 0.9); };
  const phrases = [];
  for (const note of lead.filter((x) => x.beat >= 64)) { const l = phrases.at(-1); if (l && note.beat % 16) l.push(note); else phrases.push([note]); }
  for (const l of phrases) flute.add(voice(l, spb, { tone, slide: 0.016, attack: 0.025, release: 0.05, tremble: 0.007, rate: 5.3, breath: 0.35 }, rnd), at(l[0].beat), 0.5, 0.18);

  harmony.forEach((c, half) => {
    const [one, five, ...up] = CHORDS[c].map(midi), beat = half * 2, second = half % 2 && harmony[half - 1] === c;
    low.add(pluck(hz(second ? five : one), 0.9, { bright: 0.35, at: 0.2, ring: 1, soft: 0.42, noise: 0.22 }, rnd), at(beat) + off(5), 1, -0.15);
    for (const [k, m] of up.entries()) strum.add(pluck(hz(m), 0.9, { bright: 0.5, at: 0.25, ring: 0.8, soft: 0.34, noise: 0.18 }, rnd), at(beat + 1) + off(4) + k * 0.009 * SR, 0.6, -0.4 + k * 0.14);
  });
  // Strings under the choruses, each note as long as its chord stays.
  const bow = (p, f) => { let s = 0; const top = Math.min(10, Math.floor(4200 / f)); for (let k = 1; k <= top; k++) s += Math.sin(6.283185307 * k * p + k * k * 0.6) / k ** 1.5; return s; };
  for (const pick of [2, 3, 4])
    for (const [cents, side] of [[-6, -0.5], [7, 0.5]]) {
      const notes = harmony.slice(32).map((c, i) => ({ beat: 64 + i * 2, long: 2, midi: midi(CHORDS[c][pick]) + cents / 100, vel: 0.7 })).reduce((all, x) => { const was = all.at(-1); if (was?.midi === x.midi) was.long += 2; else all.push(x); return all; }, []);
      warm.add(voice(notes, spb, { tone: bow, slide: 0.03, attack: 0.18, release: 0.2, tremble: 0.004, rate: 4.8 + side * 0.4 }, rnd), at(64), 0.3, side * 0.6);
    }
  warm.through(() => biquad("low", 2400, 0.6));

  // The horse's bells ring at every step, and its hooves on hard snow: clip, clop.
  const shake = (vel) => {
    const out = new Float32Array(Math.round(0.3 * SR));
    for (let k = 0; k < 7; k++) {
      const one = struck(4200 + rnd() * 3900, [[1, 0.5, 0.14 + rnd() * 0.1], [1.51, 0.22, 0.09]], { attack: 0.001 }, rnd), late = Math.floor(rnd() * 0.024 * SR);
      for (let i = 0; i < one.length && i + late < out.length; i++) out[i + late] += one[i] * vel * 0.3;
    }
    const air = hiss(0.06, "high", 6500, 0.7, rnd);
    for (let i = 0; i < Math.min(air.length, out.length); i++) out[i] += air[i] * vel * 0.12;
    return out;
  };
  const hoof = (f) => struck(f, [[1, 0.6, 0.07], [1.7, 0.3, 0.04], [2.9, 0.14, 0.025]], { attack: 0.0008, click: 0.3, clickAt: 1900 }, rnd);
  for (let beat = 0; beat < BARS * 4; beat++) {
    sleigh.add(shake(beat % 2 ? 0.6 : 1), at(beat) + off(5), 1, 0.35);
    if (beat < DECK * 4) for (const [late, f, v] of [[0, beat % 2 ? 640 : 520, 0.9], [0.5, beat % 2 ? 700 : 590, 0.4]]) hooves.add(hoof(f), at(beat + late) + off(6), v, -0.35);
  }

  const dry = mix(n, { bells: [bells, -20.5], flute: [flute, -24], low: [low, -24], strum: [strum, -27], sleigh: [sleigh, -33], hooves: [hooves, -34], warm: [warm, -30] });
  return mix(n, { dry: [dry, -18], hall: [room(dry, { long: 2.1, dark: 0.32, size: 1.15, wait: 0.022 }), -28] });
}
