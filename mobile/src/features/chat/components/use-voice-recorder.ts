// The website's recorder of voice messages (src/features/chat/components/use-voice-recorder.ts) with the phone's own
// microphone: the same steps and the same names. What it makes is the same too: an m4a file (mono, about 32 kbps), its
// length and its 48 bars.
import { AudioModule, requestRecordingPermissionsAsync, type AudioRecorder } from "expo-audio";
import { Directory, File as DiskFile, Paths } from "expo-file-system";
import { Settings } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { Linking, Platform } from "react-native";
import { MAX_VOICE_SECONDS } from "@/features/attachments";
import { hush } from "@/shared/music";
import { useOnTop } from "@/shared/phone/address";
import { ask, said } from "@/shared/phone/ask";
import { fileFromUri } from "@/shared/phone/files";
import { keysStayDown } from "@/shared/phone/keys-up";
import { takeSound, type Turn } from "@/shared/phone/sound-mode";
import type { MicProblem, VoiceTake } from "@web/features/chat/components/use-voice-recorder";
import { computePeaks, voiceDuration, voiceFileType } from "../voice";

export type { MicProblem, VoiceTake };

type State = "idle" | "asking" | "recording" | "preview";
/** What changes while it listens. */
interface Now {
  elapsed: number;
  levels: number[];
}

/** How often the level is measured: every second time a bar is added, as on the website. */
const TICK_MS = 50;
/** Recordings that were sent or thrown away long ago. */
const OLD_MS = 6 * 3600_000;

const OPTIONS = {
  extension: ".m4a",
  sampleRate: 32_000,
  numberOfChannels: 1,
  bitRate: 32_000,
  isMeteringEnabled: true,
  ...(Platform.OS === "ios" ? { outputFormat: "aac ", audioQuality: 96, linearPCMBitDepth: 16, linearPCMIsBigEndian: false, linearPCMIsFloat: false } : { outputFormat: "mpeg4" as const, audioEncoder: "aac" as const, audioSource: "mic" as const }),
};

/** The level bar of the loudest moment since the last question, which the phone gives in decibels. */
const loudest = (decibels: number | undefined) => (decibels === undefined || decibels <= -160 ? 0 : Math.min(1, 10 ** (decibels / 20)));

function sweep() {
  try {
    const folder = new Directory(Paths.cache, "Audio");
    if (folder.exists) for (const f of folder.list()) if (f instanceof DiskFile && Date.now() - (f.lastModified ?? 0) > OLD_MS) f.delete();
  } catch {
    // The phone cleans this folder itself when it needs room.
  }
}

/** The phone no longer asks: only its settings can allow the microphone now. False: there was no place to say so. */
async function toSettings() {
  const how = await ask({
    title: said("الميكروفون غير مسموح", "The microphone isn't allowed"),
    note: said("لم يعد الهاتف يسأل. اسمح بالميكروفون من الإعدادات، ثم ارجع وسجّل.", "The phone no longer asks. Allow the microphone in the settings, then come back and record."),
    choices: [{ key: "settings", icon: Settings, label: said("افتح إعدادات التطبيق", "Open the app's settings") }],
  });
  if (how) await Linking.openSettings();
  return how !== undefined;
}

interface Live {
  recorder: AudioRecorder;
  turn: Turn;
  timer: ReturnType<typeof setInterval>;
  /** The loudest moment of each tick, for the bars of the finished message. */
  loud: number[];
}

/** One recorder's changing numbers, for the bar alone (./voice-recorder.tsx). */
function makeLive() {
  let now: Now = { elapsed: 0, levels: [] };
  const listeners = new Set<() => void>();
  return {
    now: () => now,
    set: (next: Now) => {
      now = next;
      listeners.forEach((l) => l());
    },
    subscribe: (l: () => void) => {
      listeners.add(l);
      return () => void listeners.delete(l);
    },
  };
}

