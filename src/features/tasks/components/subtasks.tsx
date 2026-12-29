import { Check, ChevronDown, Plus, X } from "lucide-react";
import { useState } from "react";
import type { Project } from "@/features/projects";
import type { User } from "@/shared/api/types";
import { useFmt } from "@/shared/lib/i18n";
import { cn } from "@/shared/lib/utils";
import { Avatar, errorText, usePaged, useToast } from "@/shared/ui";
import { tasksApi } from "../api";
import { canEditSubtasks, LIMITS, stepsClosed } from "../rules";
import type { Subtask, Task } from "../types";

/**
 * A task's sub-tasks as a checklist (the third level: track → task → sub-task): a bar of how many are ticked, each step
 * with its tick box and its person, a × to remove it, and a line to add the next one. Whoever may edit the task and the
 * people on it change them (rules.ts canEditSubtasks); everyone else reads them. A tick shows at once and is undone if
 * the server refuses. The completed ones are behind a line of their own (Yasser, 27 December 2026). In pages of 10.
 */
export function Subtasks({
  task,
  project,
  user,
  users,
  list,
  onChanged,
}: {
  task: Task;
  project: Project;
  user: User;
  users: User[];
  /** The task's sub-tasks, in order. */
  list: Subtask[];
  /** After a change was saved (the caller loads them again). */
  onChanged: () => void;
}) {
  const { tr, num } = useFmt();
  const toast = useToast();
  const closed = stepsClosed(project, task);
  const may = canEditSubtasks(user, project, task) && !closed;
  const [flip, setFlip] = useState<Record<number, boolean>>({});
  const [title, setTitle] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const done = list.filter((s) => flip[s.id] ?? s.done).length;
  // Once the task is over all of them show at once: there is nothing left to do beside them.
  const [left, ended] = closed ? [list, []] : [list.filter((s) => !s.done), list.filter((s) => s.done)];
  const [showsEnded, setShowsEnded] = useState(false);
  const { items, pager, top } = usePaged(left, { size: 10, param: null, label: tr("المهام الفرعية", "Sub-tasks") });
  const { items: oldItems, pager: oldPager, top: oldTop } = usePaged(ended, { size: 10, param: null, label: tr("المهام الفرعية المكتملة", "Completed sub-tasks") });
  const byId = new Map(users.map((u) => [u.id, u]));

  const tick = async (s: Subtask) => {
    const next = !(flip[s.id] ?? s.done);
    setFlip((f) => ({ ...f, [s.id]: next }));
    try {
      await tasksApi.updateSubtask(s.id, { done: next });
      onChanged();
    } catch (e) {
      toast(errorText(e, tr), "danger");
    } finally {
      setFlip((f) => {
        const rest = { ...f };
        delete rest[s.id];
        return rest;
      });
    }
  };

  const remove = async (s: Subtask) => {
    try {
      await tasksApi.deleteSubtask(s.id);
      onChanged();
    } catch (e) {
      toast(errorText(e, tr), "danger");
    }
  };

  const add = async (e: React.FormEvent) => {
    e.preventDefault();
    const t = title.trim();
    if (!t || busy) return;
    setBusy(true);
    setError(null);
    try {
      await tasksApi.addSubtask(task.id, { title: t });
      setTitle("");
      onChanged();
    } catch (err) {
      setError(errorText(err, tr));
    } finally {
      setBusy(false);
    }
  };

  const row = (s: Subtask) => {
    const on = flip[s.id] ?? s.done;
    const who = s.assignee_id ? byId.get(s.assignee_id) : undefined;
    return (
      <li key={s.id} className={cn("st-row", on && "is-done")}>
        <label className="st-tick">
          <input type="checkbox" checked={on} disabled={!may} onChange={() => tick(s)} />
          <span className="st-box" aria-hidden="true">
            {on && <Check size={12} strokeWidth={3} />}
          </span>
          <span className="st-title" dir="auto">
            {s.title}
          </span>
        </label>
        {who && <Avatar user={who} size="sm" />}
        {may && (
          <button type="button" className="st-del" onClick={() => remove(s)} aria-label={tr(`احذف «${s.title}»`, `Remove “${s.title}”`)}>
            <X size={13} aria-hidden="true" />
          </button>
        )}
      </li>
    );
  };

  return (
    <section className="st" aria-label={tr("المهام الفرعية", "Sub-tasks")}>
      <header className="st-head">
        <b>{tr("المهام الفرعية", "Sub-tasks")}</b>
        <span className="num">{list.length ? tr(`${num(done)} من ${num(list.length)}`, `${done} of ${list.length}`) : tr("لا شيء بعد", "None yet")}</span>
      </header>
      {list.length > 0 && (
        <div className="st-bar" role="img" aria-label={tr(`منجز ${num(done)} من ${num(list.length)}`, `${done} of ${list.length} done`)}>
          <i style={{ inlineSize: `${(done / list.length) * 100}%` }} />
        </div>
      )}
      {left.length > 0 && (
        <ul ref={top} className="st-list">
          {items.map(row)}
        </ul>
      )}
      {pager}
      {ended.length > 0 && (
        <>
          <button type="button" className="st-ended" aria-expanded={showsEnded} onClick={() => setShowsEnded(!showsEnded)}>
            <ChevronDown size={15} aria-hidden="true" />
            {tr("المكتملة", "Completed")}
            <span className="num">{num(ended.length)}</span>
          </button>
          {showsEnded && (
            <ul ref={oldTop} className="st-list">
              {oldItems.map(row)}
            </ul>
          )}
          {showsEnded && oldPager}
        </>
      )}
      {closed && list.length > 0 && (
        <p className="st-closed">{tr("المهمة مغلقة، فمهامها الفرعية مقفلة. أعدها إلى العمل لتغييرها.", "The task is closed, so its sub-tasks are locked. Reopen it to change them.")}</p>
      )}
      {may && list.length < LIMITS.subtasks && (
        <form className="st-add" onSubmit={add}>
          <input
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            maxLength={LIMITS.subtaskTitle}
            placeholder={tr("أضف مهمة فرعية…", "Add a sub-task…")}
            aria-label={tr("مهمة فرعية جديدة", "A new sub-task")}
          />
          <button type="submit" disabled={busy || !title.trim()} aria-label={tr("أضف المهمة الفرعية", "Add the sub-task")}>
            <Plus size={15} aria-hidden="true" />
          </button>
        </form>
      )}
      {error && (
        <p role="alert" className="text-xs text-danger">
          {error}
        </p>
      )}
    </section>
  );
}
