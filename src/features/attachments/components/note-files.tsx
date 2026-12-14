import { FileText, Paperclip, X } from "lucide-react";
import { useId, useRef, useState } from "react";
import { useFmt } from "@/shared/lib/i18n";
import { useLoad } from "@/shared/lib/use-load";
import { attachmentsApi } from "../api";
import { ACCEPT, fileProblem, MAX_FILE_BYTES, sizeText } from "../rules";
import type { AttachmentOwner } from "../types";

/** At most this many files go with one note or request. */
export const MAX_NOTE_FILES = 5;

/**
 * Files chosen in a form before the note exists (14 December 2026, Yasser: "when a monitor sends a request to the CEO
 * she should be able to add a file with it"). They are uploaded with `uploadFiles` once the note is saved.
 */
export function FilePicker({ files, onChange, disabled }: { files: File[]; onChange: (files: File[]) => void; disabled?: boolean }) {
  const { tr, lang } = useFmt();
  const id = useId();
  const input = useRef<HTMLInputElement>(null);
  const [problem, setProblem] = useState<string>();

  const add = (list: FileList | null) => {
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
      if (next.length >= MAX_NOTE_FILES) {
        setProblem(tr(`${MAX_NOTE_FILES} ملفات على الأكثر.`, `At most ${MAX_NOTE_FILES} files.`));
        break;
      }
      if (!next.some((f) => f.name === file.name && f.size === file.size)) next.push(file);
    }
    onChange(next);
    if (input.current) input.current.value = "";
  };

  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-wrap items-center gap-2">
        <input ref={input} id={id} type="file" multiple accept={ACCEPT} disabled={disabled} onChange={(e) => add(e.target.files)} className="sr-only" />
        <label
          htmlFor={id}
          className="flex h-9 cursor-pointer items-center gap-1.5 rounded-lg border border-dashed border-line-strong px-3 text-sm font-medium text-muted transition-colors hover:border-accent hover:text-text has-[:disabled]:cursor-not-allowed"
        >
          <Paperclip size={15} aria-hidden="true" />
          {tr("أرفق ملفاً", "Attach a file")}
        </label>
        <span className="text-xs text-muted">{tr(`حتى ${MAX_NOTE_FILES} ملفات: صور، PDF، Word، Excel…`, `Up to ${MAX_NOTE_FILES} files: pictures, PDF, Word, Excel…`)}</span>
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
export function NoteFiles({ noteId }: { noteId: number }) {
  const { tr, lang } = useFmt();
  const load = useLoad(() => attachmentsApi.list({ type: "note", id: noteId }), [noteId]);
  const files = load.data ?? [];
  if (!files.length) return null;
  return (
    <div className="flex flex-col gap-1.5">
      <p className="flex items-center gap-1.5 text-xs font-semibold text-muted">
        <Paperclip size={13} aria-hidden="true" />
        {tr(`المرفقات (${files.length})`, `Attachments (${files.length})`)}
      </p>
      <ul className="flex flex-wrap gap-2">
        {files.map((a) => (
          <li key={a.id}>
            <a
              href={a.url}
              download={a.name}
              target="_blank"
              rel="noreferrer"
              className="flex max-w-64 items-center gap-2 rounded-lg border border-line bg-card px-2.5 py-1.5 text-sm transition-colors hover:border-accent"
            >
              <FileText size={15} aria-hidden="true" className="shrink-0 text-accent-ink" />
              <span dir="auto" className="min-w-0 truncate">
                {a.name}
              </span>
              <span className="shrink-0 text-xs text-muted">{sizeText(a.size, lang)}</span>
            </a>
          </li>
        ))}
      </ul>
    </div>
  );
}
