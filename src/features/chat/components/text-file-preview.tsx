import { ChevronDown, ChevronUp, Download, FileText } from "lucide-react";
import { useEffect, useState } from "react";
import { sizeText, type Attachment } from "@/features/attachments";
import { useFmt } from "@/shared/lib/i18n";

/** Lines shown before "Show all". */
const SHOWN_LINES = 8;
/** Letters shown before "Show all" (a few very long lines count too). */
const SHOWN_LETTERS = 700;
/** The most of a file read for the preview; the rest is in the download. */
const READ_LETTERS = 100_000;

/**
 * A Markdown or text file in a message, like Discord (Ali, 7 December 2026): its name, size and a download button,
 * then its first lines as plain text, and "Show all" for the rest. The text is shown as text, never run as a page.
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
      .then((t) => live && setText(t.slice(0, READ_LETTERS)))
      .catch(() => live && setText(""));
    return () => {
      live = false;
    };
  }, [url]);

  const lines = text ? text.replace(/\s+$/, "").split("\n") : [];
  const short = lines.slice(0, SHOWN_LINES).join("\n").slice(0, SHOWN_LETTERS);
  const clipped = !!text && short.length < text.replace(/\s+$/, "").length;
  const cut = text !== null && text.length >= READ_LETTERS;

  return (
    <div className="flex w-full max-w-xl flex-col overflow-hidden rounded-lg border border-line bg-card text-xs">
      <div className="flex items-center gap-2 p-1.5 pe-2">
        <span aria-hidden="true" className="flex size-9 shrink-0 items-center justify-center rounded-md bg-chip text-muted">
          <FileText size={16} />
        </span>
        <span className="flex min-w-0 flex-1 flex-col">
          <span dir="auto" className="truncate font-medium">
            {file.name}
          </span>
          <span className="text-muted">{sizeText(file.size, lang)}</span>
        </span>
        <a href={url} download={file.name} aria-label={tr(`نزّل ${file.name}`, `Download ${file.name}`)} className="rounded-md p-1.5 text-muted hover:bg-chip hover:text-ink">
          <Download size={16} aria-hidden="true" />
        </a>
      </div>
      {text === null && <div aria-hidden="true" className="mx-3 mb-3 h-16 animate-pulse rounded bg-chip" />}
      {!!text && (
        <>
          {/* Latin letters in a fixed-width font (code reads well); Arabic falls through to the site's font, since a
              fixed-width Arabic font pulls the letters of a word apart. */}
          <pre dir="auto" style={{ fontFamily: `ui-monospace, Consolas, Menlo, var(--font-sans)` }} className={`border-t border-line px-3 py-2 text-[12.5px] leading-6 break-words whitespace-pre-wrap ${open ? "max-h-96 overflow-auto" : ""}`}>
            {open ? text : short}
            {open && cut && "\n…"}
          </pre>
          {clipped && (
            <button type="button" aria-expanded={open} onClick={() => setOpen((o) => !o)} className="flex items-center justify-center gap-1 border-t border-line py-1.5 font-medium text-muted hover:bg-chip hover:text-ink">
              {open ? <ChevronUp size={14} aria-hidden="true" /> : <ChevronDown size={14} aria-hidden="true" />}
              {open ? tr("اعرض أقل", "Show less") : tr(`اعرض الكل · ${lines.length} سطر`, `Show all · ${lines.length} lines`)}
            </button>
          )}
        </>
      )}
    </div>
  );
}
