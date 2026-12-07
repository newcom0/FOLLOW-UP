import { RotateCcw } from "lucide-react";
import { useState } from "react";
import type { User } from "@/shared/api/types";
import { useFmt } from "@/shared/lib/i18n";
import { Button, Dialog, errorText, Field, Textarea, useToast } from "@/shared/ui";
import { projectsApi } from "../api";
import { canReopenProject, PROJECT_LIMITS as L } from "../rules";
import type { Project } from "../types";

/**
 * "Open the project again": a completed project goes back to "active", back in the lists of projects at work, and its
 * board works as before (the client, 7 December 2026: "make the monitor can un-complete a completed project"). For the
 * CEO, the monitoring officer and whoever runs it, with an optional reason that goes in its history. Asks first.
 */
export function ReopenProjectButton({ project, user, onDone }: { project: Project; user: User; onDone: () => void }) {
  const { tr } = useFmt();
  const toast = useToast();
  const [open, setOpen] = useState(false);
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  if (!canReopenProject(user, project)) return null;

  const reopen = async () => {
    setBusy(true);
    setError(undefined);
    try {
      await projectsApi.reopenProject(project.id, note.trim() || undefined);
      setOpen(false);
      toast(tr("عاد المشروع إلى العمل.", "The project is back at work."));
      onDone();
    } catch (e) {
      setError(errorText(e, tr));
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <Button variant="secondary" pill onClick={() => setOpen(true)}>
        <RotateCcw size={15} aria-hidden="true" />
        {tr("أعد فتح المشروع", "Open it again")}
      </Button>
      <Dialog
        open={open}
        onClose={() => setOpen(false)}
        title={tr("إعادة فتح المشروع", "Open the project again")}
        footer={
          <>
            <Button variant="ghost" onClick={() => setOpen(false)}>
              {tr("إلغاء", "Cancel")}
            </Button>
            <Button disabled={busy} onClick={reopen}>
              {busy ? tr("جارٍ الفتح…", "Opening…") : tr("أعد فتحه", "Open it")}
            </Button>
          </>
        }
      >
        <div className="flex flex-col gap-3">
          <p className="text-sm leading-relaxed text-muted">
            {tr(
              `ستعود حالة «${project.name}» إلى «نشط»، ويرجع إلى قائمة المشاريع قيد العمل ويعمل الفريق على مهامه كالمعتاد. يُسجَّل ذلك في سجل المشروع، وتبقى ملفات الإغلاق وملاحظاته محفوظة.`,
              `"${project.name_en || project.name}" goes back to "active": it is back in the list of projects at work and the team works on its tasks as usual. This goes in its history; the closing files and notes are kept.`,
            )}
          </p>
          <Field label={tr("السبب (اختياري)", "Reason (optional)")} htmlFor="reopen-note" error={error}>
            <Textarea id="reopen-note" maxLength={L.note} value={note} onChange={(e) => setNote(e.target.value)} className="min-h-20" />
          </Field>
        </div>
      </Dialog>
    </>
  );
}
