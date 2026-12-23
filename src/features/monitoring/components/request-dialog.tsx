import { useState } from "react";
import { ApiError } from "@/shared/api";
import { useDraft } from "@/shared/lib/draft";
import { useFmt } from "@/shared/lib/i18n";
import { FilePicker, uploadFiles } from "@/features/attachments";
import { Button, Dialog, Field, Textarea, errorText, useToast } from "@/shared/ui";
import { monitoringApi } from "../api";
import { NOTE_LIMITS as L } from "../rules";
import type { MonitorNote } from "../types";

/** What she does with a request: send it on to the CEO, answer it herself, or send the CEO's answer to the person who asked. */
export type RequestMode = "forward" | "answer" | "return";

interface Written {
  text: string;
  files: File[];
}
const NOTHING: Written = { text: "", files: [] };

/**
 * The monitoring officer handles a request that reached her: send it on to the CEO (with an optional note the CEO
 * sees), or answer it herself (the person who asked sees her answer, and it does not go to the CEO). Once the CEO
 * answered a request she sent on, she sends that answer to the person who asked, with a word of her own if she wants
 * (19 December 2026). `keep`: what she wrote and did not send is there when she opens it again.
 */
export function RequestDialog({ note, mode, keep, onClose, onDone }: { note: MonitorNote | null; mode: RequestMode; keep?: boolean; onClose: () => void; onDone: (n: MonitorNote) => void }) {
  const { tr } = useFmt();
  const toast = useToast();
  // What is written, for each request and each button.
  const key = note ? `${note.id}-${mode}` : "";
  const [written, setWritten] = useDraft<Record<string, Written>>("request-answers", {});
  const { text, files } = written[key] ?? NOTHING;
  const write = (some: Partial<Written>) => setWritten((all) => ({ ...all, [key]: { ...(all[key] ?? NOTHING), ...some } }));
  const [error, setError] = useState<string>();
  const [busy, setBusy] = useState(false);
  const [forId, setForId] = useState("");
  // A new request (or the other button): no old error, and empty unless it is kept.
  if (key !== forId) {
    setForId(key);
    setError(undefined);
    if (!keep) setWritten({});
  }

  const forward = mode === "forward";
  const back = mode === "return";
  const go = async () => {
    if (!note) return;
    if (mode === "answer" && !text.trim()) return setError(tr("اكتب ردك.", "Write your answer."));
    setBusy(true);
    try {
      const saved = forward
        ? await monitoringApi.forwardRequest(note.id, text.trim() || undefined)
        : back
          ? await monitoringApi.returnAnswer(note.id, text.trim() || undefined)
          : await monitoringApi.answerRequest(note.id, text.trim());
      // Her files go with it to the CEO (the person who asked doesn't see them, like her note).
      const failed = forward ? await uploadFiles({ type: "note", id: note.id }, files) : [];
      if (failed.length) toast(tr(`لم يُرفع: ${failed.join("، ")}`, `Not uploaded: ${failed.join(", ")}`), "danger");
      toast(
        forward
          ? tr("أُرسل الطلب إلى المدير التنفيذي.", "The request was sent on to the CEO.")
          : back
            ? tr("أُرسل رد المدير التنفيذي إلى صاحب الطلب.", "The CEO's answer was sent to the person who asked.")
            : tr("أُرسل ردك إلى صاحب الطلب.", "Your answer was sent to the person who asked."),
      );
      write(NOTHING);
      onDone(saved);
      onClose();
    } catch (e) {
      if (e instanceof ApiError && e.errors) setError(e.errors.reply ?? e.errors.note);
      else toast(errorText(e, tr));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog
      open={!!note}
      kept={keep}
      onClose={onClose}
      title={
        forward
          ? tr("أرسل الطلب إلى المدير التنفيذي", "Send the request on to the CEO")
          : back
            ? tr("أرسل رد المدير التنفيذي إلى صاحب الطلب", "Send the CEO's answer to the person who asked")
            : tr("أجب عن الطلب بنفسك", "Answer the request yourself")
      }
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            {tr("إلغاء", "Cancel")}
          </Button>
          <Button onClick={go} disabled={busy}>
            {busy ? tr("جارٍ الإرسال…", "Sending…") : forward ? tr("أرسل إلى المدير التنفيذي", "Send to the CEO") : back ? tr("أرسل إلى صاحب الطلب", "Send to the person who asked") : tr("أرسل الرد", "Send the answer")}
          </Button>
        </>
      }
    >
      {note && (
        <form
          noValidate
          className="flex flex-col gap-4"
          onSubmit={(e) => {
            e.preventDefault();
            go();
          }}
        >
          <div className="rounded-lg bg-card-2 px-3 py-2 text-sm">
            <b dir="auto" className="block">
              {note.title}
            </b>
            <p dir="auto" className="mt-1 line-clamp-4 whitespace-pre-line text-muted">
              {note.body}
            </p>
          </div>
          {back && (
            <div className="rounded-lg border-s-4 border-accent bg-card-2 px-3 py-2 text-sm">
              <b className="text-xs font-medium text-accent-ink">{tr("رد المدير التنفيذي", "The CEO's answer")}</b>
              <p dir="auto" className="mt-1 whitespace-pre-line">
                {note.ceo_reply}
              </p>
            </div>
          )}
          <Field
            label={forward ? tr("ملاحظة للمدير التنفيذي (اختيارية)", "A note for the CEO (optional)") : back ? tr("كلمة منك معه (اختيارية)", "A word from you with it (optional)") : tr("ردك", "Your answer")}
            hint={
              forward
                ? tr("يراها المدير التنفيذي وحده، لا صاحب الطلب.", "Only the CEO sees it, not the person who asked.")
                : back
                  ? tr("يرى صاحب الطلب رد المدير التنفيذي كما هو، وكلمتك تحته.", "The person who asked sees the CEO's answer as it is, and your word under it.")
                  : tr("يصل إلى صاحب الطلب، ولا يذهب الطلب إلى المدير التنفيذي.", "It reaches the person who asked; the request does not go to the CEO.")
            }
            htmlFor="request-text"
            error={error}
          >
            <Textarea id="request-text" dir="auto" rows={4} maxLength={L.reply} value={text} invalid={!!error} onChange={(e) => write({ text: e.target.value })} />
          </Field>
          {forward && <FilePicker files={files} onChange={(next) => write({ files: next })} disabled={busy} />}
        </form>
      )}
    </Dialog>
  );
}
