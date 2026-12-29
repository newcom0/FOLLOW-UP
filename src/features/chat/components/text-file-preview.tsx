import { Download, FileText, Maximize2 } from "lucide-react";
import { useEffect, useState } from "react";
import { MONO, sizeText, TextViewer, type Attachment } from "@/features/attachments";
import { useFmt } from "@/shared/lib/i18n";

/** Lines shown in the message. */
const SHOWN_LINES = 8;
/** Letters shown in the message (a few very long lines count too). */
const SHOWN_LETTERS = 700;

/**
 * A Markdown or text file in a message, like Discord (Ali, 7 December 2026): its name, size and a download button,
 * then its first lines as plain text. Pressing anywhere on it (but the download button) opens the whole text in a
 * window, with copy and download (Yasser, 8 December 2026). The text is shown as text, never run as a page.
 * If the file can't be read (the link expired, the server refuses), only the name and the download stay.
 */
export function TextFilePreview({ file, url }: { file: Attachment; url: string }) {
  const { tr, lang } = useFmt();
  const [text, setText] = useState<string | null>(null);
  const [open, setOpen] = useState(false);

  useEffect(() => {
    let live = true;
    fetch(url)
      .then((r) => (r.ok ? r.text() : Promise.reject(new Error(String(r.status)))))
      .then((t) => live && setText(t))
      .catch(() => live && setText(""));
    return () => {
      live = false;
    };
  }, [url]);

  const full = text ? text.replace(/\s+$/, "") : "";
  const lines = full ? full.split("\n") : [];
  const short = lines.slice(0, SHOWN_LINES).join("\n").slice(0, SHOWN_LETTERS);
  const clipped = short.length < full.length;
  const size = sizeText(file.size, lang);
  const count = tr(`${lines.length} سطر`, `${lines.length} lines`);

  return (
    <div className="relative flex w-full max-w-xl flex-col overflow-hidden rounded-lg border border-line bg-card text-xs transition-colors hover:border-line-strong">
      {/* The whole card opens the window (click anywhere); the download button sits above it. */}
      {!!text && (
        <button
          type="button"
          onClick={() => setOpen(true)}
          aria-label={tr(`اعرض ${file.name} كاملاً`, `Open ${file.name}`)}
          className="absolute inset-0 z-0 cursor-zoom-in rounded-lg focus-visible:outline-2 focus-visible:outline-accent"
        />
      )}
      <div className="flex items-center gap-2 p-1.5 pe-2">
        <span aria-hidden="true" className="flex size-9 shrink-0 items-center justify-center rounded-md bg-chip text-muted">
          <FileText size={16} />
        </span>
        <span className="flex min-w-0 flex-1 flex-col">
          <span dir="auto" className="truncate font-medium">
            {file.name}
          </span>
          <span className="text-muted">{size}</span>
        </span>
        <a
          href={url}
          download={file.name}
          aria-label={tr(`نزّل ${file.name}`, `Download ${file.name}`)}
          className="relative z-10 rounded-md p-1.5 text-muted hover:bg-chip hover:text-ink"
        >
          <Download size={16} aria-hidden="true" />
        </a>
      </div>
      {text === null && <div aria-hidden="true" className="mx-3 mb-3 h-16 animate-pulse rounded bg-chip" />}
      {!!text && (
        <>
          <pre dir="auto" style={MONO} className="pointer-events-none border-t border-line px-3 py-2 text-start text-[12.5px] leading-6 break-words whitespace-pre-wrap [unicode-bidi:plaintext]">
            {short}
            {clipped && "…"}
          </pre>
          <span aria-hidden="true" className="pointer-events-none flex items-center justify-center gap-1.5 border-t border-line py-1.5 font-medium text-muted">
            <Maximize2 size={13} />
            {clipped ? tr(`اعرض الكل · ${count}`, `Show all · ${count}`) : tr("اعرض", "Open")}
          </span>
        </>
      )}
      {/* The whole text in the reading window, with copy and download (the same window as the project's files). */}
      {open && <TextViewer name={file.name} size={file.size} url={url} text={full} onClose={() => setOpen(false)} />}
    </div>
  );
}
