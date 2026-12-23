import { UserPlus } from "lucide-react";
import { takesWork } from "@/shared/lib/access";
import { useState } from "react";
import { Button, Dialog, Field, Input, OptionalDateField, PeoplePicker, PRIORITY, Select, Textarea, errorText, useToast } from "@/shared/ui";
import { FilePicker, MAX_TASK_FILES, uploadFiles } from "@/features/attachments";
import { isClosed, type Project, type Sprint } from "@/features/projects";
import { ApiError } from "@/shared/api";
import type { Priority, User } from "@/shared/api/types";
import { useFmt } from "@/shared/lib/i18n";
import { useUser } from "@/shared/lib/session";
import { tasksApi } from "../api";
import { canBringIntoProject, canManageEpics, cleanHelpers, defaultStart, LIMITS } from "../rules";
import { HelperFaces } from "./helper-faces";
import type { Epic, Task, TaskPatch } from "../types";
import { today } from "@/shared/lib/utils";

interface Values {
  title: string;
  description: string;
  assignee_id: string;
  helper_ids: number[];
  priority: Priority;
  start: string;
  /** The tick box next to the due day (the client, 14 December 2026): off = the task has no due day. */
  has_due: boolean;
  due: string;
  due_note: string;
  sprint_id: string;
  phase_id: string;
  /** A track's id, "" for none, or NEW_TRACK to make one with the task (named in new_epic). */
  epic_id: string;
  new_epic: string;
  status: string;
}

/** The track choice that makes a new track with the task. */
const NEW_TRACK = "new";

const fromTask = (t: Task | undefined, project: Project, sprint?: Sprint, epicId?: number): Values => ({
  title: t?.title ?? "",
  description: t?.description ?? "",
  assignee_id: t?.assignee_id ? String(t.assignee_id) : "",
  helper_ids: t?.helper_ids ?? [],
  priority: t?.priority ?? "medium",
  // A new task starts today (the client, 14 December 2026); the person may choose another day.
  start: t ? (t.start ?? "") : defaultStart(),
  has_due: !!t?.due,
  due: t?.due ?? "",
  due_note: "",
  sprint_id: t ? (t.sprint_id ? String(t.sprint_id) : "") : sprint ? String(sprint.id) : "",
  phase_id: t?.phase_id ? String(t.phase_id) : "",
  epic_id: t ? (t.epic_id ? String(t.epic_id) : "") : epicId ? String(epicId) : "",
  new_epic: "",
  status: t?.status ?? project.statuses[0].key,
});

/**
 * Add a task, or edit one (`task` given). Errors from the server show under their field.
 * Changing the due day of an existing task asks for an optional reason (it goes into the history).
 */
