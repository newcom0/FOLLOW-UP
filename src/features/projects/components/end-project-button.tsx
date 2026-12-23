import { Flag } from "lucide-react";
import { useState } from "react";
import type { User } from "@/shared/api/types";
import { useFmt } from "@/shared/lib/i18n";
import { Button, Dialog, errorText, Field, Textarea, useToast } from "@/shared/ui";
import { projectsApi } from "../api";
import { canEndProject, PROJECT_LIMITS as L } from "../rules";
import type { Project } from "../types";

/**
 * "End the project": its state becomes "done", with an optional reason that goes in its history. For the CEO, the
 * monitoring officer (the client, 29 November 2026: "she can end the projects when she wants") and whoever runs it.
 * Shown only while the project hasn't ended. Asks first: the same people can open it again from its page (ReopenProjectButton).
 */
export function EndProjectButton({ project, user, onDone, full }: { project: Project; user: User; onDone: () => void; /** Its words always show, also where there is little room (a window of the Nodes map). */ full?: boolean }) {
  const { tr } = useFmt();
  const toast = useToast();
  const [open, setOpen] = useState(false);
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  if (project.state === "done" || !canEndProject(user, project)) return null;

  const end = async () => {
    setBusy(true);
    setError(undefined);
    try {
      await projectsApi.endProject(project.id, note.trim() || undefined);
      setOpen(false);
      toast(tr("انتهى المشروع.", "The project has ended."));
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
        <Flag size={15} aria-hidden="true" />
        {/* On a phone only the icon shows; screen readers still hear the name. */}
        <span className={full ? undefined : "sr-only sm:not-sr-only"}>{tr("إنهاء المشروع", "End the project")}</span>
      </Button>
      <Dialog
        open={open}
        onClose={() => setOpen(false)}
        title={tr("إنهاء المشروع", "End the project")}
        footer={
          <>
            <Button variant="ghost" onClick={() => setOpen(false)}>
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
    </>
  );
}
