import { CalendarClock, ExternalLink, Link2, X } from "lucide-react";
import { takesWork } from "@/shared/lib/access";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { lateDays, type Project, type Sprint } from "@/features/projects";
import type { User } from "@/shared/api/types";
import { useFmt } from "@/shared/lib/i18n";
import { useMay } from "@/shared/lib/site";
import { cn } from "@/shared/lib/utils";
import { Avatar, errorText, Input, PersonName, PriorityPill, Select, StatusPill, TONE_CLASS, useToast } from "@/shared/ui";
import { tasksApi } from "../api";
import { canEditTask, canMoveTask, openDependencies, statusOf, waitingOn } from "../rules";
import type { Task, TaskPatch } from "../types";

/**
 * A task opened from the timeline, beside it (like Jira's side panel): the timeline stays in view and usable. Its
 * status, person and days change right here (by whoever may), and "Open the task" goes to its full page (comments,
 * files, history). The tasks it waits for, and those waiting for it, open here too. Escape or ✕ closes it.
 */
export function TimelinePeek({
  task,
  project,
  tasks,
  users,
  sprints,
  user,
  today,
  onMove,
  onOpen,
  onClose,
  onSaved,
}: {
  task: Task;
  project: Project;
  tasks: Task[];
  users: User[];
  sprints: Sprint[];
  user: User;
  today: string;
  onMove: (task: Task, to: string) => void;
  onOpen: (id: number) => void;
  onClose: () => void;
  onSaved: () => void;
}) {
  const { tr, lang, day, due } = useFmt();
  const toast = useToast();
  const may = useMay();
  const box = useRef<HTMLElement>(null);
  const [busy, setBusy] = useState(false);
  const manage = canEditTask(user, project, task) && project.state !== "done";
  const canDates = manage && may(user, "change_due");
  const canPerson = manage && may(user, "reassign_task");
  const canStatus = canMoveTask(user, project, task) && project.state !== "done";
  const assignee = users.find((u) => u.id === task.assignee_id);
  const helpers = (task.helper_ids ?? []).flatMap((id) => users.find((u) => u.id === id) ?? []);
  const status = statusOf(project, task.status);
  const phase = project.phases.find((p) => p.id === task.phase_id);
  const sprint = sprints.find((s) => s.id === task.sprint_id);
  const late = lateDays(project, task, today);
  const waitsFor = openDependencies(project, task, tasks);
  const allWaitsFor = tasks.filter((t) => task.depends_on?.includes(t.id));
  const waiting = waitingOn(task, tasks);
  const nameOf = (u: User) => (lang === "en" && u.name_en ? u.name_en : u.name);
  const people = users.filter((u) => u.active && takesWork(u));

  // Opening moves the focus into the panel; closing gives it back to what opened it. Escape closes.
  useEffect(() => {
    const before = document.activeElement as HTMLElement | null;
    box.current?.querySelector<HTMLElement>("h2")?.focus();
    const esc = (e: KeyboardEvent) => {
      // Another window over it, or a menu beside it, takes its own Escape.
      if (e.key !== "Escape" || e.defaultPrevented || document.querySelector("dialog[open]")) return;
      e.preventDefault();
      onClose();
    };
    document.addEventListener("keydown", esc);
    return () => {
      document.removeEventListener("keydown", esc);
      before?.focus?.();
    };
  }, [task.id]); // eslint-disable-line react-hooks/exhaustive-deps

  const save = async (patch: TaskPatch, done: string) => {
    setBusy(true);
    try {
      await tasksApi.updateTask(task.id, patch);
      toast(done);
      onSaved();
    } catch (e) {
      toast(errorText(e, tr), "danger");
    } finally {
      setBusy(false);
    }
  };

  const row = "grid grid-cols-[6.5rem_1fr] items-center gap-3 py-2 text-sm";
  const mini = (t: Task) => (
    <li key={t.id}>
      <button type="button" onClick={() => onOpen(t.id)} className="flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-start text-sm hover:bg-chip">
        <span aria-hidden="true" className={cn("size-2 shrink-0 rounded-full", TONE_CLASS[statusOf(project, t.status)?.tone ?? "new"].bar)} />
        <span dir="ltr" className="shrink-0 text-xs text-muted">
          {t.code}
        </span>
        <span dir="auto" className="min-w-0 flex-1 truncate">
          {t.title}
        </span>
      </button>
    </li>
  );

  return (
    <aside
      ref={box}
      role="dialog"
      aria-modal="false"
      aria-labelledby="peek-title"
      className="fixed inset-y-0 end-0 z-50 flex w-full max-w-[26rem] flex-col border-s border-line bg-card shadow-2xl sm:top-3 sm:end-3 sm:bottom-3 sm:rounded-2xl sm:border"
    >
      <header className="flex items-center gap-2 border-b border-line px-4 py-3">
        <span aria-hidden="true" className={cn("size-2.5 rounded-full", TONE_CLASS[status?.tone ?? "new"].bar)} />
        <span dir="ltr" className="text-xs font-medium text-muted">
          {task.code}
        </span>
        <Link href={`/tasks/${task.id}`} className="ms-auto inline-flex items-center gap-1.5 rounded-lg px-2 py-1 text-[13px] font-medium text-accent-ink hover:bg-chip">
          <ExternalLink size={14} aria-hidden="true" />
          {tr("افتح المهمة", "Open the task")}
        </Link>
        <button type="button" onClick={onClose} aria-label={tr("أغلق", "Close")} className="inline-flex size-8 items-center justify-center rounded-full text-muted hover:bg-chip hover:text-text">
          <X size={18} aria-hidden="true" />
        </button>
      </header>

      <div className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto px-4 py-4">
        <h2 id="peek-title" tabIndex={-1} dir="auto" className="text-lg leading-snug font-semibold outline-none">
          {task.title}
        </h2>
        <div className="flex flex-wrap items-center gap-2">
          {status && <StatusPill status={status} />}
          <PriorityPill priority={task.priority} />
          {late > 0 && <span className="text-xs font-medium text-danger">{due(-late)}</span>}
          {task.approval?.state === "pending" && <span className="rounded-md bg-accent-soft px-2 py-0.5 text-xs text-accent-ink">{tr("بانتظار اعتماد الإكمال", "Waiting for approval")}</span>}
        </div>
        {task.blocked_reason && (
          <p className="rounded-lg bg-danger-soft px-3 py-2 text-[13px] text-danger">
            <b>{tr("سبب التوقف:", "Blocked:")}</b> {task.blocked_reason}
          </p>
        )}
        {task.cancel_reason && (
          <p className="rounded-lg bg-danger-soft px-3 py-2 text-[13px] text-danger">
            <b>{tr("سبب الإلغاء:", "Cancelled:")}</b> {task.cancel_reason}
          </p>
        )}

        <div className="flex flex-col divide-y divide-line rounded-xl border border-line px-3">
          <label className={row}>
            <span className="text-muted">{tr("الحالة", "Status")}</span>
            {canStatus ? (
              <Select value={task.status} onChange={(e) => onMove(task, e.target.value)} className="h-9">
                {project.statuses.map((s) => (
                  <option key={s.key} value={s.key}>
                    {lang === "en" ? s.name_en : s.name}
                  </option>
                ))}
              </Select>
            ) : (
              <span>{status ? (lang === "en" ? status.name_en : status.name) : "-"}</span>
            )}
          </label>
          <div className={row}>
            <span className="text-muted">{tr("المسؤول", "Assignee")}</span>
            {canPerson ? (
              <Select
                aria-label={tr("المسؤول", "Assignee")}
                value={task.assignee_id ?? ""}
                disabled={busy}
                onChange={(e) => {
                  const id = e.target.value ? Number(e.target.value) : null;
                  const u = people.find((p) => p.id === id);
                  save({ assignee_id: id }, u ? tr(`أُسندت ${task.code} إلى ${nameOf(u)}.`, `${task.code} is now ${nameOf(u)}'s.`) : tr(`أُلغي إسناد ${task.code}.`, `${task.code} is unassigned.`));
                }}
                className="h-9"
              >
                <option value="">{tr("غير مُسندة", "Unassigned")}</option>
                {people.map((u) => (
                  <option key={u.id} value={u.id}>
                    {nameOf(u)}
                  </option>
                ))}
              </Select>
            ) : assignee ? (
              <span className="flex items-center gap-2">
                <Avatar user={assignee} size="sm" />
                <PersonName person={assignee} projects={[project]} />
              </span>
            ) : (
              <span className="text-faint">{tr("غير مُسندة", "Unassigned")}</span>
            )}
          </div>
          {helpers.length > 0 && (
            <div className={row}>
              <span className="text-muted">{tr("المشاركون", "Participants")}</span>
              <ul aria-label={tr("المشاركون في المهمة", "The task's participants")} className="flex flex-col gap-1.5">
                {helpers.map((u) => (
                  <li key={u.id} className="flex items-center gap-2">
                    <Avatar user={u} size="sm" />
                    <PersonName person={u} projects={[project]} />
                  </li>
                ))}
              </ul>
            </div>
          )}
          <div className={row}>
            <span className="text-muted">{tr("البدء", "Start")}</span>
            {manage ? (
              <Input
                type="date"
                aria-label={tr("تاريخ البدء", "Start date")}
                value={task.start ?? ""}
                max={task.due}
                disabled={busy}
                onChange={(e) => save({ start: e.target.value }, tr(`بدء ${task.code}: ${day(e.target.value) || "-"}`, `${task.code} starts ${day(e.target.value) || "-"}`))}
                className="h-9"
              />
            ) : (
              <span>{day(task.start)}</span>
            )}
          </div>
          <div className={row}>
            <span className="text-muted">{tr("التسليم", "Due")}</span>
            {canDates ? (
              <Input
                type="date"
                aria-label={tr("موعد التسليم", "Due date")}
                value={task.due ?? ""}
                min={task.start}
                disabled={busy}
                onChange={(e) => save({ due: e.target.value }, tr(`تسليم ${task.code}: ${day(e.target.value) || "-"}`, `${task.code} is due ${day(e.target.value) || "-"}`))}
                className={cn("h-9", late > 0 && "text-danger")}
              />
            ) : (
              <span className={late > 0 ? "text-danger" : undefined}>{day(task.due)}</span>
            )}
          </div>
          {phase && (
            <div className={row}>
              <span className="text-muted">{tr("المرحلة", "Phase")}</span>
              <span>{phase.name}</span>
            </div>
          )}
          {sprint && (
            <div className={row}>
              <span className="text-muted">{tr("الدورة", "Sprint")}</span>
              <span className="flex items-center gap-1.5">
                <CalendarClock size={14} aria-hidden="true" className="text-muted" />
                {sprint.name}
              </span>
            </div>
          )}
          {task.subtasks_total > 0 && (
            <div className={row}>
              <span className="text-muted">{tr("المهام الفرعية", "Sub-tasks")}</span>
              <span className="flex items-center gap-2">
                <span className="h-1.5 flex-1 overflow-hidden rounded-full bg-chip">
                  <span className="block h-full rounded-full bg-accent" style={{ width: `${(task.subtasks_done / task.subtasks_total) * 100}%` }} />
                </span>
                <span className="text-xs tabular-nums text-muted">{`${task.subtasks_done}/${task.subtasks_total}`}</span>
              </span>
            </div>
          )}
        </div>

        {task.description && (
          <section className="flex flex-col gap-1.5">
            <h3 className="text-xs font-semibold text-muted">{tr("الوصف", "Description")}</h3>
            <p dir="auto" className="line-clamp-6 text-sm leading-relaxed whitespace-pre-wrap">
              {task.description}
            </p>
          </section>
        )}

        {(allWaitsFor.length > 0 || waiting.length > 0) && (
          <section className="flex flex-col gap-2">
            <h3 className="flex items-center gap-1.5 text-xs font-semibold text-muted">
              <Link2 size={13} aria-hidden="true" />
              {tr("الارتباطات", "Links")}
            </h3>
            {allWaitsFor.length > 0 && (
              <div>
                <p className="px-2 text-xs text-muted">
                  {tr("تنتظر", "Waits for")} {waitsFor.length > 0 && <span className="text-danger">{tr(`(${waitsFor.length} لم تكتمل)`, `(${waitsFor.length} not done)`)}</span>}
                </p>
                <ul>{allWaitsFor.map(mini)}</ul>
              </div>
            )}
            {waiting.length > 0 && (
              <div>
                <p className="px-2 text-xs text-muted">{tr("تنتظرها", "Waiting for it")}</p>
                <ul>{waiting.map(mini)}</ul>
              </div>
            )}
          </section>
        )}
      </div>
    </aside>
  );
}
