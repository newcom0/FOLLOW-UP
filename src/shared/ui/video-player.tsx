import { Download, VideoOff } from "lucide-react";
import { useState } from "react";
import { useFmt } from "@/shared/lib/i18n";
import { cn } from "@/shared/lib/utils";

/**
 * A video that plays where it stands. `width` and `height` (in points) keep its place while it loads. A signed address is
 * another one each hour: the player keeps the one it began with, so that it doesn't start again when the page's data is
 * read anew, and takes the newest when its own no longer opens. One this browser can't play can be downloaded.
 */
export function VideoPlayer({ src, name, width, height, className }: { src: string; name?: string; width?: number | null; height?: number | null; className?: string }) {
  const { tr } = useFmt();
  const [mine, setMine] = useState(src);
  const [failed, setFailed] = useState<string>();
  if (failed === src) {
    return (
      <div className={cn("flex flex-col items-center justify-center gap-2 rounded-xl border border-line bg-card-2 px-4 py-8 text-center text-sm text-muted", className)}>
        <VideoOff size={20} aria-hidden="true" />
        {tr("لا يستطيع هذا المتصفح تشغيل الفيديو.", "This browser can't play the video.")}
        <a href={src} download={name} className="flex items-center gap-1.5 font-semibold text-text hover:underline">
          <Download size={14} aria-hidden="true" />
          {tr("نزّله", "Download it")}
        </a>
      </div>
    );
  }
  return (
    // What people upload has no captions.
    // eslint-disable-next-line jsx-a11y/media-has-caption
    <video
      // A moment after the start: an iPhone shows nothing of a video before it plays, and the very first picture is often black.
      src={mine.includes("#") ? mine : `${mine}#t=0.1`}
      controls
      playsInline
      preload="metadata"
      aria-label={name}
      style={width && height ? { aspectRatio: `${width} / ${height}` } : undefined}
      className={cn("video-player", className)}
      onError={() => (mine === src ? setFailed(src) : setMine(src))}
    />
  );
}