export function useVoiceRecorder() {
  const [state, setState] = useState<State>("idle");
  const [take, setTake] = useState<VoiceTake>();
  const [problem, setProblem] = useState<MicProblem>();
  const [live] = useState(makeLive);
  const now = useRef<Live | null>(null);
  // The theme's music waits while the microphone listens.
  const listening = state === "asking" || state === "recording";
  useEffect(() => (listening ? hush() : undefined), [listening]);
  /** The preview's link to the recording, let go when the chat closes. */
  const takeUrl = useRef<string | null>(null);
  /** A start asked for while the phone's question is open can be cancelled before it answers. */
  const attempt = useRef(0);
  /** The start that is still waiting for the phone's answer. */
  const asking = useRef(0);

  /** Ends the recording and gives the microphone back. Answers where the file is, and how long it is. */
  const end = useCallback(async (r: Live) => {
    now.current = null;
    clearInterval(r.timer);
    const seconds = r.recorder.getStatus().durationMillis / 1000;
    let uri: string | null = null;
    try {
      await r.recorder.stop();
      uri = r.recorder.uri;
    } catch {
      // Too short to hold any sound.
    }
    r.recorder.release();
    r.turn.leave();
    return { uri, seconds };
  }, []);

  const finish = useCallback(
    async (atLimit: boolean) => {
      const r = now.current;
      if (!r) return;
      const mine = attempt.current, { uri, seconds } = await end(r);
      try {
        if (!uri) throw new Error("Nothing was recorded.");
        const { mime, ext } = voiceFileType("audio/mp4");
        const stamp = new Date().toISOString().slice(0, 19).replace(/[-:T]/g, "");
        const file = await fileFromUri(uri, `voice-${stamp}.${ext}`, mime);
        if (mine !== attempt.current) return;
        const url = URL.createObjectURL(file);
        takeUrl.current = url;
        setTake({ file, url, duration_s: voiceDuration(Math.min(seconds, MAX_VOICE_SECONDS)), peaks: computePeaks(r.loud), atLimit });
        setState("preview");
      } catch {
        if (mine !== attempt.current) return;
        setProblem("failed");
        setState("idle");
      }
    },
    [end],
  );
  const stop = useCallback(() => void finish(false), [finish]);

  const start = useCallback(async () => {
    // A quick press starts it twice (the finger, then the click), before the button is drawn as asking: the phone would
    // ask twice too, and take the second no for "never ask again".
    if (now.current || (asking.current && asking.current === attempt.current)) return true;
    setProblem(undefined);
    const mine = (asking.current = ++attempt.current);
    setState("asking");
    let turn: Turn | null = null, recorder: AudioRecorder | null = null;
    const no = (why?: MicProblem) => {
      recorder?.release();
      turn?.leave();
      if (mine === attempt.current) {
        asking.current = 0;
        setProblem(why);
        setState("idle");
      }
      return false;
    };
    try {
      const may = await requestRecordingPermissionsAsync();
      if (mine !== attempt.current) return no();
      if (!may.granted) return no(may.canAskAgain || !(await toSettings()) ? "denied" : undefined);
      sweep();
      turn = takeSound("record");
      await turn.ready;
      recorder = new AudioModule.AudioRecorder(OPTIONS);
      await recorder.prepareToRecordAsync();
    } catch {
      return no("failed");
    }
    // Cancelled while the phone was asking: let the microphone go at once.
    if (mine !== attempt.current) return no();
    try {
      recorder.record();
    } catch {
      return no("busy");
    }
    const r: Live = { recorder, turn, loud: [], timer: setInterval(tick, TICK_MS) };
    const levels: number[] = [];
    function tick() {
      if (now.current !== r) return;
      const s = r.recorder.getStatus();
      r.loud.push(loudest(s.metering));
      if (r.loud.length % 2) return;
      // Its loudest moment is a little more than how loud it is; the website's bars show the second.
      levels.push(Math.max(...r.loud.slice(-2)) * 0.85);
      const elapsed = Math.min(s.durationMillis / 1000, MAX_VOICE_SECONDS);
      live.set({ elapsed, levels: levels.slice(-64) });
      // The limit: stop and keep what was said (the preview says why it stopped).
      if (elapsed >= MAX_VOICE_SECONDS) void finish(true);
    }
    now.current = r;
    asking.current = 0;
    live.set({ elapsed: 0, levels: [] });
    setState("recording");
    return true;
  }, [finish, live]);

  /** Throws away what is being recorded. */
  const drop = useCallback(() => {
    attempt.current++;
    const r = now.current;
    if (r) void end(r).then(({ uri }) => uri && new DiskFile(uri).delete()).catch(() => {});
  }, [end]);

  const cancel = useCallback(() => {
    drop();
    keysStayDown();
    setState("idle");
    live.set({ elapsed: 0, levels: [] });
  }, [drop, live]);

  /** Forgets the take after it was sent or thrown away. */
  const discard = useCallback(() => {
    if (takeUrl.current) URL.revokeObjectURL(takeUrl.current);
    takeUrl.current = null;
    setTake(undefined);
    keysStayDown();
    setState("idle");
    live.set({ elapsed: 0, levels: [] });
  }, [live]);

  // Out of sight no app may listen: what was said until then is kept, and waits as the preview.
  useEffect(() => {
    const away = () => document.hidden && stop();
    document.addEventListener("visibilitychange", away);
    return () => document.removeEventListener("visibilitychange", away);
  }, [stop]);

  // The same when another page opened over the chat, which stays there under it. One that was only being asked for doesn't begin.
  const top = useOnTop();
  useEffect(() => {
    if (top) return;
    if (asking.current && asking.current === attempt.current) cancel();
    else stop();
  }, [top, stop, cancel]);

  // Leaving the chat while recording lets the microphone go.
  useEffect(
    () => () => {
      if (takeUrl.current) URL.revokeObjectURL(takeUrl.current);
      drop();
    },
    [drop],
  );

  return { state, ...IDLE, live, take, problem, clearProblem: () => setProblem(undefined), start, stop, cancel, discard };
}
const IDLE: Now = { elapsed: 0, levels: [] };

export type VoiceRecorder = ReturnType<typeof useVoiceRecorder>;
