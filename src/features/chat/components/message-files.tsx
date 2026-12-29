import { Download } from "lucide-react";
import { FileLink, isImage, isPdf, sizeText, type Attachment } from "@/features/attachments";
import { copyImage } from "@/shared/lib/clipboard";
import { readableName } from "@/shared/lib/file-name";
import { useFmt } from "@/shared/lib/i18n";
import { stableUrl } from "@/shared/lib/stable-url";
import { cn } from "@/shared/lib/utils";
import { isTextFile } from "../rules";
import type { Message } from "../types";

/** A message's files by how they show: recordings to play, pictures, texts with their first lines, and the rest. */
export function filesOf(m: Pick<Message, "files">) {
  const voices = m.files.filter((f) => f.voice);
  const pictures = m.files.filter((f) => !f.voice && isImage(f.mime));
  const texts = m.files.filter((f) => !f.voice && !isImage(f.mime) && isTextFile(f.name));
  const others = m.files.filter((f) => !f.voice && !isImage(f.mime) && !isTextFile(f.name));
  return { voices, pictures, texts, others };
}

/** The message's pictures from edge to edge of its bubble: one as it is, several as an album. A press opens the viewer. */
export function MessagePictures({ pictures, onView, className }: { pictures: Attachment[]; onView: (index: number) => void; className?: string }) {
  const { tr } = useFmt();
  const one = pictures.length === 1;
  return (
    <ul aria-label={tr("صور", "Pictures")} className={cn("cm-pics", one ? "is-one" : "is-album", pictures.length % 2 === 1 && !one && "is-odd", className)}>
      {pictures.map((f, i) => (
        <li key={f.id}>
          <button
            type="button"
            onClick={() => onView(i)}
            // Ctrl+C on a focused picture copies it, ready to paste with Ctrl+V.
            onKeyDown={(e) => {
              if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "c") {
                e.preventDefault();
                copyImage(stableUrl(f.url)).catch(() => {});
              }
            }}
            aria-label={tr(`اعرض الصورة ${readableName(f.name)}`, `View the picture ${readableName(f.name)}`)}
          >
            {/* A user's file (a data: link in the demo, a short-lived link later): next/image can't optimise those. */}
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={stableUrl(f.url)} alt="" loading="lazy" />
          </button>
        </li>
      ))}
    </ul>
  );
}

/** The other files, one under the other: a round sign, the name, and the size. A PDF opens in a window, the rest download. */
export function MessageFiles({ files }: { files: Attachment[] }) {
  const { lang } = useFmt();
  return (
    <ul className="flex min-w-0 flex-col gap-1.5">
      {files.map((f) => {
        const name = readableName(f.name);
        const kind = /\.([a-z0-9]{1,4})$/i.exec(name)?.[1].toUpperCase();
        return (
          <li key={f.id} className="min-w-0">
            <FileLink file={f} url={stableUrl(f.url)} name={name} className="cm-file">
              <span aria-hidden="true" className="cm-file-sign">
                {isPdf(f) || !kind ? <Download size={19} /> : <span dir="ltr">{kind}</span>}
              </span>
              <span className="flex min-w-0 flex-col">
                <span dir="auto" className="truncate text-sm font-medium">
                  {name}
                </span>
                <span className="text-xs text-muted">{sizeText(f.size, lang)}</span>
              </span>
            </FileLink>
          </li>
        );
      })}
    </ul>
  );
}
