import { useState } from "react";
import { useFmt } from "@/shared/lib/i18n";
import { Button, Dialog, Field, Input } from "@/shared/ui";
import { projectsApi } from "../api";
import { useSave } from "../hooks/use-save";
import { PROJECT_LIMITS as L } from "../rules";
import type { Sprint, SprintInput } from "../types";
import { FormError } from "./form-error";

/**
 * One sprint in a small window: a new one, or the name and the days of `sprint`. An empty sprint can be removed here
 * too (the server says so when it still has tasks). The same fields as the "Sprints" part of the settings.
 */
export function SprintDialog({ projectId, sprint, onClose, onRemoved }: { projectId: number; sprint?: Sprint; onClose: () => void; onRemoved?: () => void }) {
  const { tr } = useFmt();
  const [v, setV] = useState<SprintInput>({ name: sprint?.name ?? "", start: sprint?.start ?? "", end: sprint?.end ?? "" });
  const { busy, errors, formError, save } = useSave();
  const set = (k: keyof SprintInput, value: string) => setV((o) => ({ ...o, [k]: value }));

  const submit = async () => {
    const ok = await save(() => (sprint ? projectsApi.updateSprint(sprint.id, v) : projectsApi.createSprint(projectId, v)), sprint ? tr("حُفظت الدورة.", "Sprint saved.") : tr("أُضيفت الدورة.", "Sprint added."));
    if (ok) onClose();
  };
  const remove = async () => {
    if (!sprint || !(await save(() => projectsApi.deleteSprint(sprint.id), tr("حُذفت الدورة.", "Sprint removed.")))) return;
    onClose();
    onRemoved?.();
  };

  return (
    <Dialog
      open
      onClose={onClose}
      title={sprint ? tr("تعديل الدورة", "Edit the sprint") : tr("دورة جديدة", "New sprint")}
      className="max-w-md"
      footer={
        <>
          {sprint && (
            <Button variant="ghost" className="me-auto text-danger" disabled={busy} onClick={remove}>
              {tr("احذفها", "Remove it")}
            </Button>
          )}
          <Button variant="secondary" onClick={onClose}>
            {tr("إلغاء", "Cancel")}
          </Button>
          <Button disabled={busy} onClick={submit}>
            {busy ? tr("جارٍ الحفظ…", "Saving…") : sprint ? tr("احفظ", "Save") : tr("أضف الدورة", "Add sprint")}
          </Button>
        </>
      }
    >
      <form
        noValidate
        className="flex flex-col gap-4"
        onSubmit={(e) => {
          e.preventDefault();
          if (!busy) void submit();
        }}
      >
        <Field label={tr("الاسم", "Name")} htmlFor="sd-name" error={errors.name}>
          <Input id="sd-name" dir="auto" maxLength={L.sprintName} value={v.name} invalid={!!errors.name} onChange={(e) => set("name", e.target.value)} />
        </Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label={tr("البداية", "Start")} htmlFor="sd-start" error={errors.start}>
            <Input id="sd-start" type="date" value={v.start} invalid={!!errors.start} onChange={(e) => set("start", e.target.value)} />
          </Field>
          <Field label={tr("النهاية", "End")} htmlFor="sd-end" error={errors.end}>
            <Input id="sd-end" type="date" min={v.start || undefined} value={v.end} invalid={!!errors.end} onChange={(e) => set("end", e.target.value)} />
          </Field>
        </div>
        <FormError text={formError} />
        {/* Enter saves. */}
        <button type="submit" hidden />
      </form>
    </Dialog>
  );
}
