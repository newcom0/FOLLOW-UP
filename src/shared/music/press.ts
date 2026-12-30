// The sound of a pressed circle. Every one is made here, as it is pressed (Web Audio): nothing is downloaded. It has a
// sound card of its own, a quick one, beside the music's (./player.ts), and lets it go when nobody presses.
import type { Look } from "@/shared/lib/look";
import { pressNow } from "./press-choice";
import { pressOf, pressSoundOf, type Press, type Voice } from "./press-notes";
import { hushed } from "./player";

/** Under the voices of a call and the music, never over them. */
const LOUD = 0.34;
/** Seconds without a press before the sound card is let go. */
const REST = 12;

let audio: AudioContext | null = null;
let desk: GainNode | null = null;
let rest: ReturnType<typeof setTimeout> | undefined;
let hiss: AudioBuffer | null = null;

interface Bench {
  a: AudioContext | OfflineAudioContext;
  out: AudioNode;
  t: number;
}
/** One tone that is struck and dies away; `to` bends it. */
function tone({ a, out, t }: Bench, type: OscillatorType, freq: number, loud: number, secs: number, bend?: { to: number; in: number }, attack = 0.003) {
  const o = a.createOscillator(), g = a.createGain();
  o.type = type;
  o.frequency.setValueAtTime(freq, t);
  if (bend) o.frequency.exponentialRampToValueAtTime(bend.to, t + bend.in);
  g.gain.setValueAtTime(0, t);
  g.gain.linearRampToValueAtTime(loud, t + attack);
  g.gain.exponentialRampToValueAtTime(0.0001, t + attack + secs);
  o.connect(g).connect(out);
  o.start(t);
  o.stop(t + attack + secs + 0.02);
}
/** A short breath of noise through a filter: wood, skin, the shake of small bells. */
function noise({ a, out, t }: Bench, type: BiquadFilterType, freq: number, q: number, loud: number, secs: number) {
  if (!hiss || hiss.sampleRate !== a.sampleRate) {
    hiss = a.createBuffer(1, a.sampleRate * 0.4, a.sampleRate);
    const d = hiss.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  }
  const s = a.createBufferSource(), f = a.createBiquadFilter(), g = a.createGain();
  s.buffer = hiss;
  f.type = type;
  f.frequency.value = freq;
  f.Q.value = q;
  g.gain.setValueAtTime(loud, t);
  g.gain.exponentialRampToValueAtTime(0.0001, t + secs);
  s.connect(f).connect(g).connect(out);
  s.start(t);
  s.stop(t + secs + 0.02);
}
const VOICES: Record<Voice, (at: Bench, freq: number, back: boolean) => void> = {
  // A circle is a drop: it rises when it opens, and sinks when it closes.
  drop(at, f, back) {
    tone(at, "sine", back ? f * 1.5 : f * 0.82, 0.62, 0.15, { to: back ? f * 0.78 : f * 1.5, in: 0.085 }, 0.005);
    tone(at, "sine", f * 0.5, 0.2, 0.09);
  },
  bell(at, f, back) {
    const base = back ? f / 1.5 : f;
    for (const [times, loud, secs] of [[1, 0.36, 1.1], [2.01, 0.2, 0.7], [3.02, 0.12, 0.42], [4.24, 0.08, 0.26], [5.43, 0.05, 0.16]]) tone(at, "sine", base * times, loud, secs);
    // The sleigh's small bells shake behind it.
    for (let i = 0; i < 3; i++) noise({ ...at, t: at.t + 0.03 + i * 0.07 }, "highpass", 7200, 0.8, 0.07 / (i + 1), 0.05);
  },
  bones(at, f, back) {
    const base = back ? f / 1.26 : f;
    tone(at, "triangle", base * 1.012, 0.5, 0.26, { to: base, in: 0.05 });
    tone(at, "sine", base * 3.93, 0.17, 0.09);
    tone(at, "sine", base * 9.1, 0.06, 0.035);
    noise(at, "bandpass", 1900, 2.2, 0.35, 0.018);
    // It answers from the end of the corridor.
    tone({ ...at, t: at.t + 0.21 }, "triangle", base * 0.994, 0.1, 0.22);
    noise({ ...at, t: at.t + 0.21 }, "bandpass", 1500, 3, 0.07, 0.016);
  },
  brick(at, f, back) {
    // A knock on the glazed wall: the tap, the brick that answers it, and the wall behind, low and short.
    const base = back ? f / 1.5 : f;
    noise(at, "bandpass", back ? 1700 : 2500, 1.6, 0.42, 0.014);
    tone(at, "triangle", base * 2.02, 0.42, 0.075, { to: base * 1.96, in: 0.04 }, 0.002);
    tone(at, "sine", base * 5.3, 0.1, 0.03, undefined, 0.001);
    tone(at, "sine", base * 0.62, 0.62, 0.13, { to: base * 0.5, in: 0.07 }, 0.003);
    // The gold on it hums on for a moment, much softer.
    for (const [times, loud, secs] of [[1, 0.13, 0.62], [1.503, 0.06, 0.5], [2.74, 0.03, 0.28]]) tone({ ...at, t: at.t + 0.012 }, "sine", base * times, back ? loud * 0.6 : loud, secs, undefined, 0.02);
  },
  drum(at, f, back) {
    if (back) {
      // "Tek": the edge of the skin.
      tone(at, "sine", 760, 0.45, 0.08);
      noise(at, "bandpass", 3300, 1.1, 1.1, 0.07);
      return;
    }
    // "Dum", and a light "tek" after it.
    tone(at, "sine", f * 1.55, 0.85, 0.3, { to: f, in: 0.06 });
    tone(at, "sine", f * 2.55, 0.2, 0.12);
    noise(at, "bandpass", 850, 0.9, 0.3, 0.03);
    noise({ ...at, t: at.t + 0.13 }, "bandpass", 3300, 1.3, 0.2, 0.045);
  },
  synth(at, f, back) {
    const cut = at.a.createBiquadFilter(), { t } = at;
    cut.type = "lowpass";
    cut.Q.value = 9;
    cut.frequency.setValueAtTime(back ? 900 : 5200, t);
    cut.frequency.exponentialRampToValueAtTime(back ? 3000 : 420, t + 0.19);
    cut.connect(at.out);
    const line = { ...at, out: cut }, two = back ? [f * 1.5, f] : [f, f * 1.5];
    two.forEach((n, i) => {
      tone({ ...line, t: t + i * 0.062 }, "sawtooth", n, 0.24, 0.14);
      tone({ ...line, t: t + i * 0.062 }, "square", n * 1.006, 0.15, 0.11);
    });
    tone(at, "sine", f / 2, 0.24, 0.12);
  },
  lighter(at, f, back) {
    // Its lid: open it and it rings, shut it and it is a short dull knock.
    const { t } = at, hit = (late: number, much: number, high: number) => {
      noise({ ...at, t: t + late }, "bandpass", high, 2.4, 0.6 * much, 0.012);
      noise({ ...at, t: t + late }, "highpass", 6800, 0.7, 0.22 * much, 0.022);
    };
    if (back) {
      hit(0, 1, 2100);
      tone(at, "triangle", f * 1.5, 0.3, 0.05, { to: f * 1.42, in: 0.03 }, 0.001);
      tone(at, "sine", f * 0.42, 0.42, 0.09, { to: f * 0.36, in: 0.05 }, 0.002);
      return;
    }
    hit(0, 0.5, 3000);
    hit(0.034, 1, 4300);
    // Thin steel, a little out of tune with itself.
    for (const [times, loud, secs] of [[2, 0.2, 0.5], [2.013, 0.12, 0.42], [5.42, 0.085, 0.3], [8.9, 0.045, 0.16], [13.1, 0.02, 0.09]]) tone({ ...at, t: t + 0.034 }, "sine", f * times, loud, secs, undefined, 0.001);
    tone({ ...at, t: t + 0.034 }, "sine", f * 0.5, 0.16, 0.08);
  },
  glass(at, f, back) {
    // A spoon in the small waisted glass that tea is drunk from in Baghdad: twice round it, "tink, tink". Back: the glass
    // is put down on its saucer.
    const { t } = at, clink = (late: number, much: number, base: number, long: number) => {
      for (const [times, loud, secs] of [[1, 0.3, 0.42], [1.006, 0.13, 0.36], [2.32, 0.17, 0.22], [4.25, 0.09, 0.11], [6.63, 0.045, 0.06]]) tone({ ...at, t: t + late }, "sine", base * times, loud * much, secs * long, undefined, 0.001);
      noise({ ...at, t: t + late }, "highpass", 6400, 0.7, 0.16 * much, 0.012);
    };
    if (back) {
      clink(0, 0.8, f * 0.667, 0.5);
      noise(at, "bandpass", 1500, 1.8, 0.5, 0.02);
      tone(at, "sine", f * 0.3, 0.3, 0.07, { to: f * 0.26, in: 0.04 }, 0.002);
      return;
    }
    clink(0, 0.62, f, 0.8);
    clink(0.112, 1, f * 1.004, 1);
  },
  star(at, f, back) {
    // Something large goes by without a sound of its own: only the air of the hall, that opens as we leave and closes as we come back.
    const rush = at.a.createBiquadFilter(), { t } = at;
    rush.type = "bandpass";
    rush.Q.value = 0.9;
    rush.frequency.setValueAtTime(back ? 1500 : 240, t);
    rush.frequency.exponentialRampToValueAtTime(back ? 220 : 1900, t + 0.34);
    rush.connect(at.out);
    noise({ ...at, out: rush }, "highpass", 120, 0.5, 0.5, 0.38);
    tone(at, "sine", back ? f * 0.38 : f * 0.25, 0.4, 0.42, { to: back ? f * 0.25 : f * 0.38, in: 0.3 }, 0.03);
    // And the star at its end: glass, with its fifth a moment later.
    const base = back ? f : f * 2;
    for (const [times, loud, secs, late] of [[1, 0.26, 0.95, 0.03], [1.5, 0.13, 0.8, 0.1], [2.76, 0.045, 0.3, 0.03]]) tone({ ...at, t: t + late }, "sine", base * times, loud, secs, undefined, 0.012);
  },
};
/** One sound, on any sound card (also one that only counts, for the checks). */
export function play(a: AudioContext | OfflineAudioContext, out: AudioNode, look: Look, { note, back }: Press, t = a.currentTime) {
  const { voice, notes } = pressSoundOf(look);
  VOICES[voice]({ a, out, t }, notes[note % notes.length], back);
}

