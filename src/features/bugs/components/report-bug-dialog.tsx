import { useState } from "react";
import { useRouter } from "next/navigation";
import type { Project } from "@/features/projects";
import { tasksApi, type Task } from "@/features/tasks";
import { ApiError } from "@/shared/api";
import type { Priority, User } from "@/shared/api/types";
import { useFmt } from "@/shared/lib/i18n";
import { useLoad } from "@/shared/lib/use-load";
import { Button, Dialog, Field, Input, PRIORITY, Select, Textarea, errorText, useToast } from "@/shared/ui";
import { bugsApi } from "../api";
import { SEVERITY } from "../labels";
import { BUG_LIMITS as L, canManageBugs, SEVERITY_ORDER } from "../rules";
import type { Bug, Severity } from "../types";

/**
 * Report a bug from inside its project or its task (Yasser, 14 December 2026): the project is already chosen, and from a
 * task's page the task too. It asks what happened and how bad it is; from the project's page, optionally which task it
 * is about. The managers can also choose the developer and the expected fix day at once. Files are added on the bug's
 * page after it is saved.
 */
export function ReportBugDialog({
  open,
  onClose,
  project,
  task,
  user,
  people,
  onCreated,
}: {
  open: boolean;
  onClose: () => void;
  project: Project;
  /** Reporting from a task's page: the bug is about this task. */
  task?: Pick<Task, "id" | "code" | "title">;
  user: User;
  people: User[];
  /** What to do with the new bug instead of opening its page. */
  onCreated?: (bug: Bug) => void;
}) {
  const { tr, lang } = useFmt();
  const toast = useToast();
  const router = useRouter();
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [severity, setSeverity] = useState<Severity>("medium");
  const [priority, setPriority] = useState<Priority>("medium");
  const [taskId, setTaskId] = useState(task ? String(task.id) : "");
  const [assignee, setAssignee] = useState("");
  const [due, setDue] = useState("");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string>();
  const [busy, setBusy] = useState(false);
  const manager = canManageBugs(user, project);
  // The project's tasks, for "which task is this about" (not needed when it comes from a task's page).
  const tasks = useLoad(() => (task ? Promise.resolve([]) : tasksApi.tasks(project.id)), [project.id, task?.id]);
  const nameOf = (u: User) => (lang === "en" && u.name_en ? u.name_en : u.name);

  // Each time the window opens, it starts empty.
  const [wasOpen, setWasOpen] = useState(open);
  if (open !== wasOpen) {
    setWasOpen(open);
    if (open) {
      setTitle("");
      setDescription("");
      setSeverity("medium");
      setPriority("medium");
      setTaskId(task ? String(task.id) : "");
      setAssignee("");
      setDue("");
      setErrors({});
      setFormError(undefined);
    }
  }

  const save = async () => {
    if (!title.trim()) return setErrors({ title: tr("اكتب عنوان المشكلة.", "Enter the bug's title.") });
    setBusy(true);
    setErrors({});
    setFormError(undefined);
    try {
      const bug = await bugsApi.report(project.id, {
        title,
        description,
        severity,
        priority,
        task_id: taskId ? Number(taskId) : undefined,
        assignee_id: manager && assignee ? Number(assignee) : undefined,
        due: manager && due ? due : undefined,
      });
      toast(tr(`سُجّلت المشكلة ${bug.code}.`, `${bug.code} reported.`));
      onClose();
      if (onCreated) onCreated(bug);
      else router.push(`/bugs/${bug.id}`);
    } catch (e) {
      if (e instanceof ApiError && e.errors) setErrors(e.errors);
      else setFormError(errorText(e, tr));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog
      open={open}
      onClose={onClose}
      title={tr("تسجيل مشكلة برمجية", "Report a bug")}
      className="max-w-2xl"
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            {tr("إلغاء", "Cancel")}
          </Button>
          <Button onClick={save} disabled={busy}>
            {busy ? tr("جارٍ الحفظ…", "Saving…") : tr("سجّل المشكلة", "Report")}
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
        {/* Where it is reported: already chosen by the page it was opened from. */}
        <p className="rounded-lg bg-card-2 px-3 py-2 text-[13px] text-muted">
          {tr("في المشروع: ", "In the project: ")}
          <b className="font-semibold text-text">{lang === "en" && project.name_en ? project.name_en : project.name}</b>
          {task && (
            <>
              {tr(" · عن المهمة: ", " · About the task: ")}
              <b className="font-semibold text-text">
                <span dir="ltr">{task.code}</span> · <bdi>{task.title}</bdi>
              </b>
            </>
          )}
        </p>
        <Field label={tr("العنوان", "Title")} htmlFor="bug-title" error={errors.title}>
          {/* eslint-disable-next-line jsx-a11y/no-autofocus -- a dialog moves focus into itself when it opens (WAI-ARIA dialog pattern) */}
          <Input id="bug-title" autoFocus maxLength={L.title} value={title} invalid={!!errors.title} onChange={(e) => setTitle(e.target.value)} />
        </Field>
        <Field label={tr("ماذا حدث، وكيف نكرره؟", "What happened, and how to repeat it?")} htmlFor="bug-description" error={errors.description}>
          <Textarea id="bug-description" maxLength={L.description} value={description} onChange={(e) => setDescription(e.target.value)} />
        </Field>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Field label={tr("درجة الخطورة", "Severity")} htmlFor="bug-severity" error={errors.severity}>
            <Select id="bug-severity" value={severity} onChange={(e) => setSeverity(e.target.value as Severity)}>
              {SEVERITY_ORDER.map((s) => (
                <option key={s} value={s}>
                  {tr(SEVERITY[s].ar, SEVERITY[s].en)}
                </option>
              ))}
            </Select>
          </Field>
          <Field label={tr("أولوية المعالجة", "Priority")} htmlFor="bug-priority">
            <Select id="bug-priority" value={priority} onChange={(e) => setPriority(e.target.value as Priority)}>
              {(Object.keys(PRIORITY) as Priority[]).map((p) => (
                <option key={p} value={p}>
                  {tr(PRIORITY[p].ar, PRIORITY[p].en)}
                </option>
              ))}
            </Select>
          </Field>
          {!task && (
            <Field label={tr("المهمة المرتبطة (اختياري)", "Related task (optional)")} htmlFor="bug-task" error={errors.task_id}>
              <Select id="bug-task" value={taskId} onChange={(e) => setTaskId(e.target.value)}>
                <option value="">{tr("بلا مهمة", "No task")}</option>
                {(tasks.data ?? []).map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.code} · {t.title}
                  </option>
                ))}
              </Select>
            </Field>
          )}
          {manager && (
            <>
              <Field label={tr("المطور المسؤول", "Developer")} htmlFor="bug-assignee" error={errors.assignee_id}>
                <Select id="bug-assignee" value={assignee} onChange={(e) => setAssignee(e.target.value)}>
                  <option value="">{tr("لاحقاً", "Later")}</option>
                  {people
                    .filter((u) => !u.deleted_at && project.member_ids.includes(u.id))
                    .map((u) => (
                      <option key={u.id} value={u.id}>
                        {nameOf(u)}
                      </option>
                    ))}
                </Select>
              </Field>
              <Field label={tr("التاريخ المتوقع للإصلاح", "Expected fix day")} htmlFor="bug-due" error={errors.due}>
                <Input id="bug-due" type="date" value={due} onChange={(e) => setDue(e.target.value)} />
              </Field>
            </>
          )}
        </div>
        <p className="text-[13px] text-muted">{tr("الصور والملفات تُرفق من المشكلة نفسها بعد حفظها.", "Add screenshots and files from the bug itself, after saving.")}</p>
        {formError && (
          <p role="alert" className="rounded-lg bg-danger-soft px-3 py-2 text-sm text-danger">
            {formError}
          </p>
        )}
        <button type="submit" hidden />
      </form>
    </Dialog>
  );
}
