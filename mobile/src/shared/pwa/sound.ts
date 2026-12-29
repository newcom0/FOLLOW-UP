// The soft sounds of the app itself (a message, a notification, a nudge): the website makes them in the browser, here they
// were made once by the same code and packed (shared/music/press-files.ts).
import { createAudioPlayer } from "expo-audio";
import { CHIME_FILES } from "@/shared/music/press-files";
import "@/shared/phone/sound-mode";

export type ChimeKind = keyof typeof CHIME_FILES;
let last = 0;

/** False: it could not be played. `preview`: asked for by a press, so also right after another one. */
export function playChime(kind: ChimeKind, preview = false): boolean {
  if (document.hidden) return false;
  const now = Date.now();
  if (!preview && now - last < 1500) return true;
  last = now;
  try {
    const { file, level } = CHIME_FILES[kind], player = createAudioPlayer(file, { updateInterval: 60_000 });
    player.volume = level;
    player.play();
    // Longer than either of them. (With the phone's silent switch on nothing plays, so nothing would say it is over.)
    setTimeout(() => player.release(), 2500);
    return true;
  } catch {
    return false;
  }
}
