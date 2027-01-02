// `document.createElement("video")` on the phone: never shown, only asked how long a video is and how large its picture (a
// project's video, and those of an announcement, before they are sent). It answers as the browser's does.
import { blobAt } from "./files";
import { videoFacts } from "./video-facts";

export function videoStandIn() {
  let src = "";
  const it = {
    preload: "",
    muted: false,
    duration: NaN,
    videoWidth: 0,
    videoHeight: 0,
    currentTime: 0,
    onloadedmetadata: null as (() => void) | null,
    ontimeupdate: null as (() => void) | null,
    onerror: null as (() => void) | null,
    get src() {
      return src;
    },
    set src(to: string) {
      src = to;
      blobAt(to)
        .then(videoFacts)
        .catch(() => null)
        .then((facts) => {
          if (src !== to) return;
          if (!facts || facts.length === null) return it.onerror?.();
          it.duration = facts.length;
          it.videoWidth = facts.width;
          it.videoHeight = facts.height;
          it.onloadedmetadata?.();
        });
    },
  };
  return it;
}
