import { Film, Play } from "lucide-react";
import { useState } from "react";
import { ImageViewer } from "@/features/attachments";
import { useFmt } from "@/shared/lib/i18n";
import { cn } from "@/shared/lib/utils";
import { copyOnKey, CopyPictureButton, VideoPlayer } from "@/shared/ui";
import { isVideo, wholeWidth } from "../media";
import type { Media } from "../types";

/**
 * The announcement's pictures and videos, in the order they were added. A picture alone is shown whole; several stand in two
 * columns. A press opens a picture over the whole screen, with the others after it; a video plays where it is.
 */
export function MediaGallery({ media }: { media: Media[] }) {
  const { tr } = useFmt();
  const [viewing, setViewing] = useState<number | null>(null);
  const pictures = media.filter((m) => !isVideo(m)), whole = wholeWidth(media), alone = media.length === 1;
  return (
    <>
      <ul aria-label={tr("الصور والفيديو", "Pictures and videos")} className={cn("grid max-w-2xl gap-2", !alone && "grid-cols-2")}>
        {media.map((m, i) => (
          <li key={m.id} className={cn("group relative min-w-0", whole[i] && !alone && "col-span-2")}>
            {isVideo(m) ? (
              <VideoPlayer src={m.url} name={m.name} width={m.width} height={m.height} />
            ) : (
              <>
                <button
                  type="button"
                  onClick={() => setViewing(pictures.indexOf(m))}
                  onKeyDown={copyOnKey(m.url)}
                  aria-label={tr(`اعرض الصورة ${m.name}`, `View the picture ${m.name}`)}
                  className="block w-full overflow-hidden rounded-xl border border-line bg-card-2 transition-colors hover:border-accent"
                >
                  {/* A signed address: next/image can't make those smaller. */}
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={m.url}
                    alt=""
                    width={m.width ?? undefined}
                    height={m.height ?? undefined}
                    loading="lazy"
                    decoding="async"
                    className={alone ? "max-h-[32rem] w-full object-contain" : cn("w-full object-cover", whole[i] ? "aspect-video" : "aspect-square")}
                  />
                </button>
                <CopyPictureButton url={m.url} className="absolute end-2 top-2 opacity-0 transition-opacity group-hover:opacity-100 focus-visible:opacity-100 pointer-coarse:opacity-100" />
              </>
            )}
          </li>
        ))}
      </ul>
      <ImageViewer images={pictures} index={viewing} onIndex={setViewing} onClose={() => setViewing(null)} />
    </>
  );
}

/** The first of them, small, on the announcement's card in the list, with how many more there are. */
export function MediaCover({ media }: { media: Media[] }) {
  const [first, ...more] = media;
  if (!first) return null;
  return (
    <span aria-hidden="true" className="pointer-events-none relative size-18 shrink-0 overflow-hidden rounded-lg border border-line bg-chip sm:size-24">
      {isVideo(first) ? (
        <>
          <span className="absolute inset-0 flex items-center justify-center text-muted">
            <Film size={22} />
          </span>
          <video src={`${first.url}#t=0.1`} muted playsInline preload="metadata" tabIndex={-1} className="absolute inset-0 size-full object-cover" />
          <span className="absolute start-1.5 bottom-1.5 flex size-6 items-center justify-center rounded-full bg-black/60 text-white">
            <Play size={12} fill="currentColor" />
          </span>
        </>
      ) : (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={first.url} alt="" loading="lazy" decoding="async" className="size-full object-cover" />
      )}
      {more.length > 0 && <span className="num absolute end-1.5 bottom-1.5 rounded-full bg-black/60 px-1.5 py-0.5 text-[11px] font-semibold text-white">+{more.length}</span>}
    </span>
  );
}
