import { Ban, CalendarPlus, ChevronDown, CircleCheck, Link2, ShieldCheck, X } from "lucide-react";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { groupByStatus, lateDays, type Project } from "@/features/projects";
import type { Priority, StatusTone, User } from "@/shared/api/types";
import { useFmt } from "@/shared/lib/i18n";
import { cn, daysBetween } from "@/shared/lib/utils";
import { Avatar, errorText, PRIORITY, useToast } from "@/shared/ui";
import { tasksApi } from "../api";
import { type BulkSkip, type BulkSkips, cleanHelpers, DONE_SHOWN, latestFirst, listTools, openDependencies, planBulkEdit, planBulkMove, statusOf } from "../rules";
import { readSort, sortTasks, type SortKey } from "../task-sort";
import type { Task, TaskPatch } from "../types";
import { HelperFaces } from "./helper-faces";
import { useSortWords } from "./task-order";

export type ListGroup = "status" | "person" | "phase";
export const LIST_GROUPS: ListGroup[] = ["status", "person", "phase"];
const PRIORITIES: Priority[] = ["high", "medium", "low"];

export interface TaskGroup {
  key: string;
  name: string;
  /** The status colour of the group's mark (a status group), else the accent. */
  tone?: StatusTone;
  tasks: Task[];
  /** Done or cancelled: folded at first, the latest first. */
  finished?: boolean;
  /** A person's group: who. */
  person?: User;
}

/** The project's tasks in groups (by status, person or phase): the list and the orbit view group them the same way. */
export function groupTasks(
  project: Project,
  tasks: Task[],
  group: ListGroup,
  byId: Map<number, User>,
  nameOf: (u: User) => string,
  tr: (ar: string, en: string) => string,
  lang: string,
): TaskGroup[] {
  if (group === "status")
    return groupByStatus(project, tasks).map(({ status, tasks: list }) => ({
      key: status.key,
      name: lang === "en" ? status.name_en : status.name,
      tone: status.tone,
      tasks: list,
      finished: status.tone === "done" || status.tone === "cancelled",
    }));
  if (group === "person")
    return [
      ...[...new Set(tasks.map((t) => t.assignee_id ?? 0))]
        .filter((id) => id && byId.has(id))
        .map((id) => ({ key: `p${id}`, name: nameOf(byId.get(id)!), person: byId.get(id), tasks: tasks.filter((t) => t.assignee_id === id) }))
        .sort((a, b) => b.tasks.length - a.tasks.length),
      { key: "p0", name: tr("غير مُسندة", "Unassigned"), tasks: tasks.filter((t) => !t.assignee_id || !byId.has(t.assignee_id)) },
    ];
  return [
    ...project.phases.map((ph) => ({ key: `f${ph.id}`, name: ph.name, tasks: tasks.filter((t) => t.phase_id === ph.id) })),
    { key: "f0", name: tr("بلا مرحلة", "No phase"), tasks: tasks.filter((t) => !t.phase_id || !project.phases.some((ph) => ph.id === t.phase_id)) },
  ];
}

/**
 * The project's tasks as a list (Yasser, 17 December 2026, the Stratify reference: "UX is the most important"): one
 * calm row per task, grouped by status, person or phase. A row reads like a sentence: the priority's dot, the title
 * and its code, small chips for what matters (late, due today, blocked, waiting, approval, sub-tasks), the status,
 * and who has it. The whole row opens the task; the status chip is a menu that moves it (the same move as dragging on
 * the board: a reason for blocked, an approval for done). The done groups start folded.
 *
 * Changing without opening the task (19 December 2026): someone who may edit a task (canEditTask) changes its priority
 * (the dot), its due day (the date chip) and who has it (the face) right in the row, with the same server call as the
 * task's form. Ticking rows (the box at the row's start, or Shift for a run of rows) opens a bar at the bottom that
 * moves, re-prioritises or gives all the ticked tasks at once; each task follows its own rules there too (who may move
 * or edit it, approval for done), and what was skipped is said. Blocked and cancelled need a reason per task, so the
 * bar doesn't offer them.
 */
