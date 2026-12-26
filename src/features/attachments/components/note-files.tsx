import { FileText, Paperclip, X } from "lucide-react";
import { useEffect, useId, useRef, useState } from "react";
import { cn } from "@/shared/lib/utils";
import { useFmt } from "@/shared/lib/i18n";
import { usePasteFiles } from "@/shared/lib/paste-files";
import { useLoad } from "@/shared/lib/use-load";
import { copyOnKey, CopyPictureButton, PasteButton } from "@/shared/ui";
import { attachmentsApi } from "../api";
import { ACCEPT, fileProblem, isImage, isTextFile, MAX_FILE_BYTES, sizeText } from "../rules";
import { FileLink } from "./file-link";
import { ImageViewer } from "./image-viewer";
import { TextViewer } from "./text-viewer";
import type { Attachment, AttachmentOwner } from "../types";

/** At most this many files go with one note or request. */
export const MAX_NOTE_FILES = 5;

/** At most this many files go with one task comment or reply (the server's limit too). */
export const MAX_COMMENT_FILES = 10;

/** At most this many files go with a new task, or are added at once while editing one. */
export const MAX_TASK_FILES = 10;

/**
 * Files chosen in a form before the thing they go with exists: a note or a request to the CEO (14 December 2026,
 * Yasser: "when a monitor sends a request to the CEO she should be able to add a file with it"), a new task, or an
 * edited one (15 December 2026, TSK-1060: "add files or images by drag & drop direct to the card of create new tasks,
 * also with the update card"). They are uploaded with `uploadFiles` once it is saved.
 *
 * Files can be chosen with the button, or dropped anywhere on the form around the picker (its nearest `<form>`), which
 * shows a dashed ring while files are held over it, or pasted with Ctrl+V anywhere in the window (17 December 2026).
 */
