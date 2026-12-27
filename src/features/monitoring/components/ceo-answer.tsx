import { Check, RotateCcw } from "lucide-react";
import { useState } from "react";
import { useDraft } from "@/shared/lib/draft";
import { useFmt } from "@/shared/lib/i18n";
import { Button, errorText, Field, Textarea, useToast, WindowFoot } from "@/shared/ui";
import { monitoringApi } from "../api";
import { answerGoesThroughMonitor, NOTE_LIMITS as L } from "../rules";
import type { MonitorNote, NoteAnswer } from "../types";

/** The CEO answers what reached her, and marks it done (with her answer, when she wrote one) or opens it again. What she wrote stays until it is sent. */
export function CeoAnswer({ note, onDone }: { note: MonitorNote; /** Marked done: it left what waits for her. */ onDone: () => void }) {
  const { tr } = useFmt();
  const toast = useToast();
  const [text, setText] = useDraft(`ceo-answer/${note.id}`, "");
  const [busy, setBusy] = useState(false);
  const done = note.ceo_state === "done";
  const reply = text.trim();

  const save = async (answer: NoteAnswer, said: string, then?: () => void) => {
    setBusy(true);
    try {
      await monitoringApi.answer(note.id, answer);
      if (answer.reply) setText("");
      toast(said);
      then?.();
    } catch (e) {
      toast(errorText(e, tr), "danger");
    } finally {
      setBusy(false);
    }
  };

  return (
    <form
      id={`answer-form-${note.id}`}
      noValidate
      className="flex flex-col gap-3 border-t border-line pt-4 print:hidden"
      onSubmit={(e) => {
        e.preventDefault();
        if (reply) void save({ state: done ? "done" : "seen", reply }, tr("أُرسل الرد.", "Your answer was sent."));
      }}
    >
      <Field
        label={note.ceo_reply ? tr("رد آخر", "Another answer") : tr("ردك", "Your answer")}
        htmlFor={`answer-${note.id}`}
        hint={answerGoesThroughMonitor(note) ? tr("يصل ردك إلى مسؤول المتابعة، وهو يرسله إلى صاحب الطلب.", "Your answer goes to the monitoring officer, who sends it to the person who asked.") : undefined}
      >
        <Textarea id={`answer-${note.id}`} dir="auto" rows={3} maxLength={L.reply} value={text} onChange={(e) => setText(e.target.value)} />
      </Field>
      <WindowFoot>
        <Button type="submit" form={`answer-form-${note.id}`} disabled={busy || !reply}>
          {tr("أرسل الرد", "Send answer")}
        </Button>
        {done ? (
          <Button type="button" variant="secondary" disabled={busy} onClick={() => save({ state: "seen", reopen: true }, tr("أُعيد فتحها: هي الآن مع ما ينتظرك.", "Opened again: it is back with what waits for you."))}>
            <RotateCcw size={15} aria-hidden="true" />
            {tr("افتحها من جديد", "Open again")}
          </Button>
        ) : (
          <Button type="button" variant="secondary" disabled={busy} onClick={() => save({ state: "done", reply: reply || undefined }, tr("انتقلت إلى «المنجزة»، وتجدها هناك متى أردت.", 'Moved to "Done": find it there whenever you want.'), onDone)}>
            <Check size={15} aria-hidden="true" />
            {reply ? tr("أرسل الرد وأنجزها", "Send and mark done") : tr("تمّ الإنجاز", "Mark done")}
          </Button>
        )}
      </WindowFoot>
    </form>
  );
}
