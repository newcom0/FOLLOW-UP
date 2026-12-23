import { ImagePlus, X } from "lucide-react";
import { useId, useRef, useState } from "react";
import { ApiError } from "@/shared/api";
import type { User } from "@/shared/api/types";
import { useFmt } from "@/shared/lib/i18n";
import { usePasteFiles } from "@/shared/lib/paste-files";
import { cn } from "@/shared/lib/utils";
import { Avatar, Button, CopyPictureButton, errorText, useToast } from "@/shared/ui";
import { chatApi } from "../../../api";
import { emojiName, SERVER_EMOJI } from "../../../rules";
import { emojiPicture } from "../../../servers";
import type { Server, ServerEmoji } from "../../../types";
import { CustomEmoji } from "../../custom-emoji";
import { SectionHead } from "./parts";

/** A free name for a new emoji: from its file, with "_2", "_3"… when the server already has it. */
function freeName(file: string, taken: Set<string>) {
  const base = emojiName(file) || "emoji";
  let name = base;
  for (let n = 2; taken.has(name.toLowerCase()); n++) name = `${base.slice(0, 32 - String(n).length - 1)}_${n}`;
  taken.add(name.toLowerCase());
  return name;
}

/**
 * The server's own emoji, like Discord's: upload pictures (several at once), each named from its file and renamed in
 * place, up to 50; who uploaded each one; delete with the "x". Members then write them as ":name:".
 */
export function EmojiSection({ server, people, onChanged }: { server: Server; people: Map<number, User>; onChanged: () => void }) {
  const { tr, num, lang } = useFmt();
  const toast = useToast();
  const id = useId();
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const left = SERVER_EMOJI.max - server.emoji.length;
  const nameOf = (u: User | undefined) => (u ? (lang === "en" && u.name_en ? u.name_en : u.name) : "—");

  const upload = async (files: File[]) => {
    if (!files.length) return;
    setBusy(true);
    const taken = new Set(server.emoji.map((e) => e.name.toLowerCase()));
    let added = 0;
    for (const file of files.slice(0, left)) {
      try {
        if (!(SERVER_EMOJI.types as readonly string[]).includes(file.type)) throw new Error(tr("نوع غير مسموح", "type not allowed"));
        const picture = await emojiPicture(file);
        if (picture.size > SERVER_EMOJI.bytes) throw new Error(tr("أكبر من 256 ك.ب.", "bigger than 256 KB"));
        await chatApi.addEmoji(server.id, picture, freeName(file.name, taken));
        added++;
      } catch (e) {
        toast(tr(`«${file.name}»: `, `"${file.name}": `) + (e instanceof ApiError ? errorText(e, tr) : (e as Error).message));
      }
    }
    if (files.length > left) toast(tr(`لم يُرفع ${num(files.length - left)}: امتلأت الخانات.`, `${files.length - left} not uploaded: no slots left.`));
    if (added) toast(tr(`رُفع ${num(added)} من الرموز.`, `${added} emoji uploaded.`));
    setBusy(false);
    onChanged();
  };

  const part = useRef<HTMLElement>(null);
  usePasteFiles(part, (pasted) => void upload(pasted), !busy && left > 0);

  return (
    <section ref={part} aria-labelledby={`${id}-h`} className="flex flex-col gap-6">
      <SectionHead
        id={`${id}-h`}
        title={tr("الرموز التعبيرية", "Emoji")}
        body={tr(
          `أضف حتى ${num(SERVER_EMOJI.max)} رمزاً خاصاً بخادمك. يكتبه الأعضاء في قنواته بـ :الاسم: ويتفاعلون به مع الرسائل.`,
          `Add up to ${SERVER_EMOJI.max} custom emoji for your server. Members write them as :name: in its channels and react with them.`,
        )}
      />

      <div className="flex flex-col gap-4 rounded-xl border border-line bg-card-2 p-4 sm:flex-row sm:items-center sm:justify-between">
        <ul className="flex flex-col gap-1 text-xs text-muted">
          <li className="text-[11px] font-semibold tracking-wide text-text uppercase">{tr("شروط الرفع", "Upload requirements")}</li>
          <li>{tr("صورة PNG أو JPEG أو WebP أو GIF (المتحركة تبقى متحركة)، حتى 256 ك.ب.", "A PNG, JPEG, WebP or GIF (animated stays animated), up to 256 KB.")}</li>
          <li>{tr("نصغّرها إلى 128×128 دون قصّ. الأفضل صورة مربعة بخلفية شفافة.", "We fit it in 128×128 without cropping. A square picture with a clear background looks best.")}</li>
          <li>{tr("الاسم يؤخذ من اسم الملف: حروف وأرقام و _ ، من حرفين.", "The name comes from the file name: letters, digits and _, at least 2.")}</li>
        </ul>
        <div className="flex shrink-0 flex-col items-stretch gap-2 sm:items-end">
          <Button onClick={() => input.current?.click()} disabled={busy || left <= 0}>
            <ImagePlus size={17} aria-hidden="true" />
            {busy ? tr("يرفع…", "Uploading…") : tr("ارفع رمزاً", "Upload emoji")}
          </Button>
          <input
            ref={input}
            type="file"
            multiple
            accept={SERVER_EMOJI.types.join(",")}
            aria-label={tr("اختر صور الرموز", "Choose emoji pictures")}
            className="sr-only"
            tabIndex={-1}
            onChange={(e) => {
              const files = [...(e.target.files ?? [])];
              e.target.value = "";
              upload(files);
            }}
          />
        </div>
      </div>

      <div className="flex flex-col gap-2">
        <div className="flex items-center justify-between text-xs font-semibold text-muted">
          <span>{tr("الرموز", "Emoji")}</span>
          <span>{tr(`الخانات المتاحة: ${num(left)} من ${num(SERVER_EMOJI.max)}`, `${left} of ${SERVER_EMOJI.max} slots available`)}</span>
        </div>
        <div aria-hidden="true" className="h-1.5 overflow-hidden rounded-full bg-line">
          <div className="h-full rounded-full bg-accent transition-[width]" style={{ width: `${(server.emoji.length / SERVER_EMOJI.max) * 100}%` }} />
        </div>
      </div>

      {server.emoji.length === 0 ? (
        <button type="button" onClick={() => input.current?.click()} className="flex flex-col items-center gap-2 rounded-xl border border-dashed border-line-strong p-8 text-sm text-muted transition-colors hover:border-accent hover:text-text">
          <ImagePlus size={26} aria-hidden="true" />
          {tr("لا رموز بعد. ارفع أول رمز لخادمك.", "No emoji yet. Upload your server's first one.")}
        </button>
      ) : (
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-line text-start text-[11px] font-semibold tracking-wide text-muted uppercase">
              <th scope="col" className="w-16 py-2 text-start">{tr("الصورة", "Image")}</th>
              <th scope="col" className="py-2 text-start">{tr("الاسم", "Name")}</th>
              <th scope="col" className="hidden py-2 text-start sm:table-cell">{tr("رفعه", "Uploaded by")}</th>
              <th scope="col" className="w-10 py-2"><span className="sr-only">{tr("حذف", "Delete")}</span></th>
            </tr>
          </thead>
          <tbody>
            {server.emoji.map((e) => (
              <EmojiRow key={e.id} emoji={e} uploader={people.get(e.by)} uploaderName={nameOf(people.get(e.by))} onChanged={onChanged} />
            ))}
          </tbody>
        </table>
      )}
    </section>
  );
}

