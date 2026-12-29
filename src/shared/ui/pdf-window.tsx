import { Download, ExternalLink, FileText, Printer, RotateCcw } from "lucide-react";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { useFmt } from "@/shared/lib/i18n";
import { NotAPdf } from "@/shared/lib/pdf-read";
import { saveFile } from "@/shared/lib/save-file";
import { cn } from "@/shared/lib/utils";
import { Button } from "./button";
import { Dialog } from "./dialog";
import { LoadingRing } from "./motion";

/** A PDF in the browser's memory. `pages`: each page as a picture, when the site made the PDF itself. */
export interface PdfDocument {
  file: Blob;
  pages?: Blob[];
}

/** The same with addresses the page can show. */
interface Shown {
  file: Blob;
  url: string;
  pages?: string[];
}

/** How long the addresses still work after the window closes: a tab opened from it may be loading its PDF. */
const KEEP_MS = 60_000;

const linkButton = "inline-flex h-10 shrink-0 items-center justify-center gap-2 rounded-lg px-4 text-sm font-medium whitespace-nowrap transition-colors";

/**
 * A PDF inside the site, with a button to download it (Yasser, 24 December 2026: "make me a preview for pdf and I can
 * click a button for download"). A PDF someone uploaded is shown by the browser's own viewer; one the site made shows
 * as its pages' pictures. It is mounted only while open: `load` runs once, and again on "try again".
 *
 * `title`: what the window is called. `fileName`: the name it downloads with. `href`: the file's own address, to
 * download one that turns out not to be a PDF. `onPrint`: adds a print button instead of "open in a new tab".
 */
export function PdfWindow({
  title,
  fileName,
  href,
  load,
  onPrint,
  onClose,
}: {
  title: string;
  fileName: string;
  href?: string;
  load: (signal: AbortSignal) => Promise<PdfDocument>;
  onPrint?: () => void;
  onClose: () => void;
}) {
  const { tr } = useFmt();
  const [doc, setDoc] = useState<Shown | "lost" | "not-pdf" | null>(null);
  const [round, setRound] = useState(0);
  // The newest one: file links run out, and the page may have a fresh one by the time "try again" is pressed.
  const loader = useRef(load);
  useEffect(() => {
    loader.current = load;
  });

  useEffect(() => {
    const stop = new AbortController();
    const urls: string[] = [];
    const address = (b: Blob) => {
      const url = URL.createObjectURL(b);
      urls.push(url);
      return url;
    };
    loader.current(stop.signal).then(
      ({ file, pages }) => {
        if (!stop.signal.aborted) setDoc({ file, url: address(file), pages: pages?.map(address) });
      },
      (e) => {
        if (!stop.signal.aborted) setDoc(e instanceof NotAPdf ? "not-pdf" : "lost");
      },
    );
    return () => {
      stop.abort(); // closed while a big file is still arriving: stop it
      setTimeout(() => urls.forEach((url) => URL.revokeObjectURL(url)), KEEP_MS);
    };
  }, [round]);

  // The focus goes back to what opened the window: the browser does it only for a window that is closed, and this one
  // is taken off the page. (Read before the window opens, given back after it is gone.)
  const opener = useRef<Element | null>(null);
  useLayoutEffect(() => {
    opener.current ??= document.activeElement;
  }, []);
  useEffect(
    () => () => {
      if (opener.current instanceof HTMLElement && opener.current.isConnected) opener.current.focus({ preventScroll: true });
    },
    [],
  );

  const ready = doc !== null && typeof doc === "object" ? doc : null;

  return (
    <Dialog
      open
      onClose={onClose}
      className="max-w-5xl"
      title={
        <span className="flex min-w-0 items-center gap-2">
          <FileText size={18} aria-hidden="true" className="shrink-0 text-accent-ink" />
          <span dir="auto" className="line-clamp-1 break-all">
            {title}
          </span>
        </span>
      }
      footer={
        <>
          {onPrint && (
            <Button variant="secondary" onClick={onPrint} disabled={!ready}>
              <Printer size={16} aria-hidden="true" />
              {tr("اطبع", "Print")}
            </Button>
          )}
          {!onPrint && ready && (
            <a href={ready.url} target="_blank" rel="noopener" className={cn(linkButton, "border border-line bg-card hover:bg-card-2")}>
              <ExternalLink size={16} aria-hidden="true" />
              {tr("افتح في تبويب جديد", "Open in a new tab")}
            </a>
          )}
          {doc === "not-pdf" && href ? (
            <a href={href} download={fileName} className={cn(linkButton, "bg-accent text-on-accent hover:bg-accent-hover")}>
              <Download size={16} aria-hidden="true" />
              {tr("نزّل", "Download")}
            </a>
          ) : (
            <Button disabled={!ready} onClick={() => ready && saveFile(fileName, ready.file)}>
              <Download size={16} aria-hidden="true" />
              {tr("نزّل", "Download")}
            </Button>
          )}
        </>
      }
    >
      {/* To the window's edges, and always as high: it doesn't jump when the file arrives. */}
      <div className="-mx-[1.35rem] -mt-[0.35rem] -mb-[1.35rem] h-[calc(85dvh-9rem)] min-h-40 bg-bg">
        {doc === null && (
          <p role="status" className="flex h-full flex-col items-center justify-center gap-3 text-sm text-muted">
            <LoadingRing />
            {tr("جارٍ فتح الملف…", "Opening the file…")}
          </p>
        )}
        {doc === "not-pdf" && (
          <div role="alert" className="flex h-full flex-col items-center justify-center gap-2 px-6 text-center text-sm">
            <p className="font-medium">{tr("لا يمكن عرض هذا الملف.", "This file can't be shown.")}</p>
            <p className="text-muted">{tr("ليس ملف PDF سليماً، لكن يمكنك تنزيله.", "It isn't a proper PDF, but you can download it.")}</p>
          </div>
        )}
        {doc === "lost" && (
          <div role="alert" className="flex h-full flex-col items-center justify-center gap-3 px-6 text-center text-sm">
            <p className="font-medium">{tr("تعذّر فتح الملف.", "The file couldn't be opened.")}</p>
            <p className="text-muted">
              {href
                ? tr("ربما انقطع الاتصال، أو انتهت صلاحية رابط الملف. أعد المحاولة، وإن لم يفتح فحدّث الصفحة.", "The connection may have dropped, or the file's link ran out. Try again, and if it doesn't open, refresh the page.")
                : tr("حاول مرة أخرى.", "Please try again.")}
            </p>
            <Button
              variant="secondary"
              size="sm"
              onClick={() => {
                setDoc(null);
                setRound((n) => n + 1);
              }}
            >
              <RotateCcw size={14} aria-hidden="true" />
              {tr("أعد المحاولة", "Try again")}
            </Button>
          </div>
        )}
        {ready?.pages && <Pages pages={ready.pages} />}
        {ready && !ready.pages && <Viewer url={ready.url} title={title} />}
      </div>
    </Dialog>
  );
}

