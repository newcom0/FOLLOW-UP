import { CalendarDays, Circle, CircleCheck, CircleDot, ListTodo, Plus, Trash2, Users } from "lucide-react";
import { useState } from "react";
import { ApiError } from "@/shared/api";
import { useFmt } from "@/shared/lib/i18n";
import { cn, today } from "@/shared/lib/utils";
import { Avatar, Button, Dialog, errorText, Field, Input, Select, Textarea, useToast } from "@/shared/ui";
import { trialsApi } from "../api";
import { isTaskLate, nextTaskStatus, TASK_STATUS_WORDS, TASK_STATUSES, TRIAL_LIMITS as L } from "../rules";
import type { TrialMember, TrialTask, TrialTaskStatus } from "../types";

const STATUS_ICON: Record<TrialTaskStatus, typeof Circle> = { todo: Circle, doing: CircleDot, done: CircleCheck };
const STATUS_COLOR: Record<TrialTaskStatus, string> = { todo: "text-faint hover:text-accent", doing: "text-accent", done: "text-success" };

/**
 * The trial team's tasks (the client, 7 December 2026: "a simple task manager in the trial teams; the monitor can
 * assign tasks for them"): a list she fills, each task for one person on the team or for the whole team, with a due
 * day. One tap on the circle moves a task on (not started → in progress → done); the rest of the row opens it.
 */
