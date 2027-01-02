import { ImagePlus, Play, Plus, RotateCcw, X } from "lucide-react";
import { useRef } from "react";
import { useDropFiles } from "@/shared/lib/drop-files";
import { useFmt } from "@/shared/lib/i18n";
import { usePasteFiles } from "@/shared/lib/paste-files";
import { cn } from "@/shared/lib/utils";
import { PasteButton } from "@/shared/ui";
import { MEDIA_ACCEPT, MEDIA_LIMITS as L } from "../media";
import type { MediaDraft, MediaItem } from "./use-media-draft";

/**
 * The pictures and videos in the announcement's form: one quiet button until there are some, then a small square for each,
 * with how much of it has gone up. Chosen, dropped anywhere on the form, or pasted.
 */
export function MediaFields({ draft, error }: { draft: MediaDraft; error?: string }) {
  const { tr } = useFmt();
  const box = useRef<HTMLDivElement>(null), input = useRef<HTMLInputElement>(null);
  const { items, add } = draft;
  usePasteFiles(box, add);
  const over = useDropFiles(box, add);
  const says = draft.problem ?? error;
  const choose = () => input.current?.click();

  return (
    <div ref={box} className="flex flex-col gap-2">
      <input
        ref={input}
        type="file"
        multiple
        accept={MEDIA_ACCEPT}
        tabIndex={-1}
        aria-hidden="true"
        className="sr-only"
        onChange={(e) => {
          if (e.target.files) add(e.target.files);
          e.target.value = "";
        }}
      />
      {items.length === 0 ? (
        <button
          type="button"
          onClick={choose}
          className={cn("flex items-center gap-3 rounded-lg border border-dashed px-3 py-3 text-start text-sm font-medium transition-colors hover:border-accent", over ? "border-accent bg-accent-soft/40" : "border-line-strong")}
        >
          <ImagePlus size={18} aria-hidden="true" className="shrink-0" />
          <span className="flex flex-col gap-0.5">
            {tr("أضف صوراً أو فيديو", "Add pictures or a video")}
            <span className="text-[13px] font-normal text-muted">
              {over ? (
                tr("أفلت الملفات هنا", "Drop the files here")
              ) : (
                <>
                  {/* A finger can't drag files here. */}
                  <span className="pointer-coarse:hidden">{tr("اخترها، أو اسحبها إلى هنا، أو الصقها.", "Choose them, drag them here, or paste them.")} </span>
                  {tr(`حتى ${L.most}.`, `Up to ${L.most}.`)}
                </>
              )}
            </span>
          </span>
        </button>
      ) : (
        <section aria-label={tr("الصور والفيديو", "Pictures and videos")} className="flex flex-col gap-3 rounded-lg border border-line p-3">
          <p className="flex items-center gap-2 font-semibold">
            <ImagePlus size={18} aria-hidden="true" />
            {tr("الصور والفيديو", "Pictures and videos")}
            <span className="num ms-auto text-xs font-normal text-muted">
              {items.length}/{L.most}
            </span>
          </p>
          <ul className="grid grid-cols-3 gap-2 sm:grid-cols-4 lg:pointer-fine:grid-cols-6">
            {items.map((i) => (
              <Tile key={i.key} item={i} onRemove={() => draft.remove(i.key)} onAgain={() => draft.again(i.key)} />
            ))}
            {items.length < L.most && (
              <li>
                <button
                  type="button"
                  onClick={choose}
                  className={cn("flex aspect-square w-full flex-col items-center justify-center gap-1 rounded-lg border border-dashed text-xs text-muted transition-colors hover:border-accent hover:text-text", over ? "border-accent" : "border-line-strong")}
                >
                  <Plus size={18} aria-hidden="true" />
                  {tr("أضف المزيد", "Add more")}
                </button>
              </li>
            )}
          </ul>
        </section>
      )}
      <PasteButton onFiles={add} className="self-start" />
      {says && (
        <p role="alert" className="text-xs text-danger">
          {says}
        </p>
      )}
    </div>
  );
}

/** One of them: what it shows, how much of it has gone up, and a cross to take it out. One that failed is sent again with a press. */
function Tile({ item: i, onRemove, onAgain }: { item: MediaItem; onRemove: () => void; onAgain: () => void }) {
  const { tr, num } = useFmt();
  const part = Math.round(i.sent * 100), goes = !i.media && !i.wrong;
  return (
    <li className="relative aspect-square overflow-hidden rounded-lg border border-line bg-chip">
      {i.video ? (
        <>
          {/* Its first picture, where the browser draws it. */}
          <video src={`${i.url}#t=0.1`} muted playsInline preload="metadata" aria-hidden="true" tabIndex={-1} className="absolute inset-0 size-full object-cover" />
          <span aria-hidden="true" className="absolute start-1.5 bottom-1.5 flex size-6 items-center justify-center rounded-full bg-black/60 text-white">
            <Play size={12} fill="currentColor" />
          </span>
        </>
      ) : (
        // A file on this computer, or a signed address: next/image can't make those smaller.
        // eslint-disable-next-line @next/next/no-img-element
        <img src={i.url} alt="" className="absolute inset-0 size-full object-cover" />
      )}
      <span className="sr-only">
        {i.name}
        {i.wrong && `: ${i.wrong}`}
      </span>
      {goes && (
        <span role="progressbar" aria-label={tr(`رفع ${i.name}`, `Uploading ${i.name}`)} aria-valuenow={part} className="absolute inset-0 flex flex-col justify-end bg-black/45 p-1.5">
          <span className="num mb-1 text-center text-xs font-semibold text-white">{num(part)}%</span>
          <span className="h-1 overflow-hidden rounded-full bg-white/30">
            <span className="block h-full rounded-full bg-white transition-[width]" style={{ width: `${part}%` }} />
          </span>
        </span>
      )}
      {i.wrong && (
        <button type="button" onClick={onAgain} title={i.wrong} className="absolute inset-0 flex flex-col items-center justify-center gap-1 bg-black/70 p-1 text-center text-xs font-semibold text-white">
          <RotateCcw size={16} aria-hidden="true" />
          {tr("لم يُرفع. حاول مجدداً", "Didn't go up. Try again")}
        </button>
      )}
      <button
        type="button"
        onClick={onRemove}
        aria-label={tr(`أزل ${i.name}`, `Remove ${i.name}`)}
        className="absolute end-1 top-1 flex size-7 items-center justify-center rounded-full bg-black/60 text-white transition-colors hover:bg-black/85"
      >
        <X size={14} aria-hidden="true" />
      </button>
    </li>
  );
}
