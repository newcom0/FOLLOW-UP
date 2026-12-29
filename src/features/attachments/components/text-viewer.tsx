import { Check, Copy, Download, FileText } from "lucide-react";
import { useEffect, useState } from "react";
import { Dialog, LinkedText, Skeleton } from "@/shared/ui";
import { useFmt } from "@/shared/lib/i18n";
import { READ_LETTERS, sizeText } from "../rules";

/** Latin letters in a fixed-width font (code reads well); Arabic falls through to the site's font, since a fixed-width
 *  Arabic font pulls the letters of a word apart. */
export const MONO = { fontFamily: `ui-monospace, Consolas, Menlo, var(--font-sans)` };

/**
 * A text file (.txt, .md, .csv) read in a window instead of only downloading it (Yasser, 21 December 2026, TSK-1229:
 * "put a preview for message files"): its name, size and lines, the text itself (it scrolls, and can be selected and
 * copied), and Copy and Download. The text is shown as text, never run as a page. `text`: already read (a chat
 * message's card read it); otherwise it is read here. If it can't be read (the link expired, the server refuses), the
 * window says so and Download stays.
 */
export function TextViewer({ name, size, url, text: given, onClose }: { name: string; size: number; url: string; text?: string; onClose: () => void }) {
  const { tr, lang } = useFmt();
  const [read, setRead] = useState<string | null | false>(given ?? null);
  const [copied, setCopied] = useState<"yes" | "no" | null>(null);

  useEffect(() => {
    if (given !== undefined) return;
    let live = true;
    fetch(url)
      .then((r) => (r.ok ? r.text() : Promise.reject(new Error(String(r.status)))))
      .then((t) => live && setRead(t))
      .catch(() => live && setRead(false));
    return () => {
      live = false;
    };
  }, [url, given]);

  const whole = typeof read === "string" ? read.replace(/\s+$/, "") : "";
  const cut = whole.length > READ_LETTERS;
  const shown = cut ? whole.slice(0, READ_LETTERS) : whole;
  const lines = whole ? whole.split("\n").length : 0;
  const facts = `${sizeText(size, lang)}${typeof read === "string" ? ` · ${tr(`${lines} سطر`, `${lines} ${lines === 1 ? "line" : "lines"}`)}` : ""}`;

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(whole);
      setCopied("yes");
    } catch {
      setCopied("no");
    }
    window.setTimeout(() => setCopied(null), 2000);
  };

  return (
    <Dialog
      open
      onClose={onClose}
      className="max-w-3xl"
      title={
        <span className="flex min-w-0 items-center gap-2">
          <FileText size={18} aria-hidden="true" className="shrink-0 text-muted" />
          <span dir="auto" className="truncate">
            {name}
          </span>
        </span>
      }
      footer={
        <>
          <span role="status" className="me-auto self-center text-xs text-muted">
            {copied === "yes" ? tr("نُسخ النص.", "Text copied.") : copied === "no" ? tr("تعذّر النسخ.", "Couldn't copy.") : facts}
          </span>
          {typeof read === "string" && whole && (
            <button
              type="button"
              onClick={copy}
              className="inline-flex h-9 items-center gap-2 rounded-lg border border-line bg-card px-3 text-[13px] font-medium hover:bg-card-2"
            >
              {copied === "yes" ? <Check size={15} aria-hidden="true" /> : <Copy size={15} aria-hidden="true" />}
              {tr("انسخ النص", "Copy text")}
            </button>
          )}
          <a href={url} download={name} className="inline-flex h-9 items-center gap-2 rounded-lg bg-accent px-3 text-[13px] font-medium text-on-accent hover:bg-accent-hover">
            <Download size={15} aria-hidden="true" />
            {tr("نزّل", "Download")}
          </a>
        </>
      }
    >
      {read === null && (
        <div aria-label={tr("يُقرأ الملف…", "Reading the file…")} role="status" className="flex flex-col gap-2 rounded-lg bg-card-2 p-4">
          <Skeleton className="h-3.5 w-11/12" />
          <Skeleton className="h-3.5 w-9/12" />
          <Skeleton className="h-3.5 w-10/12" />
          <Skeleton className="h-3.5 w-6/12" />
        </div>
      )}
      {read === false && (
        <p className="rounded-lg bg-card-2 p-4 text-sm text-muted">{tr("تعذّرت قراءة الملف هنا. نزّله لفتحه.", "This file couldn't be read here. Download it to open it.")}</p>
      )}
      {typeof read === "string" &&
        (whole ? (
          <pre dir="auto" style={MONO} className="max-h-[60vh] overflow-auto rounded-lg bg-card-2 p-4 text-start text-[13px] leading-7 break-words whitespace-pre-wrap select-text [unicode-bidi:plaintext]">
            {/* The file as it is: only its web addresses become links. */}
            <LinkedText text={shown} rest={(t) => t} />
            {cut && "\n…"}
          </pre>
        ) : (
          <p className="rounded-lg bg-card-2 p-4 text-sm text-muted">{tr("الملف فارغ.", "The file is empty.")}</p>
        ))}
      {cut && <p className="mt-2 text-xs text-muted">{tr("الملف طويل، يظهر أوله هنا. نزّله لقراءته كاملاً.", "The file is long; its start shows here. Download it to read it all.")}</p>}
    </Dialog>
  );
}