/** The browser's own viewer, without its bar (the window has the buttons). Most phones have none: the words say so. */
function Viewer({ url, title }: { url: string; title: string }) {
  const { tr } = useFmt();
  const frame = useRef<HTMLIFrameElement>(null);
  // Chrome's viewer takes the keyboard when it is ready, and Escape would no longer close the window. In its first
  // seconds the keyboard goes back to the window, unless the mouse is over the file (someone pressed into it).
  useEffect(() => {
    const el = frame.current;
    if (!el) return;
    let last = document.activeElement;
    let over = false;
    const seen = () => void (document.activeElement !== el && (last = document.activeElement));
    const taken = () => {
      if (document.activeElement === el && !over && last instanceof HTMLElement) last.focus({ preventScroll: true });
    };
    const inside = () => void (over = true);
    const outside = () => void (over = false);
    const stop = new AbortController();
    const { signal } = stop;
    document.addEventListener("focusin", seen, { signal });
    el.addEventListener("pointerenter", inside, { signal });
    el.addEventListener("pointerleave", outside, { signal });
    // The page is not told when a frame takes the focus by itself: look a few times.
    const look = setInterval(taken, 150);
    const enough = setTimeout(() => clearInterval(look), 4000);
    return () => {
      stop.abort();
      clearInterval(look);
      clearTimeout(enough);
    };
  }, [url]);
  if (navigator.pdfViewerEnabled === false)
    return (
      <p className="flex h-full flex-col items-center justify-center gap-3 px-6 text-center text-sm text-muted">
        <FileText size={32} aria-hidden="true" className="text-faint" />
        {tr("هذا المتصفح لا يعرض ملفات PDF داخل الصفحة. نزّل الملف لتفتحه.", "This browser can't show PDF files inside a page. Download the file to open it.")}
      </p>
    );
  return <iframe ref={frame} src={`${url}#toolbar=0&navpanes=0&view=FitH`} title={title} className="size-full border-0" />;
}

/** The pages one under the other, like paper on a desk. On a phone they keep a readable size and move sideways too. */
function Pages({ pages }: { pages: string[] }) {
  const { tr } = useFmt();
  return (
    <ol aria-label={tr("صفحات الملف", "The file's pages")} className="flex size-full flex-col gap-4 overflow-auto p-4 sm:p-6">
      {pages.map((url, i) => (
        <li key={url} className="w-[42rem] shrink-0 sm:w-full">
          {/* A picture made here a moment ago (a blob: link): next/image can't optimise those. */}
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={url} alt={tr(`الصفحة ${i + 1} من ${pages.length}`, `Page ${i + 1} of ${pages.length}`)} className="block w-full border border-line bg-white shadow-md" />
        </li>
      ))}
    </ol>
  );
}
