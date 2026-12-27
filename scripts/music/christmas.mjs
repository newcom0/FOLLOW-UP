// Christmas: a small celesta with warm strings under it plays "Silent Night" (Franz Gruber, 1818), then "We Wish You a
// Merry Christmas" (traditional) a little faster, with sleigh bells. Both tunes are in the public domain; what is round
// them is ours. In C, in threes: twenty-four bars, then sixteen.
import { biquad, dice, hiss, hz, line, midi, mix, room, SR, struck, Track, voice } from "./synth.mjs";

export const name = "christmas";
// C major, with the F sharp that leads to G.
export const scale = ["C", "D", "E", "F", "F#", "G", "A", "B"];
const NIGHT = 24 * 3, WISH = 16 * 3, SLOW = 60 / 96, FAST = 60 / 138;

const TUNE = [
  "G5/1.5! A5/.5 G5/1 | E5/3 | G5/1.5! A5/.5 G5/1 | E5/3 | D6/2! D6/1 | B5/3 | C6/2! C6/1 | G5/3",
  "A5/2! A5/1 | C6/1.5 B5/.5 A5/1 | G5/1.5 A5/.5 G5/1 | E5/3 | A5/2! A5/1 | C6/1.5 B5/.5 A5/1 | G5/1.5 A5/.5 G5/1 | E5/3",
  "D6/2! D6/1 | F6/1.5 D6/.5 B5/1 | C6/3 | E6/3! | C6/1 G5/1, E5/1, | G5/1.5 F5/.5, D5/1, | C5/3 | -/2 G5/1,",
  "C6/1! C6/.5 D6/.5 C6/.5 B5/.5 | A5/1! A5/1 A5/1 | D6/1! D6/.5 E6/.5 D6/.5 C6/.5 | B5/1! G5/1 G5/1 | E6/1! E6/.5 F6/.5 E6/.5 D6/.5 | C6/1! A5/1 G5/.5, G5/.5, | A5/1! D6/1 B5/1 | C6/2! G5/1,",
  "C6/1! C6/1 C6/1 | B5/2! B5/1 | C6/1! B5/1 A5/1 | G5/2! D6/1 | E6/1! D6/1 C6/1 | G6/1! G5/1 G5/.5, G5/.5, | A5/1! D6/1 B5/1 | C6/3!",
];
export const lead = TUNE.flatMap((t, i) => line(t, i * 24));
/** The harmony, bar by bar: the bass, then the notes above it. */
const CHORDS = {
  C: ["C3", "E4", "G4", "C5"], Ce: ["E3", "G4", "C5", "E5"], F: ["F2", "C4", "F4", "A4"], G: ["G2", "D4", "G4", "B4"], G7: ["G2", "D4", "F4", "B4"],
  D: ["D3", "C4", "F#4", "A4"], E: ["E3", "B3", "D4", "E4"], Am: ["A2", "C4", "E4", "A4"], FG: ["F2", "D4", "F4", "B4"],
};
export const harmony = "C C C C G7 G7 C C  F F C C F F C C  G7 G7 C Ce C G7 C C  C F D G E Am FG C  C G D G C G FG C".split(/\s+/);

/** Seconds of a beat: the second tune is faster. */
const secs = (beat) => (beat <= NIGHT ? beat * SLOW : NIGHT * SLOW + (beat - NIGHT) * FAST);

