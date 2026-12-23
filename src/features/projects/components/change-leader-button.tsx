import { UserRoundCog } from "lucide-react";
import { useState } from "react";
import { ApiError } from "@/shared/api";
import type { User } from "@/shared/api/types";
import { useFmt } from "@/shared/lib/i18n";
import { Button, Dialog, errorText, Field, Select, Textarea, useToast } from "@/shared/ui";
import { projectsApi } from "../api";
import { canChangeLeader, canManageProject, mayLeadNewProject, PROJECT_LIMITS as L } from "../rules";
import type { Project } from "../types";

/**
 * "Change the leader" (المسؤول): for the monitoring officer on a project she created, whenever she wants (the client,
 * 8 December 2026). She picks from the same people as when creating it: department managers, team leaders, the CEO.
 * Sends only { pm_id, note }. The old leader stays a member; the team is told, and the history keeps the reason.
 * Those who manage the project (its leader, the CEO) change it from its settings instead, so they don't see this.
 */
export function ChangeLeaderButton({ project, user, users, onDone, full }: { project: Project; user: User; users: User[]; onDone: () => void; /** Its words always show, also where there is little room (a window of the Nodes map). */ full?: boolean }) {
  const { tr } = useFmt();
  const [open, setOpen] = useState(false);
  if (!canChangeLeader(user) || canManageProject(user, project)) return null;

  return (
    <>
      <Button variant="secondary" pill onClick={() => setOpen(true)}>
        <UserRoundCog size={15} aria-hidden="true" />
        {/* On a phone only the icon shows; screen readers still hear the name. */}
        <span className={full ? undefined : "sr-only sm:not-sr-only"}>{tr("غيّر المسؤول", "Change the leader")}</span>
      </Button>
      {open && <LeaderDialog project={project} user={user} users={users} onClose={() => setOpen(false)} onSaved={onDone} />}
    </>
  );
}

function LeaderDialog({ project, user, users, onClose, onSaved }: { project: Project; user: User; users: User[]; onClose: () => void; onSaved: () => void }) {
  const { tr, lang } = useFmt();
  const toast = useToast();
  const [pm, setPm] = useState(String(project.pm_id));
  const [note, setNote] = useState("");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const nameOf = (u: User) => (lang === "en" && u.name_en ? u.name_en : u.name);
  // Whoever may run it, and the one running it now (so the list always shows the current choice).
  const people = users.filter((u) => u.id === project.pm_id || mayLeadNewProject(u, user));
  const groups = [
    { role: "ceo", label: tr("المدير التنفيذي", "The CEO") },
    { role: "pm", label: tr("مدراء الأقسام", "Department managers") },
    { role: "lead", label: tr("قادة الفرق", "Team leaders") },
  ];
  const other = people.filter((u) => !groups.some((g) => g.role === u.role));

  const save = async () => {
    if (Number(pm) === project.pm_id) return onClose();
    setBusy(true);
    setErrors({});
    try {
      await projectsApi.updateProject(project.id, { pm_id: Number(pm), note: note.trim() || undefined });
      toast(tr("تغيّر مسؤول المشروع.", "The project's leader changed."));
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
      title={tr("مسؤول المشروع", "The project's leader")}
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
      <div className="flex flex-col gap-4">
        <Field label={tr("المسؤول", "Leader")} htmlFor="leader-pm" error={errors.pm_id}>
          <Select id="leader-pm" value={pm} invalid={!!errors.pm_id} onChange={(e) => setPm(e.target.value)}>
            {groups.map((g) => {
              const list = people.filter((u) => u.role === g.role);
              return list.length ? (
                <optgroup key={g.role} label={g.label}>
                  {list.map((u) => (
                    <option key={u.id} value={u.id}>
                      {nameOf(u)}
                    </option>
                  ))}
                </optgroup>
              ) : null;
            })}
            {other.map((u) => (
              <option key={u.id} value={u.id}>
                {nameOf(u)}
              </option>
            ))}
          </Select>
        </Field>
        <Field label={tr("السبب (اختياري)", "Reason (optional)")} htmlFor="leader-note" error={errors.note}>
          <Textarea id="leader-note" maxLength={L.note} value={note} onChange={(e) => setNote(e.target.value)} className="min-h-20" />
        </Field>
        <p className="text-xs text-muted">
          {tr("يبقى المسؤول السابق عضواً في المشروع بمهامه، ويُبلَّغ الفريق بالتغيير ويُسجَّل في سجل المشروع مع السبب.", "The previous leader stays a member with their tasks; the team is told, and the project's history keeps the change with the reason.")}
        </p>
      </div>
      {errors.form && (
        <p role="alert" className="mt-3 rounded-lg bg-danger-soft px-3 py-2 text-sm text-danger">
          {errors.form}
        </p>
      )}
    </Dialog>
  );
}
