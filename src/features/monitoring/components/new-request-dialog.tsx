import { useState } from "react";
import { FilePicker, uploadFiles } from "@/features/attachments";
import { ApiError } from "@/shared/api";
import { useDraft } from "@/shared/lib/draft";
import { useFmt } from "@/shared/lib/i18n";
import { useUser } from "@/shared/lib/session";
import { Button, Dialog, errorText, Field, Input, Textarea, useToast } from "@/shared/ui";
import { monitoringApi } from "../api";
import { NOTE_LIMITS as L } from "../rules";
import type { MonitorNote } from "../types";

/**
 * Write a request about anything. It reaches the monitoring officer first (her own go straight to the CEO). Mount it to
 * open it: it starts empty, or with what was written and not sent.
 */
export function NewRequestDialog({ onClose, onCreated }: { onClose: () => void; onCreated: (note: MonitorNote) => void }) {
  const { tr } = useFmt();
  const user = useUser();
  const toast = useToast();
  const [subject, setSubject] = useDraft("request/subject", "");
  const [title, setTitle] = useDraft("request/title", "");
  const [body, setBody] = useDraft("request/body", "");
  const [files, setFiles] = useDraft<File[]>("request/files", []);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const toMonitor = user.role !== "monitor";

  const send = async () => {
    const problems: Record<string, string> = {};
    if (!subject.trim()) problems.subject = tr("اكتب موضوع طلبك.", "Write what your request is about.");
    if (!title.trim()) problems.title = tr("اكتب عنواناً.", "Enter a title.");
    if (!body.trim()) problems.body = tr("اكتب طلبك.", "Write your request.");
    setErrors(problems);
    if (Object.keys(problems).length) return;
    setBusy(true);
    try {
      const note = await monitoringApi.create({ kind: "request", subject, title, body, about: { type: "general" }, send: true });
      const failed = await uploadFiles({ type: "note", id: note.id }, files);
      if (failed.length) toast(tr(`لم يُرفع: ${failed.join("، ")}`, `Not uploaded: ${failed.join(", ")}`), "danger");
      toast(note.triage === "pending" ? tr("أُرسل طلبك إلى مسؤول المتابعة.", "Your request was sent to the monitoring officer.") : tr("أُرسل طلبك إلى المدير التنفيذي.", "Your request was sent to the CEO."));
      setSubject("");
      setTitle("");
      setBody("");
      setFiles([]);
      onClose();
      onCreated(note);
    } catch (e) {
      if (e instanceof ApiError && e.errors) setErrors(e.errors);
      else toast(errorText(e, tr), "danger");
      setBusy(false);
    }
  };

  return (
    <Dialog
      open
      kept
      onClose={onClose}
      title={tr("طلب جديد", "New request")}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            {tr("إلغاء", "Cancel")}
          </Button>
          <Button onClick={send} disabled={busy}>
            {busy ? tr("جارٍ الإرسال…", "Sending…") : tr("أرسل الطلب", "Send the request")}
          </Button>
        </>
      }
    >
      <form
        noValidate
        className="flex flex-col gap-4"
        onSubmit={(e) => {
          e.preventDefault();
          void send();
        }}
      >
        <p className="text-sm text-muted">
          {toMonitor
            ? tr("يصل أولاً إلى مسؤول المتابعة: يجيبك بنفسه أو يرسله إلى المدير التنفيذي.", "It reaches the monitoring officer first: she answers you herself or sends it on to the CEO.")
            : tr("يصل طلبك مباشرة إلى المدير التنفيذي.", "Your request goes straight to the CEO.")}
        </p>
        <Field label={tr("الموضوع", "What it is about")} hint={tr("أي موضوع، بكلماتك.", "Anything, in your own words.")} htmlFor="new-request-subject" error={errors.subject}>
          <Input id="new-request-subject" dir="auto" maxLength={L.subject} value={subject} invalid={!!errors.subject} onChange={(e) => setSubject(e.target.value)} />
        </Field>
        <Field label={tr("العنوان", "Title")} htmlFor="new-request-title" error={errors.title}>
          <Input id="new-request-title" dir="auto" maxLength={L.title} value={title} invalid={!!errors.title} onChange={(e) => setTitle(e.target.value)} />
        </Field>
        <Field label={tr("الطلب", "Your request")} htmlFor="new-request-body" error={errors.body}>
          <Textarea id="new-request-body" dir="auto" rows={5} maxLength={L.body} value={body} invalid={!!errors.body} onChange={(e) => setBody(e.target.value)} />
        </Field>
        <FilePicker files={files} onChange={setFiles} disabled={busy} />
      </form>
    </Dialog>
  );
}