export function FilePicker({ files, onChange, disabled, max = MAX_NOTE_FILES }: { files: File[]; onChange: (files: File[]) => void; disabled?: boolean; max?: number }) {
  const { tr, lang } = useFmt();
  const id = useId();
  const input = useRef<HTMLInputElement>(null);
  const box = useRef<HTMLDivElement>(null);
  const [problem, setProblem] = useState<string>();
  const [over, setOver] = useState(false);

  const add = (list: FileList | File[] | null) => {
    setProblem(undefined);
    const next = [...files];
    for (const file of Array.from(list ?? [])) {
      const p = fileProblem(file);
      if (p) {
        setProblem(
          p === "type"
            ? tr(`«${file.name}»: هذا النوع غير مسموح.`, `'${file.name}': this type isn't allowed.`)
            : p === "empty"
              ? tr(`«${file.name}» فارغ.`, `'${file.name}' is empty.`)
              : tr(`«${file.name}» أكبر من ${sizeText(MAX_FILE_BYTES, lang)}.`, `'${file.name}' is over ${sizeText(MAX_FILE_BYTES, lang)}.`),
        );
        continue;
      }
      if (next.length >= max) {
        setProblem(tr(`${max} ملفات على الأكثر.`, `At most ${max} files.`));
        break;
      }
      if (!next.some((f) => f.name === file.name && f.size === file.size)) next.push(file);
    }
    onChange(next);
    if (input.current) input.current.value = "";
  };

  usePasteFiles(box, (pasted) => add(pasted), !disabled);

  // Dropping files on the form: the latest `add` is kept in a ref so the listeners, set once, never use old files.
  const addRef = useRef(add);
  useEffect(() => {
    addRef.current = add;
  });
  useEffect(() => {
    const form = box.current?.closest("form");
    if (!form || disabled) return;
    const holdsFiles = (e: DragEvent) => !!e.dataTransfer && Array.from(e.dataTransfer.types).includes("Files");
    let depth = 0; // dragenter/dragleave fire for every child: count them, so the ring doesn't flicker
    const enter = (e: DragEvent) => {
      if (!holdsFiles(e)) return;
      depth++;
      setOver(true);
    };
    const leave = (e: DragEvent) => {
      if (!holdsFiles(e)) return;
      depth = Math.max(0, depth - 1);
      if (!depth) setOver(false);
    };
    const overIt = (e: DragEvent) => {
      if (!holdsFiles(e)) return;
      e.preventDefault(); // allows the drop
      e.dataTransfer!.dropEffect = "copy";
    };
    const drop = (e: DragEvent) => {
      if (!holdsFiles(e)) return;
      e.preventDefault(); // the browser would open the file instead
      depth = 0;
      setOver(false);
      addRef.current(e.dataTransfer!.files);
    };
    form.addEventListener("dragenter", enter);
    form.addEventListener("dragleave", leave);
    form.addEventListener("dragover", overIt);
    form.addEventListener("drop", drop);
    form.classList.add("file-drop");
    return () => {
      form.removeEventListener("dragenter", enter);
      form.removeEventListener("dragleave", leave);
      form.removeEventListener("dragover", overIt);
      form.removeEventListener("drop", drop);
      form.classList.remove("file-drop");
    };
  }, [disabled]);
  useEffect(() => {
    box.current?.closest("form")?.toggleAttribute("data-dropping", over);
  }, [over]);

  return (
    <div ref={box} className={cn("flex flex-col gap-2 rounded-xl border border-dashed p-3 transition-colors", over ? "border-accent bg-accent-soft/40" : "border-line-strong")}>
      <div className="flex flex-wrap items-center gap-2">
        <input ref={input} id={id} type="file" multiple accept={ACCEPT} disabled={disabled} onChange={(e) => add(e.target.files)} className="sr-only" />
        <label
          htmlFor={id}
          className="flex h-9 cursor-pointer items-center gap-1.5 rounded-lg border border-line bg-card px-3 text-sm font-medium transition-colors hover:border-accent has-[:disabled]:cursor-not-allowed"
        >
          <Paperclip size={15} aria-hidden="true" />
          {tr("أرفق ملفاً", "Attach a file")}
        </label>
        <PasteButton onFiles={add} disabled={disabled} className="h-9" />
        <span className="text-xs text-muted">
          {over
            ? tr("أفلت الملفات هنا", "Drop the files here")
            : tr(`أو اسحبها أو الصقها هنا · حتى ${max} ملفات: صور، PDF، Word، Excel…`, `or drag or paste them here · up to ${max} files: pictures, PDF, Word, Excel…`)}
        </span>
      </div>
      {problem && (
        <p role="alert" className="text-xs text-danger">
          {problem}
        </p>
      )}
      {files.length > 0 && (
        <ul aria-label={tr("الملفات المرفقة", "Attached files")} className="flex flex-col gap-1.5">
          {files.map((f, i) => (
            <li key={`${f.name}-${f.size}`} className="flex items-center gap-2 rounded-lg border border-line bg-card-2 px-2.5 py-1.5 text-sm">
              <FileText size={15} aria-hidden="true" className="shrink-0 text-muted" />
              <span dir="auto" className="min-w-0 flex-1 truncate">
                {f.name}
              </span>
              <span className="shrink-0 text-xs text-muted">{sizeText(f.size, lang)}</span>
              <button type="button" disabled={disabled} onClick={() => onChange(files.filter((_, j) => j !== i))} aria-label={tr(`أزل ${f.name}`, `Remove ${f.name}`)} className="rounded p-0.5 text-faint hover:text-danger">
                <X size={14} aria-hidden="true" />
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

/** Uploads the chosen files to a saved note, one after another. Returns the names that failed (none: all went). */
export async function uploadFiles(owner: AttachmentOwner, files: File[]) {
  const failed: string[] = [];
  for (const file of files) await attachmentsApi.upload(owner, file).catch(() => failed.push(file.name));
  return failed;
}

/** A note's files, to open or download: nothing at all when it has none. */
/** A note's or a request's files. */
export function NoteFiles({ noteId }: { noteId: number }) {
  return <OwnerFiles owner={{ type: "note", id: noteId }} />;
}

/**
 * The files of a note, a request or a task comment: pictures as small previews that open the viewer (and can be
 * copied), PDFs as links that open in a window, other files as links that download. `given`: the files the server already sent with it (a comment's
 * `attachments`), so it isn't asked again. `bare`: no "Attachments (n)" line above them (under a comment).
 */
export function OwnerFiles({ owner, given, bare }: { owner: AttachmentOwner; given?: Attachment[]; bare?: boolean }) {
  const { tr, lang } = useFmt();
  const load = useLoad(() => (given ? Promise.resolve(given) : attachmentsApi.list(owner)), [owner.type, owner.id, given?.length ?? -1]);
  const [viewing, setViewing] = useState<number | null>(null);
  // A text file read in its window (TSK-1229).
  const [reading, setReading] = useState<Attachment | null>(null);
  const files = load.data ?? [];
  if (!files.length) return null;
  // Pictures show as small previews that open the viewer, and can be copied (19 December 2026: "everywhere that
  // contains pics, make it able to copy and paste"); other files are links that download.
  const pictures = files.filter((a) => isImage(a.mime));
  const others = files.filter((a) => !isImage(a.mime));
  return (
    <div className="flex flex-col gap-1.5">
      {!bare && (
        <p className="flex items-center gap-1.5 text-xs font-semibold text-muted">
          <Paperclip size={13} aria-hidden="true" />
          {tr(`المرفقات (${files.length})`, `Attachments (${files.length})`)}
        </p>
      )}
      {pictures.length > 0 && (
        <ul className="flex flex-wrap gap-2">
          {pictures.map((a, i) => (
            <li key={a.id} className="group relative">
              <button
                type="button"
                onClick={() => setViewing(i)}
                onKeyDown={copyOnKey(a.url)}
                aria-label={tr(`اعرض الصورة ${a.name}`, `View the picture ${a.name}`)}
                className="block overflow-hidden rounded-lg border border-line bg-card-2 transition-colors hover:border-accent"
              >
                {/* A user's file (a data: link in the demo, a short-lived link later): next/image can't optimise those. */}
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={a.url} alt="" loading="lazy" className="size-20 object-cover" />
              </button>
              <CopyPictureButton url={a.url} name={a.name} className="absolute end-1 top-1 size-7 opacity-0 transition-opacity group-hover:opacity-100 focus-visible:opacity-100 pointer-coarse:opacity-100" />
            </li>
          ))}
        </ul>
      )}
      {others.length > 0 && (
        <ul className="flex flex-wrap gap-2">
          {others.map((a) => (
            <li key={a.id}>
              <FileLink
                file={a}
                target="_blank"
                rel="noreferrer"
                onClick={(e) => {
                  // A text file opens in the reading window (copy and download inside); Ctrl or Shift keep the browser's way.
                  if (!isTextFile(a.name, a.mime) || e.ctrlKey || e.metaKey || e.shiftKey) return;
                  e.preventDefault();
                  setReading(a);
                }}
                className="flex max-w-64 items-center gap-2 rounded-lg border border-line bg-card px-2.5 py-1.5 text-sm transition-colors hover:border-accent"
              >
                <FileText size={15} aria-hidden="true" className="shrink-0 text-accent-ink" />
                <span dir="auto" className="min-w-0 truncate">
                  {a.name}
                </span>
                <span className="shrink-0 text-xs text-muted">{sizeText(a.size, lang)}</span>
              </FileLink>
            </li>
          ))}
        </ul>
      )}
      <ImageViewer images={pictures} index={viewing} onIndex={setViewing} onClose={() => setViewing(null)} />
      {reading && <TextViewer name={reading.name} size={reading.size} url={reading.url} onClose={() => setReading(null)} />}
    </div>
  );
}