export function TaskList({
  project,
  tasks,
  allTasks,
  users,
  user,
  today,
  group,
  sort = "",
  oneStatus = false,
  onMove,
  onChanged,
}: {
  project: Project;
  tasks: Task[];
  allTasks: Task[];
  users: User[];
  user: User;
  today: string;
  group: ListGroup;
  /** Every group's tasks by this date; "" keeps the usual order (finished work the latest first). */
  sort?: SortKey;
  /** Only one state was asked for: its group is open, and the groups with nothing are left out. */
  oneStatus?: boolean;
  onMove: (task: Task, to: string) => void;
  /** After a change made here (to read the tasks again). */
  onChanged: () => void;
}) {
  const { tr, lang, num } = useFmt();
  const toast = useToast();
  const byId = new Map(users.map((u) => [u.id, u]));
  const nameOf = (u: User) => (lang === "en" && u.name_en ? u.name_en : u.name);
  // Who a task can be given to from the row: the project's own people (bringing someone new in stays in the form).
  const people = users.filter((u) => u.active && u.role !== "admin" && (u.id === project.pm_id || project.member_ids.includes(u.id)));
  const [open, setOpen] = useState<Record<string, boolean>>({});
  const [shown, setShown] = useState<Record<string, number>>({});
  const [picked, setPicked] = useState<Set<number>>(new Set());
  const lastPick = useRef<number | null>(null);
  const [busy, setBusy] = useState(false);

  // A ticked task that left the list (a search, a filter) is no longer ticked.
  const [seen, setSeen] = useState(tasks);
  if (seen !== tasks) {
    setSeen(tasks);
    const ids = new Set(tasks.map((t) => t.id));
    if ([...picked].some((id) => !ids.has(id))) setPicked(new Set([...picked].filter((id) => ids.has(id))));
  }

  useEffect(() => {
    if (!picked.size) return;
    // On the document, before the window: this Escape clears the ticks and leaves the window the list is in (Nodes) open.
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape" || document.querySelector("dialog[open]")) return;
      e.preventDefault();
      setPicked(new Set());
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [picked.size]);

  const groups = groupTasks(project, tasks, group, byId, nameOf, tr, lang);
  // An empty person or phase group says nothing: it is left out (an empty status stays, so the flow reads whole).
  const visible = groups.filter((g) => (group === "status" && !oneStatus) || g.tasks.length > 0);
  const byDate = readSort(sort);
  const sortWords = useSortWords(sort);
  const isOpenGroup = (g: TaskGroup) => open[g.key] ?? (!g.finished || oneStatus || byDate?.by === "done");
  const inOrder = (g: TaskGroup) => (byDate ? sortTasks(g.tasks, byDate, () => project) : g.finished ? latestFirst(g.tasks) : g.tasks);
  // The rows in the order they show, for Shift + tick (a run of rows).
  const order = visible.flatMap((g) => (isOpenGroup(g) ? inOrder(g).slice(0, shown[g.key] ?? (g.finished ? DONE_SHOWN : Infinity)) : []));

  const pick = (task: Task, on: boolean, run: boolean) => {
    const next = new Set(picked);
    const from = run && lastPick.current !== null ? order.findIndex((t) => t.id === lastPick.current) : -1;
    const to = order.findIndex((t) => t.id === task.id);
    const set = (id: number) => {
      if (on) next.add(id);
      else next.delete(id);
    };
    if (from >= 0 && to >= 0) order.slice(Math.min(from, to), Math.max(from, to) + 1).forEach((t) => set(t.id));
    else set(task.id);
    lastPick.current = task.id;
    setPicked(next);
  };

  /** One change from a row: the same call as the task's form, then the list is read again. */
  const patch = async (task: Task, change: TaskPatch, said: string) => {
    try {
      await tasksApi.updateTask(task.id, change);
      toast(tr(`${task.code}: ${said}`, `${task.code}: ${said}`), "success");
    } catch (e) {
      toast(errorText(e, tr), "danger");
    } finally {
      onChanged();
    }
  };

  const chosen = tasks.filter((t) => picked.has(t.id));
  /**
   * Sends the changes the rules allowed (planBulkMove / planBulkEdit) one after the other, then says what happened,
   * with each skipped task's reason.
   */
  const runAll = async (jobs: (() => Promise<"done" | "asked">)[], skipped: BulkSkips) => {
    setBusy(true);
    let done = 0;
    let asked = 0;
    let failed = 0;
    for (const job of jobs) {
      try {
        if ((await job()) === "asked") asked++;
        else done++;
      } catch {
        failed++;
      }
    }
    setBusy(false);
    const why: Record<BulkSkip, [string, string]> = {
      not_allowed: ["لا يحق لك تغييرها", "you may not change them"],
      no_change: ["هي كذلك أصلاً", "already so"],
      managers_only: ["الإلغاء والإرجاع لمن يدير المهام", "cancelling is for the managers"],
      needs_reason: ["تحتاج سبباً لكل مهمة، افتحها واحدة واحدة", "each needs its own reason"],
      unknown: ["حالة غير موجودة", "no such status"],
    };
    const parts = [
      done && tr(`تم لـ ${num(done)}`, `${done} changed`),
      asked && tr(`طلب اعتماد لـ ${num(asked)}`, `${asked} sent for approval`),
      ...(Object.keys(skipped) as BulkSkip[]).map((k) => tr(`تُركت ${num(skipped[k]!)}: ${why[k][0]}`, `${skipped[k]} skipped: ${why[k][1]}`)),
      failed && tr(`تعذّر ${num(failed)}`, `${failed} failed`),
    ].filter(Boolean);
    toast(parts.join(tr("، ", ", ")), failed ? "danger" : done || asked ? "success" : "info");
    setPicked(new Set());
    onChanged();
  };
  const moveAll = (to: string) => {
    const plan = planBulkMove(user, project, chosen, to);
    const send = (t: Task) => async () => ((await tasksApi.moveTask(t.id, { status: to })).outcome === "approval_requested" ? ("asked" as const) : ("done" as const));
    return runAll([...plan.move, ...plan.approval].map(send), plan.skipped);
  };
  const editAll = (change: (t: Task) => TaskPatch | null) => {
    const plan = planBulkEdit(user, project, chosen, change);
    return runAll(
      plan.edit.map(({ task, patch: p }) => async () => {
        await tasksApi.updateTask(task.id, p);
        return "done" as const;
      }),
      plan.skipped,
    );
  };

  // Dragging a row onto another group (Yasser, 19 December 2026): by status it moves the task (the same move as the
  // status menu: a reason for blocked, an approval for done), by person it gives it to that person, by phase it puts it
  // in that phase. Only for a task the person may change that way (listTools). There is no order of its own inside a
  // group to drag to: the backend keeps none, so the list keeps its own order.
  const [dragId, setDragId] = useState<number | null>(null);
  const [over, setOver] = useState<string | null>(null);
  const dragTask = dragId === null ? undefined : tasks.find((t) => t.id === dragId);
  const canDrag = (t: Task) => {
    const may = listTools(user, project, t);
    return group === "status" ? may.status : group === "person" ? may.assignee : may.phase;
  };
  const inGroup = (t: Task, key: string) =>
    group === "status" ? t.status === key : group === "person" ? `p${t.assignee_id && byId.has(t.assignee_id) ? t.assignee_id : 0}` === key : `f${t.phase_id && project.phases.some((ph) => ph.id === t.phase_id) ? t.phase_id : 0}` === key;
  const dropOn = (key: string) => {
    const t = dragTask;
    setDragId(null);
    setOver(null);
    if (!t || inGroup(t, key) || !canDrag(t)) return;
    if (group === "status") return onMove(t, key);
    if (group === "person") {
      const id = Number(key.slice(1)) || null;
      const who = id ? byId.get(id) : undefined;
      return patch(t, { assignee_id: id, helper_ids: cleanHelpers(t.helper_ids ?? [], id) }, who ? tr(`أُسندت إلى ${nameOf(who)}`, `given to ${nameOf(who)}`) : tr("بلا مسؤول الآن", "unassigned now"));
    }
    const id = Number(key.slice(1)) || null;
    const ph = project.phases.find((x) => x.id === id);
    return patch(t, { phase_id: id }, ph ? tr(`في مرحلة ${ph.name}`, `in phase ${ph.name}`) : tr("بلا مرحلة الآن", "no phase now"));
  };

  if (!tasks.length) {
    return <p className="tl-empty">{tr("لا توجد مهام تطابق ما اخترته. جرّب كلمة أخرى أو امسح التصفية.", "No tasks match. Try another word or clear the filters.")}</p>;
  }

  // The bar offers only the statuses a whole group can take without a reason each.
  const bulkStatuses = project.statuses.filter((s) => s.tone !== "blocked" && s.tone !== "cancelled");

  return (
    <div className="flex flex-col gap-6" data-picking={picked.size > 0 || undefined}>
      {visible.map((g) => {
        const isOpen = isOpenGroup(g);
        const limit = shown[g.key] ?? (g.finished ? DONE_SHOWN : Infinity);
        const list = inOrder(g).slice(0, limit);
        const more = g.tasks.length - list.length;
        const mark = { "--lane": g.tone ? `var(--st-${g.tone}-ink)` : "var(--accent)" } as React.CSSProperties;
        return (
          <section
            key={g.key}
            aria-labelledby={`tl-${g.key}`}
            style={mark}
            className={cn("tl-group", over === g.key && "is-over")}
            onDragOver={(e) => {
              if (!dragTask || inGroup(dragTask, g.key)) return;
              e.preventDefault();
              e.dataTransfer.dropEffect = "move";
              if (over !== g.key) setOver(g.key);
            }}
            onDragLeave={(e) => {
              if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setOver((o) => (o === g.key ? null : o));
            }}
            onDrop={(e) => {
              e.preventDefault();
              dropOn(g.key);
            }}
          >
            <h2 id={`tl-${g.key}`} className="m-0">
              <button type="button" aria-expanded={isOpen} onClick={() => setOpen((o) => ({ ...o, [g.key]: !isOpen }))} className="tl-group-head">
                <ChevronDown size={15} aria-hidden="true" className={cn("shrink-0 transition-transform", !isOpen && "-rotate-90 rtl:rotate-90")} />
                <span className="tl-group-dot" aria-hidden="true" />
                <span className="truncate">{g.name}</span>
                <span className="tl-count num">{g.tasks.length}</span>
              </button>
            </h2>
            {isOpen &&
              (g.tasks.length === 0 ? (
                <p className="tl-none">{tr("لا شيء هنا الآن.", "Nothing here right now.")}</p>
              ) : (
                <ul className="tl-rows">
                  {list.map((task) => (
                    <Row
                      key={task.id}
                      task={task}
                      project={project}
                      assignee={task.assignee_id ? byId.get(task.assignee_id) : undefined}
                      helpers={(task.helper_ids ?? []).flatMap((id) => byId.get(id) ?? [])}
                      people={people}
                      late={lateDays(project, task, today)}
                      waiting={openDependencies(project, task, allTasks).length}
                      today={today}
                      // The due day has its own chip in the row already.
                      sortDate={byDate && byDate.by !== "due" ? sortWords?.dateOf(project, task) : undefined}
                      tools={listTools(user, project, task)}
                      drag={canDrag(task)}
                      dragging={dragId === task.id}
                      onDrag={(on) => {
                        setDragId(on ? task.id : null);
                        if (!on) setOver(null);
                      }}
                      onMove={onMove}
                      onPatch={patch}
                      picked={picked.has(task.id)}
                      onPick={(on, run) => pick(task, on, run)}
                    />
                  ))}
                  {g.finished && (more > 0 || limit > DONE_SHOWN) && (
                    <li>
                      <button type="button" onClick={() => setShown((s) => ({ ...s, [g.key]: more > 0 ? limit + 10 : DONE_SHOWN }))} className="tl-more">
                        {more > 0 ? tr(`اعرض المزيد · ${more} أخرى`, `Show more · ${more} more`) : tr("اعرض أقل", "Show fewer")}
                      </button>
                    </li>
                  )}
                </ul>
              ))}
          </section>
        );
      })}

      {/* The ticked tasks' bar, on the bottom of the screen while there are some. */}
      {picked.size > 0 && (
        <div role="region" aria-label={tr("إجراءات على المهام المحددة", "Actions on the ticked tasks")} className="tl-bulk" aria-busy={busy}>
          <span className="tl-bulk-count num" role="status">
            {tr(`${picked.size} محددة`, `${picked.size} ticked`)}
          </span>
          <label className="tl-bulk-pick">
            <span>{tr("انقل إلى", "Move to")}</span>
            <select value="" disabled={busy} onChange={(e) => e.target.value && moveAll(e.target.value)}>
              <option value="">—</option>
              {bulkStatuses.map((s) => (
                <option key={s.key} value={s.key}>
                  {lang === "en" ? s.name_en : s.name}
                </option>
              ))}
            </select>
          </label>
          <label className="tl-bulk-pick">
            <span>{tr("الأولوية", "Priority")}</span>
            <select value="" disabled={busy} onChange={(e) => e.target.value && editAll((t) => (t.priority === e.target.value ? null : { priority: e.target.value as Priority }))}>
              <option value="">—</option>
              {PRIORITIES.map((p) => (
                <option key={p} value={p}>
                  {tr(PRIORITY[p].ar, PRIORITY[p].en)}
                </option>
              ))}
            </select>
          </label>
          <label className="tl-bulk-pick">
            <span>{tr("أسندها إلى", "Give to")}</span>
            <select
              value=""
              disabled={busy}
              onChange={(e) => {
                if (!e.target.value) return;
                const id = e.target.value === "none" ? null : Number(e.target.value);
                editAll((t) => ((t.assignee_id ?? null) === id ? null : { assignee_id: id, helper_ids: cleanHelpers(t.helper_ids ?? [], id) }));
              }}
            >
              <option value="">—</option>
              {people.map((u) => (
                <option key={u.id} value={u.id}>
                  {nameOf(u)}
                </option>
              ))}
              <option value="none">{tr("بلا أحد", "Nobody")}</option>
            </select>
          </label>
          <button type="button" onClick={() => setPicked(new Set())} className="tl-bulk-clear">
            <X size={14} aria-hidden="true" />
            {tr("إلغاء التحديد", "Clear")}
            <kbd className="bc-kbd" aria-hidden="true">
              Esc
            </kbd>
          </button>
        </div>
      )}
    </div>
  );
}

function Row({
  task,
  project,
  assignee,
  helpers,
  people,
  late,
  waiting,
  today,
  sortDate,
  tools,
  drag,
  dragging,
  onDrag,
  onMove,
  onPatch,
  picked,
  onPick,
}: {
  task: Task;
  project: Project;
  assignee?: User;
  helpers: User[];
  people: User[];
  late: number;
  waiting: number;
  today: string;
  /** The date the list is sorted by, in words. */
  sortDate?: string;
  tools: ReturnType<typeof listTools>;
  drag: boolean;
  dragging: boolean;
  onDrag: (on: boolean) => void;
  onMove: (task: Task, to: string) => void;
  onPatch: (task: Task, change: TaskPatch, said: string) => void;
  picked: boolean;
  onPick: (on: boolean, run: boolean) => void;
}) {
  const { tr, lang, due, day, num } = useFmt();
  const dateInput = useRef<HTMLInputElement>(null);
  const status = statusOf(project, task.status) ?? project.statuses[0];
  const tone = status.tone;
  const finished = tone === "done" || tone === "cancelled";
  // Exactly what the task's edit card allows (listTools: canEditTask), finished tasks included, like the card.
  const edit = tools.priority;
  const canMove = tools.status;
  const dueIn = task.due ? daysBetween(today, task.due) : undefined;
  const soon = !finished && dueIn !== undefined && dueIn >= 0 && dueIn <= 1;
  const p = PRIORITY[task.priority];
  const statusName = (s: typeof status) => (lang === "en" ? s.name_en : s.name);
  const nameOf = (u: User) => (lang === "en" && u.name_en ? u.name_en : u.name);
  const dueText = task.due ? ((late > 0 && !finished) || soon ? due(dueIn ?? 0) : day(task.due)) : "";
  const dueClass = cn("tl-chip", late > 0 && !finished ? "is-bad" : soon ? "is-soon" : "");

  return (
    <li
      className={cn("tl-row", late > 0 && !finished && "is-late", tone === "blocked" && "is-blocked", finished && "is-finished", picked && "is-picked", dragging && "is-dragging")}
      draggable={drag || undefined}
      onDragStart={(e) => {
        e.dataTransfer.effectAllowed = "move";
        e.dataTransfer.setData("text/plain", task.code);
        onDrag(true);
      }}
      onDragEnd={() => onDrag(false)}
    >
      <label className="tl-tick">
        <input
          type="checkbox"
          checked={picked}
          onChange={() => {}}
          onClick={(e) => onPick(!picked, e.shiftKey)}
          aria-label={tr(`حدّد ${task.code}`, `Tick ${task.code}`)}
        />
      </label>

      {/* The priority: a menu on its dot for someone who may edit the task. */}
      {edit ? (
        <label className={cn("tl-prio is-pick", `is-${task.priority}`)} title={tr(`الأولوية: ${p.ar} (غيّرها)`, `Priority: ${p.en} (change it)`)}>
          <span className="sr-only">{tr(`أولوية ${task.code}`, `${task.code} priority`)}</span>
          <select
            value={task.priority}
            onChange={(e) => {
              const next = e.target.value as Priority;
              onPatch(task, { priority: next }, tr(`الأولوية الآن ${PRIORITY[next].ar}`, `priority now ${PRIORITY[next].en}`));
            }}
          >
            {PRIORITIES.map((x) => (
              <option key={x} value={x}>
                {tr(PRIORITY[x].ar, PRIORITY[x].en)}
              </option>
            ))}
          </select>
        </label>
      ) : (
        <span className={cn("tl-prio", `is-${task.priority}`)} title={tr(`الأولوية: ${p.ar}`, `Priority: ${p.en}`)} aria-hidden="true" />
      )}

      <span className="flex min-w-0 shrink flex-col gap-1">
        <span className="flex min-w-0 items-baseline gap-2">
          {/* The whole row opens the task: this link's box covers it (tl-title::after), the chips sit above. */}
          <Link href={`/tasks/${task.id}`} className="tl-title" draggable={false}>
            {tone === "done" && <CircleCheck size={14} aria-hidden="true" className="me-1 inline-block -translate-y-px text-(--st-done-ink)" />}
            {tone === "cancelled" && <Ban size={13} aria-hidden="true" className="me-1 inline-block -translate-y-px text-(--st-cancelled-ink)" />}
            <span className={cn(tone === "cancelled" && "line-through decoration-(--st-cancelled-ink)/60")}>{task.title}</span>
            <span className="sr-only">{tr(`، الأولوية ${p.ar}`, `, ${p.en} priority`)}</span>
          </Link>
          <span className="tl-code" dir="ltr">
            {task.code}
          </span>
        </span>
        {task.blocked_reason && tone === "blocked" && (
          <span className="tl-reason">
            <b>{tr("سبب التوقف:", "Blocked:")}</b> {task.blocked_reason}
          </span>
        )}
      </span>

      <span className="tl-chips">
        {sortDate && <span className="tl-chip num">{sortDate}</span>}
        {task.priority === "high" && !finished && <span className="tl-chip is-bad">{tr("عاجلة", "Urgent")}</span>}
        {task.approval?.state === "pending" && (
          <span className="tl-chip is-accent">
            <ShieldCheck size={12} aria-hidden="true" />
            {tr("بانتظار الاعتماد", "Awaiting approval")}
          </span>
        )}
        {waiting > 0 && (
          <span className="tl-chip">
            <Link2 size={12} aria-hidden="true" />
            {tr(`تنتظر ${num(waiting)}`, `Waits for ${waiting}`)}
          </span>
        )}
        {task.subtasks_total > 0 && (
          <span className="tl-chip num" title={tr("المهام الفرعية المنجزة", "Sub-tasks done")}>
            {task.subtasks_done}/{task.subtasks_total}
          </span>
        )}
        {/* The due day: for an editor, a button that opens the date picker (a task with none gets a faint "Due day"). */}
        {edit ? (
          <span className="tl-date">
            <button
              type="button"
              onClick={() => {
                const el = dateInput.current;
                if (!el) return;
                if (typeof el.showPicker === "function") el.showPicker();
                else el.focus();
              }}
              className={cn(dueClass, "is-edit", !task.due && "is-empty")}
              title={task.due ? tr(`التسليم ${day(task.due)} (غيّره)`, `Due ${day(task.due)} (change it)`) : undefined}
              aria-label={task.due ? tr(`موعد تسليم ${task.code}: ${day(task.due)}، غيّره`, `${task.code} due ${day(task.due)}, change it`) : tr(`أضف موعد تسليم لـ ${task.code}`, `Add a due day to ${task.code}`)}
            >
              {task.due ? (
                dueText
              ) : (
                <>
                  <CalendarPlus size={12} aria-hidden="true" />
                  {tr("موعد", "Due")}
                </>
              )}
            </button>
            <input
              ref={dateInput}
              type="date"
              tabIndex={-1}
              aria-hidden="true"
              value={task.due ?? ""}
              min={task.start ?? undefined}
              onChange={(e) => {
                const v = e.target.value;
                if (v && v !== task.due) onPatch(task, { due: v }, tr(`التسليم الآن ${day(v)}`, `due ${day(v)}`));
              }}
            />
          </span>
        ) : (
          task.due && (
            <span className={dueClass} title={day(task.due)}>
              {dueText}
            </span>
          )
        )}
      </span>

      {/* The status: a menu that moves the task, for someone who may move it; just the name for anyone else. */}
      {canMove ? (
        <label className="tl-status" style={{ "--lane": `var(--st-${tone}-ink)` } as React.CSSProperties}>
          <span className="sr-only">{tr(`حالة ${task.code}`, `${task.code} status`)}</span>
          <select value={status.key} onChange={(e) => e.target.value !== status.key && onMove(task, e.target.value)}>
            {project.statuses.map((s) => (
              <option key={s.key} value={s.key}>
                {statusName(s)}
              </option>
            ))}
          </select>
          <ChevronDown size={13} aria-hidden="true" />
        </label>
      ) : (
        <span className="tl-status is-still" style={{ "--lane": `var(--st-${tone}-ink)` } as React.CSSProperties}>
          {statusName(status)}
        </span>
      )}

      {/* Who has it: for an editor, a menu on the face (the project's own people, or nobody). */}
      <span className="tl-people">
        {edit ? (
          <label className="tl-who" title={assignee ? tr(`${nameOf(assignee)} (غيّره)`, `${nameOf(assignee)} (change)`) : tr("أسندها لأحد", "Give it to someone")}>
            {assignee ? <Avatar user={assignee} size="sm" /> : <span className="tl-nobody" aria-hidden="true" />}
            <span className="sr-only">{tr(`المسؤول عن ${task.code}`, `${task.code} assignee`)}</span>
            <select
              value={task.assignee_id ?? ""}
              onChange={(e) => {
                const id = e.target.value ? Number(e.target.value) : null;
                const who = people.find((u) => u.id === id);
                onPatch(task, { assignee_id: id, helper_ids: cleanHelpers(task.helper_ids ?? [], id) }, who ? tr(`أُسندت إلى ${nameOf(who)}`, `given to ${nameOf(who)}`) : tr("بلا مسؤول الآن", "unassigned now"));
              }}
            >
              <option value="">{tr("بلا أحد", "Nobody")}</option>
              {people.map((u) => (
                <option key={u.id} value={u.id}>
                  {nameOf(u)}
                </option>
              ))}
              {/* Someone outside the project who already has it stays chosen. */}
              {assignee && !people.some((u) => u.id === assignee.id) && <option value={assignee.id}>{nameOf(assignee)}</option>}
            </select>
          </label>
        ) : assignee ? (
          <Avatar user={assignee} size="sm" />
        ) : (
          <span className="tl-nobody" title={tr("غير مُسندة", "Unassigned")} aria-label={tr("غير مُسندة", "Unassigned")} />
        )}
        {helpers.length > 0 && <HelperFaces people={helpers} />}
      </span>
    </li>
  );
}
