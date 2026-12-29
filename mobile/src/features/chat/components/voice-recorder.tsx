// The website's microphone button, recording bar and preview, with two things of the phone's own: the words for a
// microphone that may not be used (there is no address bar here), and a bar that listens to the recorder itself, so the
// level that changes ten times a second draws the bar and not the whole chat.
import { useSyncExternalStore, type ComponentProps } from "react";
import * as web from "@web/features/chat/components/voice-recorder";
import type { MicProblem, VoiceRecorder } from "./use-voice-recorder";

export { MicButton, PreviewBar } from "@web/features/chat/components/voice-recorder";

export function micProblemText(problem: MicProblem, tr: (ar: string, en: string) => string) {
  if (problem === "denied")
    return tr(
      "لم يُسمح للتطبيق باستخدام الميكروفون. اسمح به من إعدادات الهاتف: التطبيقات ← منصة المشاريع ← الأذونات ← الميكروفون، ثم اضغط الميكروفون مرة أخرى.",
      "The app isn't allowed to use the microphone. Allow it in the phone's settings: Apps → this app → Permissions → Microphone, then press the microphone again.",
    );
  if (problem === "unsupported") return tr("هذا الهاتف لا يسجّل الصوت.", "This phone can't record sound.");
  return web.micProblemText(problem, tr);
}

export function RecordingBar({ rec, ...rest }: Omit<ComponentProps<typeof web.RecordingBar>, "rec"> & { rec: VoiceRecorder }) {
  const now = useSyncExternalStore(rec.live.subscribe, rec.live.now);
  return <web.RecordingBar {...rest} rec={{ ...rec, ...now }} />;
}