export function TrialTasks({ teamId, tasks, members, ended, onChanged }: { teamId: number; tasks: TrialTask[]; members: TrialMember[]; ended: boolean; onChanged: () => void }) {
  const { tr, num } = useFmt();
  const toast = useToast();
  const [status, setStatus] = useState<"" | TrialTaskStatus>("");
  const [who, setWho] = useState("");
  const [editing, setEditing] = useState<{ task?: TrialTask } | null>(null);
  const [busy, setBusy] = useState<number | null>(null);
  const day = today();
  const forWho = (t: TrialTask) => !who || (who === "team" ? !t.member_id : t.member_id === Number(who));
  const mine = tasks.filter(forWho);
  const shown = mine.filter((t) => !status || t.status === status);
  const count = (s: TrialTaskStatus) => mine.filter((t) => t.status === s).length;
  const done = tasks.filter((t) => t.status === "done").length;

  const move = async (t: TrialTask) => {
    const to = nextTaskStatus(t.status);
    setBusy(t.id);
    try {
      await trialsApi.updateTask(t.id, { status: to });
      onChanged();
    } catch (e) {
      toast(errorText(e, tr));
    } finally {
      setBusy(null);
    }
  };

  return (
    <section aria-labelledby="trial-tasks" className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
        <h2 id="trial-tasks" className="flex items-center gap-2 text-lg font-semibold">
          <ListTodo size={19} aria-hidden="true" className="text-accent" />
          {tr("مهام الفريق", "The team's tasks")}
        </h2>
        {tasks.length > 0 && <span className="text-sm text-muted">{tr(`تمت ${num(done)} من ${num(tasks.length)}`, `${done} of ${tasks.length} done`)}</span>}
        {!ended && (
          <Button size="sm" pill className="ms-auto print:hidden" onClick={() => setEditing({})}>
            <Plus size={15} aria-hidden="true" />
            {tr("مهمة جديدة", "New task")}
          </Button>
        )}
      </div>

      {tasks.length > 0 && (
        <div className="flex flex-wrap items-center gap-2 print:hidden">
          <div role="group" aria-label={tr("حالة المهام", "Task state")} className="flex flex-wrap gap-1 rounded-xl bg-chip p-1">
            {(["", ...TASK_STATUSES] as const).map((s) => (
              <button
                key={s || "all"}
                type="button"
                aria-pressed={status === s}
                onClick={() => setStatus(s)}
                className={cn("rounded-lg px-3 py-1 text-[13px] transition-colors", status === s ? "bg-card font-medium text-text shadow-sm" : "text-muted hover:text-text")}
              >
                {s ? tr(TASK_STATUS_WORDS[s].ar, TASK_STATUS_WORDS[s].en) : tr("الكل", "All")}
                <span className="ms-1.5 text-xs text-faint">{num(s ? count(s) : mine.length)}</span>
              </button>
            ))}
          </div>
          <Select aria-label={tr("لمن المهام", "Whose tasks")} value={who} onChange={(e) => setWho(e.target.value)} className="h-9 w-auto">
            <option value="">{tr("كل الأعضاء", "Everyone")}</option>
            <option value="team">{tr("الفريق كله", "The whole team")}</option>
            {members.map((m) => (
              <option key={m.id} value={m.id}>
                {m.name}
              </option>
            ))}
          </Select>
        </div>
      )}

      {tasks.length === 0 ? (
        <div className="flex flex-col items-center gap-2 rounded-2xl border border-dashed border-line-strong/60 bg-card px-6 py-8 text-center print:hidden">
          <p className="font-medium">{tr("لا مهام بعد", "No tasks yet")}</p>
          <p className="max-w-md text-sm text-muted">
            {ended
              ? tr("انتهت التجربة دون مهام.", "The trial ended with no tasks.")
              : tr("أعطِ كل عضو مهمة يُختبر بها، أو مهمة للفريق كله، وحدّد يوم تسليمها، ثم تابع حالتها هنا.", "Give each person a task to be tested on, or one for the whole team, set its due day, then follow it here.")}
          </p>
        </div>
      ) : shown.length === 0 ? (
        <p className="rounded-xl border border-line bg-card px-4 py-6 text-center text-sm text-muted">{tr("لا مهام بهذا الاختيار.", "No tasks match.")}</p>
      ) : (
        <ul aria-label={tr("مهام الفريق", "The team's tasks")} className="flex flex-col overflow-hidden rounded-xl border border-line bg-card">
          {shown.map((t) => {
            const member = members.find((m) => m.id === t.member_id);
            const late = isTaskLate(t, day);
            const Icon = STATUS_ICON[t.status];
            const next = TASK_STATUS_WORDS[nextTaskStatus(t.status)];
            return (
              <li key={t.id} className="relative flex flex-wrap items-center gap-x-3 gap-y-1 border-b border-line px-4 py-3 last:border-0 hover:bg-card-2">
                <button
                  type="button"
                  disabled={busy === t.id}
                  onClick={() => void move(t)}
                  aria-label={tr(`«${t.title}» ${TASK_STATUS_WORDS[t.status].ar}: انقلها إلى ${next.ar}`, `"${t.title}" is ${TASK_STATUS_WORDS[t.status].en.toLowerCase()}: move it to ${next.en.toLowerCase()}`)}
                  title={tr(`انقلها إلى: ${next.ar}`, `Move it to: ${next.en}`)}
                  className={cn("relative z-10 -m-1.5 inline-flex size-9 shrink-0 items-center justify-center rounded-full transition-colors hover:bg-chip", STATUS_COLOR[t.status])}
                >
                  <Icon size={21} aria-hidden="true" />
                </button>
                {/* The rest of the row opens the task (click anywhere). */}
                <button type="button" onClick={() => setEditing({ task: t })} className="flex min-w-0 flex-1 flex-col text-start after:absolute after:inset-0">
                  <span dir="auto" className={cn("truncate font-medium", t.status === "done" && "text-muted line-through decoration-line-strong")}>
                    {t.title}
                  </span>
                  {t.note && (
                    <span dir="auto" className="truncate text-xs text-muted">
                      {t.note}
                    </span>
                  )}
                </button>
                {/* Who it is for: on a phone, a second line under the title. */}
                <span className="order-last flex w-full shrink-0 items-center gap-1.5 ps-12 text-xs text-muted sm:order-none sm:w-auto sm:ps-0">
                  {member ? (
                    <>
                      <Avatar user={{ id: 1000 + member.id, name: member.name }} size="sm" />
                      <span dir="auto" className="max-w-32 truncate">
                        {member.name}
                      </span>
                    </>
                  ) : (
                    <>
                      <Users size={14} aria-hidden="true" />
                      {tr("الفريق كله", "Whole team")}
                    </>
                  )}
                </span>
                {t.due && (
                  <span className={cn("inline-flex min-w-24 shrink-0 items-center justify-end gap-1 text-xs whitespace-nowrap", late ? "font-medium text-danger" : "text-muted")}>
                    <CalendarDays size={13} aria-hidden="true" />
                    <DueText due={t.due} late={late} />
                  </span>
                )}
              </li>
            );
          })}
        </ul>
      )}

      {editing && <TrialTaskDialog teamId={teamId} task={editing.task} members={members} onClose={() => setEditing(null)} onSaved={onChanged} />}
    </section>
  );
}

function DueText({ due, late }: { due: string; late: boolean }) {
  const { tr, day } = useFmt();
  return <span>{late ? tr(`متأخرة · ${day(due)}`, `Late · ${day(due)}`) : day(due)}</span>;
}