function EmojiRow({ emoji, uploader, uploaderName, onChanged }: { emoji: ServerEmoji; uploader?: User; uploaderName: string; onChanged: () => void }) {
  const { tr } = useFmt();
  const toast = useToast();
  const [name, setName] = useState(emoji.name);
  const [error, setError] = useState<string>();
  const errorId = useId();

  const save = async () => {
    const next = name.trim();
    if (next === emoji.name) return setError(undefined);
    try {
      await chatApi.renameEmoji(emoji.id, next);
      setError(undefined);
      onChanged();
    } catch (e) {
      setError(errorText(e, tr));
    }
  };
  const remove = async () => {
    try {
      await chatApi.deleteEmoji(emoji.id);
      toast(tr(`حُذف الرمز :${emoji.name}:.`, `Deleted :${emoji.name}:.`));
      onChanged();
    } catch (e) {
      toast(errorText(e, tr));
    }
  };

  return (
    <tr className="group border-b border-line last:border-0">
      <td className="py-2.5">
        <span className="relative flex size-10 items-center justify-center rounded-lg bg-card-2">
          <CustomEmoji emoji={emoji} className="size-8" />
          {/* The emoji's picture can be copied (19 December 2026: pictures can be copied everywhere). */}
          <CopyPictureButton url={emoji.url} name={`:${emoji.name}:`} className="absolute -end-2 -top-2 size-6 opacity-0 transition-opacity group-hover:opacity-100 focus-visible:opacity-100 pointer-coarse:opacity-100 [&_svg]:size-3" />
        </span>
      </td>
      <td className="py-2.5 pe-3">
        <div className={cn("flex max-w-xs items-center rounded-lg border bg-card-2 px-2.5 transition-colors focus-within:border-accent", error ? "border-danger" : "border-transparent hover:border-line")}>
          <input
            dir="auto"
            value={name}
            maxLength={32}
            aria-label={tr(`اسم الرمز :${emoji.name}:`, `Name of :${emoji.name}:`)}
            aria-invalid={!!error}
            aria-describedby={error ? errorId : undefined}
            onChange={(e) => setName(e.target.value)}
            onBlur={save}
            onKeyDown={(e) => {
              if (e.key === "Enter") e.currentTarget.blur();
              if (e.key === "Escape" && (name !== emoji.name || error)) {
                e.preventDefault(); // the name only, not the window it is in
                setName(emoji.name);
                setError(undefined);
              }
            }}
            className="h-9 min-w-0 flex-1 bg-transparent outline-none"
          />
        </div>
        {error && (
          <p id={errorId} className="mt-1 text-xs text-danger">
            {error}
          </p>
        )}
      </td>
      <td className="hidden py-2.5 sm:table-cell">
        <span className="flex items-center gap-2">
          {uploader && <Avatar user={uploader} size="sm" />}
          <span className="truncate">{uploaderName}</span>
        </span>
      </td>
      <td className="py-2.5 text-end">
        <button
          type="button"
          onClick={remove}
          aria-label={tr(`احذف :${emoji.name}:`, `Delete :${emoji.name}:`)}
          className="inline-flex size-8 items-center justify-center rounded-full text-muted transition-colors hover:bg-danger/10 hover:text-danger md:opacity-0 md:group-focus-within:opacity-100 md:group-hover:opacity-100"
        >
          <X size={17} aria-hidden="true" />
        </button>
      </td>
    </tr>
  );
}