export function render() {
  const n = Math.round(secs(NIGHT + WISH) * SR), rnd = dice(2512), at = (beat) => secs(beat) * SR, off = (ms) => (rnd() * 2 - 1) * ms * 0.001 * SR;
  const box = new Track(n), low = new Track(n), strings = new Track(n), bells = new Track(n), chime = new Track(n);

  // A celesta: steel bars over wooden boxes, round and soft, with a little of the hammer.
  const bar = (m, vel) => struck(hz(m) * 2 ** ((rnd() * 4 - 2) / 1200), [[1, 0.8, 2.4], [2, 0.12, 1.5], [4.01, 0.16 * vel, 0.7], [10.2, 0.05 * vel, 0.12]], { attack: 0.002, click: 0.05 * vel, clickAt: 3200 }, rnd);
  for (const note of lead) {
    const when = at(note.beat) + off(7), fast = note.beat >= NIGHT;
    box.add(bar(note.midi, note.vel), when, note.vel, (note.midi - 72) * 0.015);
    // An octave up, far softer, like a second music box beside it: on the first beats, and through the second tune.
    if (note.vel === 1 || fast) box.add(bar(note.midi + 12, 0.5), when + 0.008 * SR, fast ? 0.26 : 0.2, 0.4);
  }

  harmony.forEach((c, i) => {
    const [bass, ...up] = CHORDS[c].map(midi), beat = i * 3, fast = beat >= NIGHT;
    low.add(bar(bass + 12, 0.4), at(beat) + off(6), 0.9, -0.3);
    if (fast) {
      // One, two, three: the bass, then the chord twice.
      for (const k of [1, 2]) for (const [j, m] of up.entries()) low.add(bar(m, 0.35), at(beat + k) + off(6), 0.36, -0.25 + j * 0.12);
    } else {
      // A chord that opens slowly, note after note, and comes back down.
      for (const [k, m] of [up[0], up[1], up[2], up[1], up[0]].entries()) low.add(bar(m, 0.35), at(beat + 0.5 + k * 0.5) + off(6), 0.42 - Math.abs(k - 2) * 0.05, -0.25 + (k % 3) * 0.12);
    }
  });

  // Strings hold the harmony, each note from its bar into the next, softly.
  const bow = (p, f) => { let s = 0; const top = Math.min(10, Math.floor(4200 / f)); for (let k = 1; k <= top; k++) s += Math.sin(6.283185307 * k * p + k * k * 0.6) / k ** 1.5; return s; };
  const held = (pick, from, bars) => harmony.slice(from, from + bars).map((c, i) => ({ beat: (from + i) * 3, long: 3, midi: midi(CHORDS[c][pick]) + (pick ? 0 : 12), vel: 0.7 }))
    // The same note again is one long note.
    .reduce((all, x) => { const was = all.at(-1); if (was?.midi === x.midi) was.long += 3; else all.push(x); return all; }, []);
  for (const [from, bars, spb] of [[0, 24, SLOW], [24, 16, FAST]])
    for (const pick of [0, 1, 2, 3])
      for (const [cents, side] of [[-6, -0.5], [7, 0.5]]) {
        const notes = held(pick, from, bars).map((x) => ({ ...x, midi: x.midi + cents / 100 }));
        strings.add(voice(notes, spb, { tone: bow, slide: 0.06, attack: 0.45, release: 0.4, tremble: 0.004, rate: 4.8 + side * 0.4 }, rnd), at(notes[0].beat), pick ? 0.3 : 0.42, side * (0.3 + pick * 0.15));
      }
  strings.through(() => biquad("low", 2100, 0.6));

  // Sleigh bells: a handful of small ones, shaken on every beat and lighter between them. Only in the second tune.
  const shake = (vel) => {
    const out = new Float32Array(Math.round(0.34 * SR));
    for (let k = 0; k < 7; k++) {
      const one = struck(4300 + rnd() * 3800, [[1, 0.5, 0.16 + rnd() * 0.12], [1.51, 0.22, 0.1]], { attack: 0.001 }, rnd), late = Math.floor(rnd() * 0.028 * SR);
      for (let i = 0; i < one.length && i + late < out.length; i++) out[i + late] += one[i] * vel * 0.3;
    }
    const air = hiss(0.07, "high", 6500, 0.7, rnd);
    for (let i = 0; i < Math.min(air.length, out.length); i++) out[i] += air[i] * vel * 0.12;
    return out;
  };
  for (let beat = NIGHT; beat < NIGHT + WISH; beat += 0.5) {
    const strong = beat % 3 === 0 ? 1 : beat % 1 === 0 ? 0.68 : 0.34;
    bells.add(shake(strong), at(beat) + off(5), 1, 0.35 + rnd() * 0.1);
  }

  // A far church bell where each tune begins.
  for (const [beat, note] of [[0, "C4"], [48, "G3"], [NIGHT, "C4"], [NIGHT + 24, "G3"]]) chime.add(struck(hz(midi(note)), [[0.5, 0.35, 5.5], [1, 0.5, 4.2], [1.2, 0.18, 2.6], [1.5, 0.14, 2.4], [2, 0.32, 2.2], [2.67, 0.1, 1.3], [3.01, 0.08, 1]], { attack: 0.005 }, rnd), at(beat), 1, -0.35);

  const dry = mix(n, { box: [box, -19], low: [low, -26], bells: [bells, -36], chime: [chime, -33] });
  const hall = room(dry, { long: 2.8, dark: 0.32, size: 1.25, wait: 0.026 });
  return mix(n, { dry: [dry, -18], hall: [hall, -26], strings: [strings, -29] });
}