/** A new task, or one to change: its title, a few words, who it is for, the due day; its state; removing it. */
function TrialTaskDialog({ teamId, task, members, onClose, onSaved }: { teamId: number; task?: TrialTask; members: TrialMember[]; onClose: () => void; onSaved: () => void }) {
  const { tr } = useFmt();
  const toast = useToast();
  const [v, setV] = useState({ title: task?.title ?? "", note: task?.note ?? "", member: task?.member_id ? String(task.member_id) : "", due: task?.due ?? "", status: task?.status ?? ("todo" as TrialTaskStatus) });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [confirmRemove, setConfirmRemove] = useState(false);

  const run = async (job: () => Promise<unknown>, done: string) => {
    setBusy(true);
    setErrors({});
    try {
      await job();
      toast(done);
      onSaved();
      onClose();
    } catch (e) {
      if (e instanceof ApiError && e.errors) setErrors(e.errors);
      else setErrors({ form: errorText(e, tr) });
    } finally {
      setBusy(false);
    }
  };
  const save = () => {
    if (!v.title.trim()) return setErrors({ title: tr("اكتب عنوان المهمة.", "Enter the task's title.") });
    const input = { title: v.title, note: v.note, member_id: v.member ? Number(v.member) : null, due: v.due || null };
    return run(
      () => (task ? trialsApi.updateTask(task.id, { ...input, status: v.status }) : trialsApi.addTask(teamId, input)),
      task ? tr("حُفظت المهمة.", "Task saved.") : tr("أُضيفت المهمة.", "Task added."),
    );
  };

  return (
    <Dialog
      open
      onClose={onClose}
      title={task ? tr("المهمة", "The task") : tr("مهمة جديدة", "New task")}
      className="max-w-lg"
      footer={
        <>
          <Button variant="secondary" disabled={busy} onClick={onClose}>
            {tr("إلغاء", "Cancel")}
          </Button>
          <Button disabled={busy} onClick={() => void save()}>
            {task ? tr("احفظ", "Save") : tr("أضف المهمة", "Add the task")}
          </Button>
        </>
      }
    >
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void save();
        }}
        className="grid gap-4 sm:grid-cols-2"
      >
        <Field label={tr("عنوان المهمة", "Title")} htmlFor="tt-title" error={errors.title} className="sm:col-span-2">
          <Input id="tt-title" dir="auto" maxLength={L.task} value={v.title} invalid={!!errors.title} onChange={(e) => setV({ ...v, title: e.target.value })} />
        </Field>
        <Field label={tr("الوصف (اختياري)", "Details (optional)")} htmlFor="tt-note" error={errors.note} className="sm:col-span-2">
          <Textarea id="tt-note" dir="auto" rows={3} maxLength={L.taskNote} value={v.note} invalid={!!errors.note} onChange={(e) => setV({ ...v, note: e.target.value })} />
        </Field>
        <Field label={tr("لمن", "For")} htmlFor="tt-member" error={errors.member_id}>
          <Select id="tt-member" value={v.member} invalid={!!errors.member_id} onChange={(e) => setV({ ...v, member: e.target.value })}>
            <option value="">{tr("الفريق كله", "The whole team")}</option>
            {members.map((m) => (
              <option key={m.id} value={m.id}>
                {m.name}
              </option>
            ))}
          </Select>
        </Field>
        <Field label={tr("يوم التسليم (اختياري)", "Due (optional)")} htmlFor="tt-due" error={errors.due}>
          <Input id="tt-due" type="date" dir="ltr" value={v.due} invalid={!!errors.due} onChange={(e) => setV({ ...v, due: e.target.value })} />
        </Field>
        {task && (
          <Field label={tr("الحالة", "State")} htmlFor="tt-status" error={errors.status}>
            <Select id="tt-status" value={v.status} onChange={(e) => setV({ ...v, status: e.target.value as TrialTaskStatus })}>
              {TASK_STATUSES.map((s) => (
                <option key={s} value={s}>
                  {tr(TASK_STATUS_WORDS[s].ar, TASK_STATUS_WORDS[s].en)}
                </option>
              ))}
            </Select>
          </Field>
        )}
        <button type="submit" hidden />
      </form>
      {task && (
        <div className="mt-5 flex flex-wrap items-center gap-2 border-t border-line pt-4 text-sm">
          {confirmRemove ? (
            <div role="alert" className="flex flex-1 flex-wrap items-center gap-2">
              <p className="min-w-40 flex-1 text-danger">{tr("أتريد حذف هذه المهمة؟", "Delete this task?")}</p>
              <Button size="sm" variant="secondary" disabled={busy} onClick={() => setConfirmRemove(false)}>
                {tr("تراجع", "Keep it")}
              </Button>
              <Button size="sm" disabled={busy} className="bg-danger text-card hover:bg-danger hover:opacity-90" onClick={() => void run(() => trialsApi.removeTask(task.id), tr("حُذفت المهمة.", "Task deleted."))}>
                {tr("احذفها", "Delete it")}
              </Button>
            </div>
          ) : (
            <Button size="sm" variant="secondary" className="text-danger" disabled={busy} onClick={() => setConfirmRemove(true)}>
              <Trash2 size={14} aria-hidden="true" />
              {tr("احذف المهمة", "Delete the task")}
            </Button>
          )}
        </div>
      )}
      {errors.form && (
        <p role="alert" className="mt-3 rounded-lg bg-danger-soft px-3 py-2 text-sm text-danger">
          {errors.form}
        </p>
      )}
    </Dialog>
  );
}