export function TaskForm({
  open,
  onClose,
  onSaved,
  project,
  members,
  sprints,
  task,
  title: startTitle,
  epics,
  epicId,
  assigneeId,
}: {
  open: boolean;
  onClose: () => void;
  onSaved: (task: Task) => void;
  project: Project;
  /** Everyone (the form shows the project's members first, then the others, who join the project if chosen). */
  members: User[];
  sprints: Sprint[];
  task?: Task;
  /** A new task's title, already typed (the board's quick add). */
  title?: string;
  /** The project's tracks (محاور), for the "Track" field; left out where tracks are not loaded. */
  epics?: Epic[];
  /** A new task's track, already chosen (added from inside a track). */
  epicId?: number;
  /** Whose new task it is, already chosen (a task added from "My tasks" is mine). */
  assigneeId?: number;
}) {
  const { tr, lang } = useFmt();
  const toast = useToast();
  const day = today();
  // A new task goes into the open sprint running today, if there is one.
  const current = sprints.find((s) => !isClosed(s) && s.start <= day && day <= s.end);
  // Only open sprints take tasks. A task in an ended sprint stays there (the field is then shown but locked).
  const inClosed = sprints.find((s) => s.id === task?.sprint_id && isClosed(s));
  const sprintChoices = inClosed ? [inClosed] : sprints.filter((s) => !isClosed(s));
  const begin = () => ({ ...fromTask(task, project, current, epicId), ...(!task && startTitle ? { title: startTitle } : {}), ...(!task && assigneeId ? { assignee_id: String(assigneeId) } : {}) });
  const [v, setV] = useState<Values>(begin);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string>();
  const [busy, setBusy] = useState(false);
  // Files to attach (TSK-1060): chosen or dropped on the form, uploaded once the task is saved.
  const [files, setFiles] = useState<File[]>([]);
  // Who can be given the task: anyone active except the system admin. The project's members come first. A member who
  // is not a manager (an employee adding a task) chooses only from the people already in the project.
  const isIn = (u: User) => u.id === project.pm_id || project.member_ids.includes(u.id);
  const me = useUser();
  // Managers of the project may make a new track from here.
  const mayTrack = !!me && canManageEpics(me, project);
  const people = members.filter((u) => u.active && takesWork(u) && (canBringIntoProject(me, project) || isIn(u)));
  const inProject = people.filter(isIn);
  const others = people.filter((u) => !isIn(u));
  const set = <K extends keyof Values>(k: K, value: Values[K]) => setV((old) => ({ ...old, [k]: value }));
  // The participants (the client, 7 December 2026): anyone who may be the main person, except the main person. The
  // list opens on a press (or already open when the task has some), so a simple task stays a short form.
  const [helpersOpen, setHelpersOpen] = useState(() => !!task?.helper_ids?.length);
  const helperChoices = people.filter((u) => String(u.id) !== v.assignee_id);
  const helperPeople = v.helper_ids.flatMap((id) => people.find((u) => u.id === id) ?? []);
  const joins = [v.assignee_id, ...v.helper_ids.map(String)].some((id) => !!id && others.some((u) => String(u.id) === id));
  const setAssignee = (id: string) => setV((old) => ({ ...old, assignee_id: id, helper_ids: cleanHelpers(old.helper_ids, id ? Number(id) : undefined) }));
  // What is saved as the due day: none while the box is unticked.
  const dueDay = v.has_due ? v.due : "";
  const dueChanged = !!task && dueDay !== (task.due ?? "");

  // Each time the window opens, it starts from the task (or empty), not from what was typed last time.
  const [wasOpen, setWasOpen] = useState(open);
  if (open !== wasOpen) {
    setWasOpen(open);
    if (open) {
      setV(begin());
      setHelpersOpen(!!task?.helper_ids?.length);
      setErrors({});
      setFormError(undefined);
      setFiles([]);
    }
  }

  const save = async () => {
    const title = v.title.trim();
    const missing: Record<string, string> = {};
    if (!title) missing.title = tr("اكتب عنوان المهمة.", "Enter the task's title.");
    // Every new task has a start day, and a task that has one keeps it (it can change, not be emptied).
    if (!v.start && (!task || task.start)) missing.start = tr("اختر تاريخ البدء.", "Choose the start date.");
    if (v.has_due && !v.due) missing.due = tr("اختر موعد التسليم، أو أزل العلامة.", "Choose the due date, or untick it.");
    if (Object.keys(missing).length) {
      setErrors(missing);
      return;
    }
    setBusy(true);
    setErrors({});
    setFormError(undefined);
    try {
      // A new track chosen here is made first (Yasser, 19 December 2026), then the task goes into it.
      let epicChoice = v.epic_id;
      if (epicChoice === NEW_TRACK) {
        try {
          const made = await tasksApi.createEpic(project.id, { title: v.new_epic.trim(), tone: (epics?.length ?? 0) % 6 });
          epicChoice = String(made.id);
          set("epic_id", epicChoice);
          toast(tr(`أُضيف المحور ${made.code}.`, `Track ${made.code} added.`));
        } catch (e) {
          if (e instanceof ApiError && e.errors?.title) {
            setErrors({ new_epic: e.errors.title });
            return;
          }
          throw e;
        }
      }
      let saved: Task;
      if (task) {
        const patch: TaskPatch = {
          title,
          description: v.description,
          assignee_id: v.assignee_id ? Number(v.assignee_id) : null,
          helper_ids: v.helper_ids,
          priority: v.priority,
          start: v.start,
          due: dueDay,
          due_note: dueChanged ? v.due_note : undefined,
          // "" = out of its sprint (back to the backlog); a task in an ended sprint isn't sent (it can't move).
          sprint_id: inClosed || !project.uses_sprints ? undefined : v.sprint_id ? Number(v.sprint_id) : null,
          phase_id: project.phases.length ? (v.phase_id ? Number(v.phase_id) : null) : undefined,
          epic_id: epics ? (epicChoice ? Number(epicChoice) : null) : undefined,
        };
        saved = await tasksApi.updateTask(task.id, patch);
      } else {
        saved = await tasksApi.createTask(project.id, {
          title,
          description: v.description,
          assignee_id: v.assignee_id ? Number(v.assignee_id) : undefined,
          ...(v.helper_ids.length ? { helper_ids: v.helper_ids } : {}),
          priority: v.priority,
          start: v.start || undefined,
          due: dueDay || undefined,
          sprint_id: v.sprint_id ? Number(v.sprint_id) : undefined,
          phase_id: v.phase_id ? Number(v.phase_id) : undefined,
          ...(epicChoice ? { epic_id: Number(epicChoice) } : {}),
          status: v.status,
        });
      }
      // The task exists now: its files go up one by one. One that fails doesn't undo the task; the person is told.
      const failed = files.length ? await uploadFiles({ type: "task", id: saved.id }, files) : [];
      toast(task ? tr("حُفظت التعديلات.", "Changes saved.") : tr(`أُضيفت المهمة ${saved.code}.`, `Task ${saved.code} added.`));
      if (failed.length) toast(tr(`لم يُرفع: ${failed.join("، ")}. أرفقه من المهمة نفسها.`, `Not uploaded: ${failed.join(", ")}. Attach it from the task itself.`), "danger");
      // A server that doesn't keep participants yet gives the task back without them: say so, rather than lose them quietly.
      if (v.helper_ids.length && !saved.helper_ids?.length) {
        toast(tr("لم يحفظ الخادم المشاركين بعد: سيُحفظون حين يدعمهم.", "The server doesn't keep participants yet: they'll be saved once it does."), "info");
      }
      onSaved(saved);
    } catch (e) {
      if (e instanceof ApiError && e.errors) setErrors(e.errors);
      else setFormError(errorText(e, tr));
    } finally {
      setBusy(false);
    }
  };

  // Statuses a new task may start in: not blocked (needs a reason) and not done (needs approval).
  const startStatuses = project.statuses.filter((s) => s.tone !== "blocked" && s.tone !== "done" && s.tone !== "cancelled");

  return (
    <Dialog
      open={open}
      onClose={onClose}
      title={task ? tr(`تعديل ${task.code}`, `Edit ${task.code}`) : tr("مهمة جديدة", "New task")}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            {tr("إلغاء", "Cancel")}
          </Button>
          <Button onClick={save} disabled={busy}>
            {busy ? tr("جارٍ الحفظ…", "Saving…") : task ? tr("احفظ", "Save") : tr("أضف المهمة", "Add task")}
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
        <Field label={tr("العنوان", "Title")} htmlFor="task-title" error={errors.title}>
          {/* eslint-disable-next-line jsx-a11y/no-autofocus -- a dialog moves focus into itself when it opens (WAI-ARIA dialog pattern) */}
          <Input id="task-title" autoFocus maxLength={LIMITS.title} value={v.title} invalid={!!errors.title} onChange={(e) => set("title", e.target.value)} />
        </Field>

        <Field label={tr("الوصف والمطلوب", "Description")} htmlFor="task-description" error={errors.description}>
          <Textarea
            id="task-description"
            maxLength={LIMITS.description}
            value={v.description}
            invalid={!!errors.description}
            onChange={(e) => set("description", e.target.value)}
          />
        </Field>

        {/* The picker has its own label (its button); this heading names the group. */}
        <div role="group" aria-labelledby="task-files-title" className="flex flex-col gap-1.5">
          <p id="task-files-title" className="text-sm font-medium">
            {task ? tr("ملفات تُضاف إلى المهمة", "Files to add to the task") : tr("المرفقات", "Attachments")}
          </p>
          <FilePicker files={files} onChange={setFiles} disabled={busy} max={MAX_TASK_FILES} />
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Field
            label={tr("المسؤول عنها", "Assignee")}
            htmlFor="task-assignee"
            error={errors.assignee_id}
            hint={joins ? tr("سيُضاف إلى أعضاء المشروع ويُبلَّغ.", "They will join the project and be told.") : undefined}
          >
            <Select id="task-assignee" value={v.assignee_id} invalid={!!errors.assignee_id} onChange={(e) => setAssignee(e.target.value)}>
              <option value="">{tr("غير مُسندة", "Unassigned")}</option>
              <optgroup label={tr("أعضاء المشروع", "The project's members")}>
                {inProject.map((m) => (
                  <option key={m.id} value={m.id}>
                    {lang === "en" && m.name_en ? m.name_en : m.name}
                  </option>
                ))}
              </optgroup>
              {others.length > 0 && (
                <optgroup label={tr("آخرون (يُضافون إلى المشروع)", "Others (they join the project)")}>
                  {others.map((m) => (
                    <option key={m.id} value={m.id}>
                      {lang === "en" && m.name_en ? m.name_en : m.name}
                    </option>
                  ))}
                </optgroup>
              )}
            </Select>
          </Field>

          <Field label={tr("الأولوية", "Priority")} htmlFor="task-priority">
            <Select id="task-priority" value={v.priority} onChange={(e) => set("priority", e.target.value as Priority)}>
              {(Object.keys(PRIORITY) as Priority[]).map((p) => (
                <option key={p} value={p}>
                  {tr(PRIORITY[p].ar, PRIORITY[p].en)}
                </option>
              ))}
            </Select>
          </Field>

          <div className="flex flex-col gap-2 sm:col-span-2">
            {helpersOpen ? (
              <>
                <PeoplePicker
                  people={helperChoices}
                  value={v.helper_ids}
                  onChange={(ids) => set("helper_ids", ids)}
                  error={errors.helper_ids}
                  legend={{ ar: "المشاركون في المهمة", en: "Participants" }}
                />
                <p className="text-xs text-muted">
                  {tr(
                    `يعملون عليها مع المسؤول: يرونها في مهامهم، ويستطيعون نقلها، ويُبلَّغون بما يجري فيها. حتى ${LIMITS.helpers} أشخاص.`,
                    `They work on it with the assignee: they see it in their tasks, can move it, and hear what happens to it. Up to ${LIMITS.helpers} people.`,
                  )}
                </p>
              </>
            ) : (
              <button
                type="button"
                onClick={() => setHelpersOpen(true)}
                className="inline-flex w-fit items-center gap-2 rounded-full border border-dashed border-line-strong px-3 py-1.5 text-sm text-muted transition-colors hover:border-accent hover:text-text"
              >
                <UserPlus size={15} aria-hidden="true" />
                {v.helper_ids.length ? tr(`المشاركون (${v.helper_ids.length})`, `Participants (${v.helper_ids.length})`) : tr("أشرك آخرين في المهمة", "Add more people to the task")}
                <HelperFaces people={helperPeople} />
              </button>
            )}
          </div>

          <Field label={tr("تاريخ البدء", "Start")} htmlFor="task-start" error={errors.start}>
            <Input id="task-start" type="date" value={v.start} invalid={!!errors.start} onChange={(e) => set("start", e.target.value)} />
          </Field>

          <OptionalDateField
            id="task-due"
            label={tr("موعد التسليم", "Due")}
            switchLabel={tr("لها موعد تسليم", "Has a due date")}
            offText={tr("بلا موعد تسليم", "No due date")}
            on={v.has_due}
            onToggle={(on) => set("has_due", on)}
            value={v.due}
            onChange={(d) => set("due", d)}
            min={v.start || undefined}
            error={errors.due}
          />

          {epics && (epics.length > 0 || mayTrack) && (
            <div className="flex flex-col gap-2">
              <Field label={tr("المحور", "Track")} htmlFor="task-epic" error={errors.epic_id}>
                <Select id="task-epic" value={v.epic_id} invalid={!!errors.epic_id} onChange={(e) => set("epic_id", e.target.value)}>
                  <option value="">{tr("بلا محور", "No track")}</option>
                  {epics.map((ep) => (
                    <option key={ep.id} value={ep.id}>
                      {ep.code} · {ep.title}
                    </option>
                  ))}
                  {mayTrack && <option value={NEW_TRACK}>{tr("+ محور جديد…", "+ New track…")}</option>}
                </Select>
              </Field>
              {v.epic_id === NEW_TRACK && (
                <Field label={tr("اسم المحور الجديد", "New track's name")} htmlFor="task-new-epic" error={errors.new_epic}>
                  <Input id="task-new-epic" value={v.new_epic} maxLength={LIMITS.epicTitle} invalid={!!errors.new_epic} onChange={(e) => set("new_epic", e.target.value)} placeholder={tr("مثلاً: الدفع والفواتير", "e.g. Payments and invoices")} />
                </Field>
              )}
            </div>
          )}

          {project.phases.length > 0 && (
            <Field label={tr("المرحلة", "Phase")} htmlFor="task-phase" error={errors.phase_id}>
              <Select id="task-phase" value={v.phase_id} invalid={!!errors.phase_id} onChange={(e) => set("phase_id", e.target.value)}>
                <option value="">{tr("بلا مرحلة", "No phase")}</option>
                {project.phases.map((ph) => (
                  <option key={ph.id} value={ph.id}>
                    {ph.name}
                  </option>
                ))}
              </Select>
            </Field>
          )}

          {project.uses_sprints && sprints.length > 0 && (
            <Field label={tr("الدورة", "Sprint")} htmlFor="task-sprint" error={errors.sprint_id}>
              <Select id="task-sprint" value={v.sprint_id} disabled={!!inClosed} onChange={(e) => set("sprint_id", e.target.value)}>
                <option value="">{tr("خارج الدورات (قائمة الانتظار)", "No sprint (backlog)")}</option>
                {sprintChoices.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </Select>
            </Field>
          )}

          {!task && (
            <Field label={tr("تبدأ في عمود", "Starts in")} htmlFor="task-status" error={errors.status}>
              <Select id="task-status" value={v.status} onChange={(e) => set("status", e.target.value)}>
                {startStatuses.map((s) => (
                  <option key={s.key} value={s.key}>
                    {lang === "en" ? s.name_en : s.name}
                  </option>
                ))}
              </Select>
            </Field>
          )}
        </div>

        {dueChanged && (
          <Field
            label={tr("سبب تغيير موعد التسليم (اختياري)", "Why the due date changed (optional)")}
            htmlFor="task-due-note"
            hint={tr("يُحفظ في سجل المهمة.", "It is kept in the task's history.")}
          >
            <Input id="task-due-note" maxLength={LIMITS.reason} value={v.due_note} onChange={(e) => set("due_note", e.target.value)} />
          </Field>
        )}

        {formError && (
          <p role="alert" className="rounded-lg bg-danger-soft px-3 py-2 text-sm text-danger">
            {formError}
          </p>
        )}
        {/* Enter in a field saves the form. */}
        <button type="submit" hidden />
      </form>
    </Dialog>
  );
}
