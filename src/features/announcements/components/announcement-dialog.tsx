import { useState } from "react";
import { useRouter } from "next/navigation";
import { ApiError } from "@/shared/api";
import { useFmt } from "@/shared/lib/i18n";
import { Button, Dialog, Field, Input, Textarea, errorText, useToast } from "@/shared/ui";
import { announcementsApi } from "../api";
import { draftOf, inputOf, pollProblem, pollWords, samePoll, type PollDraft } from "../poll";
import { ANNOUNCEMENT_LIMITS as L } from "../rules";
import type { Announcement } from "../types";
import { MediaFields } from "./media-fields";
import { PollFields } from "./poll-fields";
import { useMediaDraft } from "./use-media-draft";

/**
 * Post an announcement to the whole company. Everyone gets a notification; the new announcement opens after (`onCreated`:
 * another way to open it). With `edit` it changes one that is posted already (TSK-1616): nobody is told again. `polls`, `media`:
 * the server keeps polls (TSK-1655), and pictures and videos (TSK-1659), so they can be added; a posted one says so itself.
 */
export function AnnouncementDialog({ open, onClose, onCreated, edit, polls = edit?.poll !== undefined, media = edit?.media !== undefined }: { open: boolean; onClose: () => void; onCreated?: (a: Announcement) => void; edit?: Announcement; polls?: boolean; media?: boolean }) {
  const { tr, num } = useFmt();
  const toast = useToast();
  const router = useRouter();
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [important, setImportant] = useState(false);
  const [poll, setPoll] = useState<PollDraft | null>(null);
  const files = useMediaDraft(open);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string>();
  const [busy, setBusy] = useState(false);

  // Each time the window opens, it starts empty, or with what the announcement says now.
  const [wasOpen, setWasOpen] = useState(open);
  if (open !== wasOpen) {
    setWasOpen(open);
    if (open) {
      setTitle(edit?.title ?? "");
      setBody(edit?.body ?? "");
      setImportant(edit?.important ?? false);
      setPoll(edit?.poll ? draftOf(edit.poll) : null);
      files.start(edit?.media);
      setErrors({});
      setFormError(undefined);
    }
  }

  const asks = poll && inputOf(poll), pollChanged = !samePoll(asks, edit?.poll ? pollWords(edit.poll) : null);
  const mediaChanged = files.items.length !== (edit?.media?.length ?? 0) || files.ids.join() !== (edit?.media ?? []).map((m) => m.id).join();
  const changed = !edit || title.trim() !== edit.title || body.trim() !== edit.body || important !== edit.important || pollChanged || mediaChanged;
  const save = async () => {
    if (!title.trim()) return setErrors({ title: tr("اكتب عنوان الإعلان.", "Enter the announcement's title.") });
    const wrong = asks && pollChanged && pollProblem(asks, tr, edit?.poll?.ends_on);
    if (wrong) return setErrors({ [wrong.field]: wrong.says });
    if (files.failed) return setErrors({ unsent: tr("لم تُرفع بعض الملفات. حاول مجدداً، أو أزلها.", "Some files didn't go up. Try them again, or take them out.") });
    // Left out when it is as it was: a server without them never hears of it.
    const input = { title, body, important, ...(pollChanged ? { poll: asks } : {}), ...(mediaChanged ? { media: files.ids } : {}) };
    setBusy(true);
    setErrors({});
    setFormError(undefined);
    try {
      if (edit) {
        await announcementsApi.update(edit.id, input);
        toast(tr("حُفظ الإعلان.", "The announcement is saved."));
        return onClose();
      }
      const a = await announcementsApi.create(input);
      toast(tr("نُشر الإعلان وأُبلغ الجميع.", "Posted. Everyone has been notified."));
      onClose();
      if (onCreated) onCreated(a);
      else router.push(`/announcements/${a.id}`);
    } catch (e) {
      if (e instanceof ApiError && e.errors) setErrors(e.errors);
      else setFormError(errorText(e, tr));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog
      open={open}
      onClose={onClose}
      title={edit ? tr("تعديل الإعلان", "Edit the announcement") : tr("إعلان جديد", "New announcement")}
      unsaved={edit ? changed : files.items.length > 0}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            {tr("إلغاء", "Cancel")}
          </Button>
          <Button onClick={save} disabled={busy || !changed || files.going !== null}>
            {files.going !== null ? tr(`تُرفع الملفات ${num(Math.round(files.going * 100))}%`, `Uploading ${Math.round(files.going * 100)}%`) : edit ? (busy ? tr("جارٍ الحفظ…", "Saving…") : tr("احفظ التعديل", "Save")) : busy ? tr("جارٍ النشر…", "Posting…") : tr("انشر لكل الشركة", "Post to everyone")}
          </Button>
        </>
      }
    >
      <form
        noValidate
        className="flex flex-col gap-4"
        onSubmit={(e) => {
          e.preventDefault();
          if (changed && files.going === null) save();
        }}
      >
        <Field label={tr("العنوان", "Title")} htmlFor="announcement-title" error={errors.title}>
          {/* eslint-disable-next-line jsx-a11y/no-autofocus -- a dialog moves focus into itself when it opens (WAI-ARIA dialog pattern) */}
          <Input id="announcement-title" autoFocus maxLength={L.title} value={title} invalid={!!errors.title} onChange={(e) => setTitle(e.target.value)} />
        </Field>
        <Field label={tr("النص", "Text")} htmlFor="announcement-body" error={errors.body}>
          <Textarea id="announcement-body" className="min-h-36" maxLength={L.body} value={body} invalid={!!errors.body} onChange={(e) => setBody(e.target.value)} />
        </Field>
        <label className="flex cursor-pointer items-start gap-3 rounded-lg border border-line px-3 py-3 hover:bg-card-2">
          <input type="checkbox" className="mt-0.5 size-4 accent-[var(--accent)]" checked={important} onChange={(e) => setImportant(e.target.checked)} />
          <span className="flex flex-col gap-0.5 text-sm font-medium">
            {tr("إعلان مهم", "Important")}
            <span className="text-[13px] font-normal text-muted">{tr("يُثبَّت أعلى القائمة ويظهر في لوحة التحكم.", "Pinned at the top, and shown on the CEO dashboard.")}</span>
          </span>
        </label>
        {/* What is said of files that failed goes as soon as they have gone up, or are taken out. */}
        {media && <MediaFields draft={files} error={errors.media ?? (files.failed ? errors.unsent : undefined)} />}
        {polls && <PollFields draft={poll} onChange={setPoll} errors={errors} voters={edit?.poll?.voters} />}
        {formError && (
          <p role="alert" className="rounded-lg bg-danger-soft px-3 py-2 text-sm text-danger">
            {formError}
          </p>
        )}
        <button type="submit" hidden />
      </form>
    </Dialog>
  );
}
