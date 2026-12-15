import { PencilLine, Trash2 } from "lucide-react";
import { useState } from "react";
import { ApiError } from "@/shared/api";
import { useFmt } from "@/shared/lib/i18n";
import { useUser } from "@/shared/lib/session";
import { Button, Dialog, Field, Input, Textarea, errorText, useToast } from "@/shared/ui";
import { monitoringApi } from "../api";
import { canDeleteRequest, canEditRequest, NOTE_LIMITS as L } from "../rules";
import type { MonitorNote } from "../types";

/**
 * On a request the monitoring officer sent the CEO (Yasser, 15 December 2026): "Edit" (until the CEO answers it) and
 * "Delete" (it leaves the CEO's inbox too, after one more question). Nothing shows for anyone else.
 */
export function RequestActions({ note, onChanged, onDeleted }: { note: MonitorNote; onChanged: (n: MonitorNote) => void; onDeleted: (id: number) => void }) {
  const { tr } = useFmt();
  const user = useUser();
  const toast = useToast();
  const [editing, setEditing] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [subject, setSubject] = useState("");
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const mayEdit = canEditRequest(user, note);
  const mayDelete = canDeleteRequest(user, note);
  if (!mayEdit && !mayDelete) return null;

  const startEdit = () => {
    setSubject(note.subject ?? "");
    setTitle(note.title);
    setBody(note.body);
    setErrors({});
    setEditing(true);
  };

  const save = async () => {
    const problems: Record<string, string> = {};
    if (!subject.trim()) problems.subject = tr("اكتب موضوع طلبك.", "Write what your request is about.");
    if (!title.trim()) problems.title = tr("اكتب عنواناً.", "Enter a title.");
    if (!body.trim()) problems.body = tr("اكتب طلبك.", "Write your request.");
    if (Object.keys(problems).length) return setErrors(problems);
    setBusy(true);
    try {
      onChanged(await monitoringApi.editRequest(note.id, { subject, title, body }));
      setEditing(false);
      toast(tr("حُفظ التعديل، ويرى المدير التنفيذي أن الطلب عُدّل.", "Saved. The CEO sees that the request was changed."));
    } catch (e) {
      if (e instanceof ApiError && e.errors) setErrors(e.errors);
      else toast(errorText(e, tr), "danger");
    } finally {
      setBusy(false);
    }
  };

  const remove = async () => {
    setBusy(true);
    try {
      await monitoringApi.remove(note.id);
      setDeleting(false);
      onDeleted(note.id);
      toast(tr("حُذف الطلب.", "The request was deleted."));
    } catch (e) {
      toast(errorText(e, tr), "danger");
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      {mayEdit && (
        <Button variant="secondary" size="sm" onClick={startEdit} className="relative z-10">
          <PencilLine size={14} aria-hidden="true" />
          {tr("عدّل", "Edit")}
        </Button>
      )}
      {mayDelete && (
        <Button variant="ghost" size="sm" onClick={() => setDeleting(true)} className="relative z-10 text-danger hover:bg-danger/10">
          <Trash2 size={14} aria-hidden="true" />
          {tr("احذف", "Delete")}
        </Button>
      )}

      <Dialog
        open={editing}
        onClose={() => setEditing(false)}
        title={tr("تعديل الطلب", "Edit the request")}
        footer={
          <>
            <Button variant="secondary" onClick={() => setEditing(false)}>
              {tr("إلغاء", "Cancel")}
            </Button>
            <Button onClick={save} disabled={busy}>
              {busy ? tr("جارٍ الحفظ…", "Saving…") : tr("احفظ", "Save")}
            </Button>
          </>
        }
      >
        <form
          noValidate
          className="flex flex-col gap-4"
          onSubmit={(e) => {
            e.preventDefault();
            save();
          }}
        >
          <p className="rounded-lg bg-card-2 px-3 py-2 text-xs text-muted">{tr("يرى المدير التنفيذي النص الجديد مع علامة «عُدّل».", "The CEO sees the new text, marked as edited.")}</p>
          <Field label={tr("الموضوع", "What it is about")} htmlFor="edit-request-subject" error={errors.subject}>
            <Input id="edit-request-subject" dir="auto" maxLength={L.subject} value={subject} invalid={!!errors.subject} onChange={(e) => setSubject(e.target.value)} />
          </Field>
          <Field label={tr("العنوان", "Title")} htmlFor="edit-request-title" error={errors.title}>
            <Input id="edit-request-title" dir="auto" maxLength={L.title} value={title} invalid={!!errors.title} onChange={(e) => setTitle(e.target.value)} />
          </Field>
          <Field label={tr("الطلب", "Your request")} htmlFor="edit-request-body" error={errors.body}>
            <Textarea id="edit-request-body" dir="auto" rows={5} maxLength={L.body} value={body} invalid={!!errors.body} onChange={(e) => setBody(e.target.value)} />
          </Field>
        </form>
      </Dialog>

      <Dialog
        open={deleting}
        onClose={() => setDeleting(false)}
        title={tr("حذف الطلب؟", "Delete the request?")}
        footer={
          <>
            <Button variant="secondary" onClick={() => setDeleting(false)}>
              {tr("إلغاء", "Cancel")}
            </Button>
            <Button onClick={remove} disabled={busy} className="bg-danger text-white hover:bg-danger/90">
              {busy ? tr("جارٍ الحذف…", "Deleting…") : tr("احذف الطلب", "Delete the request")}
            </Button>
          </>
        }
      >
        <p className="text-sm leading-relaxed">
          {tr(`سيُحذف «${note.title}» من طلباتك ومن صندوق المدير التنفيذي، مع ردّه والتعليقات عليه. لا يمكن التراجع عن ذلك.`, `"${note.title}" will be deleted from your requests and from the CEO's inbox, with any answer and comments. This can't be undone.`)}
        </p>
      </Dialog>
    </>
  );
}
