// How our sounds live beside the phone's other ones. The phone has one setting for the whole app, so whoever makes a sound
// says here what for, and how long:
// - only presses and short signals: they are laid over the person's own music, and the phone's silent switch keeps them quiet;
// - our music or a voice message is on: the person asked to hear it, so another app's music waits until it is over;
// - a voice message is being recorded: the same, and the microphone may be used.
import { createAudioPlayer, setAudioModeAsync, type AudioPlayer } from "expo-audio";

type Use = "music" | "voice" | "record";

const uses = new Map<symbol, Use>();
let asked = "";
let done: Promise<void> = Promise.resolve();

/** Only a sound of ours makes the other app wait, and a recording makes none: this one is played without being heard, so
    the person's music does not end up in their voice message. */
let silence: AudioPlayer | null = null;
function keepOthersQuiet(on: boolean) {
  if (on === (silence !== null)) return;
  silence?.release();
  silence = on ? createAudioPlayer(require("../../../assets/press/drum-back-0.wav"), { updateInterval: 60_000 }) : null;
  if (!silence) return;
  silence.volume = 0;
  silence.loop = true;
  silence.play();
}

function follow(): Promise<void> {
  const now = new Set(uses.values()), ours = now.size > 0, record = now.has("record");
  const mode = `${ours}/${record}`;
  if (mode === asked) return done;
  asked = mode;
  return (done = done
    .then(() =>
      setAudioModeAsync({
        interruptionMode: ours ? "doNotMix" : "mixWithOthers",
        playsInSilentMode: ours,
        allowsRecording: record,
        shouldPlayInBackground: false,
        shouldRouteThroughEarpiece: false,
      }),
    )
    .then(() => keepOthersQuiet([...uses.values()].includes("record")))
    .catch(() => {
      asked = ""; // asked again the next time
    }));
}
// Before anything plays: a press must not stop the person's music.
void follow();

export interface Turn {
  /** The phone knows it: only now may the sound begin. */
  ready: Promise<void>;
  /** It is over. */
  leave: () => void;
}
export function takeSound(use: Use): Turn {
  const mine = Symbol();
  uses.set(mine, use);
  return { ready: follow(), leave: () => void (uses.delete(mine) && follow()) };
}
