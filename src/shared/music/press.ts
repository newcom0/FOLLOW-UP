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
const strings = new Map<number, AudioBuffer>();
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
/** A plucked gut string (Karplus-Strong), made once for each note. */
function string({ a, out, t }: Bench, freq: number, loud: number) {
  const key = Math.round(freq * 10) + a.sampleRate;
  let b = strings.get(key);
  if (!b) {
    const long = Math.floor(a.sampleRate * 1.3), period = Math.round(a.sampleRate / freq);
    b = a.createBuffer(1, long, a.sampleRate);
    const d = b.getChannelData(0);
    let was = 0;
    // A soft finger, not a nail: the first noise is smoothed.
    for (let i = 0; i < period; i++) d[i] = was = was * 0.55 + (Math.random() * 2 - 1) * 0.45;
    // Only what swings is a tone: what is left over would push the speaker to one side.
    const lean = d.subarray(0, period).reduce((sum, v) => sum + v, 0) / period;
    for (let i = 0; i < period; i++) d[i] -= lean;
    for (let i = period; i < long; i++) d[i] = (d[i - period] + d[Math.max(0, i - period - 1)]) * 0.5 * 0.9965;
    strings.set(key, b);
  }
  const s = a.createBufferSource(), g = a.createGain();
  s.buffer = b;
  g.gain.setValueAtTime(loud, t);
  g.gain.setTargetAtTime(0, t + 0.5, 0.22);
  s.connect(g).connect(out);
  s.start(t);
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
  lyre(at, f, back) {
    string(at, back ? f / 1.335 : f, 0.9);
    string({ ...at, t: at.t + 0.045 }, back ? f / 2 : f * 1.5, 0.42);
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
