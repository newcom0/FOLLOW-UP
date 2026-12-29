import { PencilLine } from "lucide-react";
import { useState } from "react";
import { ApiError } from "@/shared/api";
import type { User } from "@/shared/api/types";
import { useFmt } from "@/shared/lib/i18n";
import { Button, Dialog, errorText, Field, Input, useToast } from "@/shared/ui";
import { projectsApi } from "../api";
import { canManageProject, canRenameProject, PROJECT_LIMITS as L } from "../rules";
import type { Project } from "../types";

/**
 * "Change the name": the project's name in Arabic and English, and nothing else (the client, 7 December 2026: "make
 * the monitor can change the name of the project when she wants"). Sends only { name, name_en }. Shown on the project's
 * board to those who may rename it but don't have its settings (the monitoring officer); the others rename it there.
 */
export function RenameProjectButton({ project, user, onDone, full }: { project: Project; user: User; onDone: () => void; /** Its words always show, also where there is little room (a window of the Nodes map). */ full?: boolean }) {
  const { tr } = useFmt();
  const [open, setOpen] = useState(false);
  if (!canRenameProject(user, project) || canManageProject(user, project)) return null;

  return (
    <>
      <Button variant="secondary" pill onClick={() => setOpen(true)}>
        <PencilLine size={15} aria-hidden="true" />
        {/* On a phone only the icon shows; screen readers still hear the name. */}
        <span className={full ? undefined : "sr-only sm:not-sr-only"}>{tr("غيّر الاسم", "Rename")}</span>
      </Button>
      {open && <RenameDialog project={project} onClose={() => setOpen(false)} onSaved={onDone} />}
    </>
  );
}

function RenameDialog({ project, onClose, onSaved }: { project: Project; onClose: () => void; onSaved: () => void }) {
  const { tr } = useFmt();
  const toast = useToast();
  const [v, setV] = useState({ name: project.name, name_en: project.name_en ?? "" });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);

  const save = async () => {
    if (!v.name.trim()) return setErrors({ name: tr("اكتب اسم المشروع.", "Enter the project's name.") });
    setBusy(true);
    setErrors({});
    try {
      await projectsApi.updateProject(project.id, { name: v.name, name_en: v.name_en });
      toast(tr("تغيّر اسم المشروع.", "The project's name changed."));
      onSaved();
      onClose();
    } catch (e) {
      if (e instanceof ApiError && e.errors) setErrors(e.errors);
      else setErrors({ form: errorText(e, tr) });
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog
      open
      onClose={onClose}
      title={tr("اسم المشروع", "The project's name")}
      className="max-w-md"
      footer={
        <>
          <Button variant="secondary" disabled={busy} onClick={onClose}>
            {tr("إلغاء", "Cancel")}
          </Button>
          <Button disabled={busy} onClick={() => void save()}>
            {tr("احفظ", "Save")}
          </Button>
        </>
      }
    >
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void save();
        }}
        className="flex flex-col gap-4"
      >
        <Field label={tr("الاسم", "Name")} htmlFor="rp-name" error={errors.name}>
          <Input id="rp-name" dir="auto" maxLength={L.name} value={v.name} invalid={!!errors.name} onChange={(e) => setV({ ...v, name: e.target.value })} />
        </Field>
        <Field label={tr("الاسم بالإنجليزية (اختياري)", "Name in English (optional)")} htmlFor="rp-name-en" error={errors.name_en}>
          <Input id="rp-name-en" dir="ltr" maxLength={L.name} value={v.name_en} onChange={(e) => setV({ ...v, name_en: e.target.value })} />
        </Field>
        <p className="text-xs text-muted">{tr("يتغيّر الاسم في كل مكان في المنصة، ويُسجَّل في سجل المشروع. كل ما عدا الاسم يبقى كما هو.", "The name changes everywhere on the platform and the project's history records it. Everything else stays as it is.")}</p>
        <button type="submit" hidden />
      </form>
      {errors.form && (
        <p role="alert" className="mt-3 rounded-lg bg-danger-soft px-3 py-2 text-sm text-danger">
          {errors.form}
        </p>
      )}
    </Dialog>
  );
}
