import { Trash2 } from "lucide-react";
import { useState } from "react";
import type { Project } from "@/features/projects";
import { ApiError } from "@/shared/api";
import type { User } from "@/shared/api/types";
import { useFmt } from "@/shared/lib/i18n";
import { isWorld, useLook } from "@/shared/lib/look";
import { cn } from "@/shared/lib/utils";
import { Button, Dialog, Field, Input, Select, Textarea, errorText, useToast } from "@/shared/ui";
import { tasksApi } from "../api";
import { epicColor, leadsKept, leadsOf, leadsPatch, ONE_KEPT } from "../epics";
import { LIMITS } from "../rules";
import type { Epic } from "../types";

/**
 * Add a track (محور) to a project, or change one (`epic` given): its name, what it is about, its planet colour, the
 * person who answers for it and its days. Changing one also offers to remove it; its tasks then stay in the project,
 * in no track. Errors from the server show under their field.
 */
export function EpicForm({
  open,
  onClose,
  onSaved,
  project,
  users,
  epic,
  count,
}: {
  open: boolean;
  onClose: () => void;
  onSaved: (epic: Epic | null) => void;
  project: Project;
  users: User[];
  epic?: Epic;
  /** How many tracks the project has (a new one takes the next colour). */
  count: number;
}) {
  const { tr, lang } = useFmt();
  const toast = useToast();
  const [title, setTitle] = useState(epic?.title ?? "");
  const [description, setDescription] = useState(epic?.description ?? "");
  const [tone, setTone] = useState(epic?.tone ?? count % 6);
  // Only a theme has six colours to choose from; in the plain looks a track is black, whatever is chosen (Yasser, 29
  // December 2026: "only show them in themes"). One made there still takes the next colour, for who wears a theme.
  const colours = isWorld(useLook());
  // One person or two; whoever is left when the first is cleared becomes the first.
  const before = leadsOf(epic);
  const [leads, setLeads] = useState(before);
  const setLead = (at: number, id: number) => setLeads((now) => (at ? [now[0], id] : [id, now[1]]).filter((x) => !!x));
  const [start, setStart] = useState(epic?.start ?? "");
  const [due, setDue] = useState(epic?.due ?? "");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [confirm, setConfirm] = useState(false);
  // The people who may answer for it: the project's manager and members. Not a deleted account (TSK-1240), unless the
  // track is still theirs: the box then shows who has it now.
  const people = users.filter((u) => before.includes(u.id) || (!u.deleted_at && (u.id === project.pm_id || project.member_ids.includes(u.id))));

  const save = async () => {
    if (!title.trim()) {
      setErrors({ title: tr("اكتب اسم المحور.", "Enter the track's name.") });
      return;
    }
    setBusy(true);
    setErrors({});
    setFormError(null);
    try {
      const saved = epic
        ? await tasksApi.updateEpic(epic.id, { title, description, tone, ...leadsPatch(leads, epic), start: start || null, due: due || null })
        : await tasksApi.createEpic(project.id, {
            title,
            description,
            tone,
            ...(leads[0] && { owner_id: leads[0] }),
            ...(leads[1] && { co_owner_id: leads[1] }),
            ...(start ? { start } : {}),
            ...(due ? { due } : {}),
          });
      toast(epic ? tr("حُفظ المحور.", "Track saved.") : tr(`أُضيف المحور ${saved.code}.`, `Track ${saved.code} added.`));
      if (!leadsKept(saved, leads)) toast(tr(...ONE_KEPT), "info");
      onSaved(saved);
    } catch (e) {
      if (e instanceof ApiError && e.errors) setErrors(e.errors);
      else setFormError(errorText(e, tr));
    } finally {
      setBusy(false);
    }
  };

  const remove = async () => {
    if (!epic) return;
    setBusy(true);
    try {
      await tasksApi.deleteEpic(epic.id);
      toast(tr("حُذف المحور، وبقيت مهامه في المشروع.", "Track removed; its tasks stay in the project."));
      onSaved(null);
    } catch (e) {
      setFormError(errorText(e, tr));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog
      open={open}
      onClose={onClose}
      title={epic ? tr(`تعديل المحور ${epic.code}`, `Edit track ${epic.code}`) : tr("محور جديد", "New track")}
      footer={
        <>
          {epic &&
            (confirm ? (
              <Button onClick={remove} disabled={busy} className="me-auto bg-danger text-white hover:bg-danger/90">
                {tr("نعم، احذفه", "Yes, remove it")}
              </Button>
            ) : (
              <Button variant="ghost" onClick={() => setConfirm(true)} className="me-auto text-danger">
                <Trash2 size={14} aria-hidden="true" />
                {tr("احذف المحور", "Remove track")}
              </Button>
            ))}
          <Button variant="secondary" onClick={onClose}>
            {tr("إلغاء", "Cancel")}
          </Button>
          <Button onClick={save} disabled={busy}>
            {busy ? tr("جارٍ الحفظ…", "Saving…") : epic ? tr("احفظ", "Save") : tr("أضف المحور", "Add track")}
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
        {confirm && (
          <p role="alert" className="rounded-lg bg-danger/10 px-3 py-2 text-sm text-danger">
            {tr("سيُحذف المحور فقط، وتبقى مهامه في المشروع بلا محور.", "Only the track is removed; its tasks stay in the project, in no track.")}
          </p>
        )}
        <Field label={tr("اسم المحور", "Track name")} htmlFor="epic-title" error={errors.title}>
          <Input id="epic-title" value={title} maxLength={LIMITS.epicTitle} invalid={!!errors.title} onChange={(e) => setTitle(e.target.value)} placeholder={tr("مثلاً: الدفع والفواتير", "e.g. Payments and invoices")} />
        </Field>
        <Field label={tr("الوصف", "Description")} htmlFor="epic-desc" error={errors.description}>
          <Textarea id="epic-desc" rows={3} value={description} invalid={!!errors.description} onChange={(e) => setDescription(e.target.value)} />
        </Field>
        {colours && (
          <fieldset className="flex flex-col gap-2">
            <legend className="mb-1 text-sm font-medium">{tr("اللون", "Colour")}</legend>
            <div className="flex flex-wrap gap-2.5">
              {/* The theme's own six, as they are: each theme has others, so they have no names. */}
              {[0, 1, 2, 3, 4, 5].map((i) => (
                <label key={i} className={cn("ep-swatch", tone === i && "is-on")} style={{ "--ep": epicColor(i) } as React.CSSProperties}>
                  <input type="radio" name="epic-tone" className="sr-only" aria-label={tr(`اللون ${i + 1}`, `Colour ${i + 1}`)} checked={tone === i} onChange={() => setTone(i)} />
                </label>
              ))}
            </div>
          </fieldset>
        )}
        <div className="grid gap-4 sm:grid-cols-2">
          {/* The second one is asked for once there is a first. */}
          {(["owner_id", "co_owner_id"] as const).slice(0, leads.length ? 2 : 1).map((key, at) => (
            <Field key={key} label={at ? tr("مسؤول ثانٍ (اختياري)", "Second owner (optional)") : tr("المسؤول", "Owner")} htmlFor={at ? "epic-co-owner" : "epic-owner"} error={errors[key]}>
              <Select id={at ? "epic-co-owner" : "epic-owner"} value={leads[at] ?? ""} invalid={!!errors[key]} onChange={(e) => setLead(at, Number(e.target.value))}>
                <option value="">{at ? tr("لا أحد", "Nobody") : tr("بلا مسؤول", "No owner")}</option>
                {people
                  .filter((u) => u.id !== leads[at ? 0 : 1])
                  .map((u) => (
                    <option key={u.id} value={u.id}>
                      {lang === "en" && u.name_en ? u.name_en : u.name}
                    </option>
                  ))}
              </Select>
            </Field>
          ))}
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label={tr("تاريخ البدء", "Start date")} htmlFor="epic-start" error={errors.start}>
            <Input id="epic-start" type="date" value={start} invalid={!!errors.start} onChange={(e) => setStart(e.target.value)} />
          </Field>
          <Field label={tr("تاريخ الانتهاء", "End date")} htmlFor="epic-due" error={errors.due}>
            <Input id="epic-due" type="date" value={due} min={start || undefined} invalid={!!errors.due} onChange={(e) => setDue(e.target.value)} />
          </Field>
        </div>
        {formError && (
          <p role="alert" className="text-sm text-danger">
            {formError}
          </p>
        )}
        <button type="submit" hidden />
      </form>
    </Dialog>
  );
}
