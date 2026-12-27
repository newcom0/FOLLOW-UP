import { useState } from "react";
import { useFmt } from "@/shared/lib/i18n";
import { Button, Dialog, errorText, Field, Textarea, useToast } from "@/shared/ui";
import { projectsApi } from "../api";
import { PROJECT_LIMITS as L } from "../rules";
import type { Project } from "../types";

/** Asks before a project ends: from its "End the project" button, and when its circle is let go on "Completed projects". */
export function EndProjectDialog({ project, open, onClose, onDone }: { project: Pick<Project, "id" | "name" | "name_en">; open: boolean; onClose: () => void; onDone: () => void }) {
  const { tr } = useFmt();
  const toast = useToast();
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();

  const end = async () => {
    setBusy(true);
    setError(undefined);
    try {
      await projectsApi.endProject(project.id, note.trim() || undefined);
      toast(tr("انتهى المشروع.", "The project has ended."));
      onDone();
    } catch (e) {
      setError(errorText(e, tr));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog
      open={open}
      onClose={onClose}
      title={tr("إنهاء المشروع", "End the project")}
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            {tr("إلغاء", "Cancel")}
          </Button>
          <Button disabled={busy} onClick={end}>
            {busy ? tr("جارٍ الإنهاء…", "Ending…") : tr("أنهِ المشروع", "End it")}
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-3">
        <p className="text-sm leading-relaxed text-muted">
          {tr(
            `ستصبح حالة «${project.name}» «مكتمل»، ويُسجَّل ذلك في سجل المشروع. تبقى مهامه وملفاته كما هي، ويمكن إعادة فتحه لاحقاً.`,
            `"${project.name_en || project.name}" will be marked as done, and this goes in its history. Its tasks and files stay as they are, and it can be opened again later.`,
          )}
        </p>
        <Field label={tr("السبب (اختياري)", "Reason (optional)")} htmlFor="end-note" error={error}>
          <Textarea id="end-note" maxLength={L.note} value={note} onChange={(e) => setNote(e.target.value)} className="min-h-20" />
        </Field>
      </div>
    </Dialog>
  );
}
