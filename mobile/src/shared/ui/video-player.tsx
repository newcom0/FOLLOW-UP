// A video, in the app: a twin of the website's file. The app has no player of its own, so a press opens the video in the
// phone's (its browser plays an address, its video app a file that is still on the phone).
import { Play } from "lucide-react";
import { useFmt } from "@/shared/lib/i18n";
import { cn } from "@/shared/lib/utils";

/** In points: what an upright video has of a phone, with its words still above it and the next pictures under it. */
const HIGHEST = 320;

export function VideoPlayer({ src, name, width, height, className }: { src: string; name?: string; width?: number | null; height?: number | null; className?: string }) {
  const { tr } = useFmt();
  // The shape of the video, but never so high that an empty box fills the screen: one that stands upright is narrow instead.
  const shape = Math.max(0.5, width && height ? width / height : 16 / 9);
  return (
    <button
      type="button"
      onClick={() => window.open(src)}
      aria-label={name ? tr(`شغّل الفيديو ${name}`, `Play the video ${name}`) : tr("شغّل الفيديو", "Play the video")}
      style={{ aspectRatio: shape, maxWidth: HIGHEST * shape }}
      className={cn("flex w-full flex-col items-center justify-center gap-2 rounded-xl bg-black px-4 text-sm font-semibold text-white", className)}
    >
      <span className="flex size-14 items-center justify-center rounded-full bg-white/20">
        <Play size={24} fill="currentColor" aria-hidden="true" />
      </span>
      {tr("شغّل الفيديو", "Play the video")}
    </button>
  );
}