/** The sound card, awake for a while: as the finger goes down, so it is ready when the press is made. */
function wake() {
  if (!audio) {
    audio = new AudioContext({ latencyHint: "interactive" });
    desk = audio.createGain();
    desk.gain.value = LOUD;
    // Many quick presses together never crackle.
    desk.connect(limiter(audio)).connect(audio.destination);
  }
  clearTimeout(rest);
  rest = setTimeout(() => void audio?.suspend().catch(() => {}), REST * 1000);
  return audio.state === "running" ? null : audio.resume();
}
/** Touches only what is too loud: one sound alone goes through as it is. */
function limiter(a: AudioContext) {
  const c = a.createDynamicsCompressor();
  c.threshold.value = -9;
  c.knee.value = 6;
  c.ratio.value = 12;
  c.attack.value = 0.002;
  c.release.value = 0.12;
  return c;
}

/** Makes the sound of one press, unless something needs quiet. */
export function sound(look: Look, press: Press) {
  if (hushed() || document.hidden) return;
  try {
    // A little later than now: what is asked for in the past loses its first, clearest moment.
    const go = (late: number) => audio && desk && play(audio, desk, look, press, audio.currentTime + late);
    const waking = wake();
    if (waking) void waking.then(() => go(0.04), () => {});
    else go(0.012);
  } catch {
    // No sound in this browser.
  }
}

/** Listens for presses on the circles; the answer stops it. */
export function listenPress(look: Look) {
  const press = (e: MouseEvent) => {
    if (e.button !== 0 || !pressNow()) return;
    const what = pressOf(e.target);
    if (what) sound(look, what);
  };
  const ready = (e: PointerEvent) => {
    if (e.button !== 0 || !pressNow() || hushed() || !pressOf(e.target)) return;
    try {
      void wake()?.catch(() => {});
    } catch {
      // No sound in this browser.
    }
  };
  document.addEventListener("pointerdown", ready, true);
  document.addEventListener("click", press, true);
  return () => {
    document.removeEventListener("pointerdown", ready, true);
    document.removeEventListener("click", press, true);
  };
}
