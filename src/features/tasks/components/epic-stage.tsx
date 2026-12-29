import { ArrowRight, CalendarDays, CheckCheck, CircleDot, ChevronLeft, ChevronRight, ExternalLink, Pencil, Plus } from "lucide-react";
import Link from "next/link";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import type { Project } from "@/features/projects";
import type { User } from "@/shared/api/types";
import { enN, G } from "@/shared/lib/count-words";
import { useFmt } from "@/shared/lib/i18n";
import { cn } from "@/shared/lib/utils";
import { Avatar, AvatarStack, errorText, LinkedText, Select, StatusPill, useToast } from "@/shared/ui";
import { tasksApi } from "../api";
import { EPIC_TASK_PAGE, epicColor, epicTone, epicStats, NO_EPIC, ratioArc, ringSpots, stepsOf, tasksOf } from "../epics";
import { canEditTask, canMoveTask, planMove, statusOf, urgentFirst } from "../rules";
import type { Epic, Subtask, Task } from "../types";
import { Ring } from "./epic-sky";
import { OpenDone } from "./open-done";
import { Subtasks } from "./subtasks";

/**
 * Inside one track (the second and third levels: track → its tasks → their sub-tasks). The track is the planet in the
 * middle with its progress; its tasks orbit it as smaller planets in their status colour, late first then by priority,
 * and each task's sub-tasks are its moons, lit when ticked. Pointing at a task shows its card; pressing it opens it in
 * the panel at the side: its status, people, day, a link to its full page and its sub-tasks as a checklist. With no
 * task chosen the panel tells the track's story (what it is about, its numbers, its owner, its people) with "edit" for
 * those who manage it and "add a task to this track". Eight tasks round it at a time, with pages. Escape goes back to
 * the project's tracks. On a phone the planets line up as rows and the panel follows them.
 */
export function EpicStage({
  epicKey,
  epics,
  project,
  tasks,
  subtasks,
  users,
  user,
  today,
  onBack,
  onEdit,
  onAddTask,
  onEditTask,
  onMove,
  onShowStatus,
  onChanged,
}: {
  /** The track's id, or NO_EPIC for the tasks in none. */
  epicKey: number;
  epics: Epic[];
  project: Project;
  tasks: Task[];
  /** Every sub-task of the project, or null when the server doesn't keep them yet (the counts show instead). */
  subtasks: Subtask[] | null;
  users: User[];
  user: User;
  today: string;
  onBack: () => void;
  onEdit?: (epic: Epic) => void;
  onAddTask?: (epicKey: number) => void;
  /** Opens the whole task in the edit window (every field), for those who may edit it. */
  onEditTask?: (task: Task) => void;
  /** Moves a task (useMoveTask: the same approval rules as the board). Used to complete a task whose steps are all done. */
  onMove?: (task: Task, to: string) => void;
  /** Shows the task in the project's Status view, among the tasks of its status (Yasser, 19 December 2026). */
  onShowStatus?: (task: Task) => void;
  onChanged: () => void;
}) {
  const { tr, lang, num, pct, day } = useFmt();
  const rtl = lang === "ar";
  const epic = epics.find((e) => e.id === epicKey);
  const byId = new Map(users.map((u) => [u.id, u]));
  const nameOf = (u: User) => (lang === "en" && u.name_en ? u.name_en : u.name);
  const toneOf = (t: Task) => statusOf(project, t.status)?.tone;
  const finished = (t: Task) => toneOf(t) === "done" || toneOf(t) === "cancelled";
  const mine = urgentFirst(tasksOf(epicKey, tasks, epics), today, finished);
  const stats = epicStats(mine, finished, today);
  const color = epic ? epicColor(epic.tone) : "var(--muted)";
  const title = epic ? epic.title : tr("بلا محور", "No track");

  // The completed tasks have their own place; in a track (or a project) that is over all of them show at once.
  const [over, setOver] = useState(false);
  const sorts = stats.open > 0 && project.state !== "done";
  const list = sorts ? mine.filter((t) => finished(t) === over) : mine;

  const [page, setPage] = useState(0);
  const pages = Math.max(1, Math.ceil(list.length / EPIC_TASK_PAGE));
  const at = Math.min(page, pages - 1);
  const shown = list.slice(at * EPIC_TASK_PAGE, at * EPIC_TASK_PAGE + EPIC_TASK_PAGE);
  const [taskId, setTaskId] = useState<number | null>(null);
  const chosen = mine.find((t) => t.id === taskId);

  // Escape: first lets go of the chosen task, then leaves the track (before the project closes: preventDefault).
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape" || e.defaultPrevented || document.querySelector("[role=dialog][aria-modal=true], dialog[open]")) return;
      e.preventDefault();
      if (taskId !== null) setTaskId(null);
      else onBack();
    };
    // Capture: before the project's own Escape (added earlier, it would close the whole project first).
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [taskId, onBack]);

  const stage = useRef<HTMLDivElement>(null);
  const [w, setW] = useState(0);
  useLayoutEffect(() => {
    const el = stage.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setW(el.clientWidth));
    ro.observe(el);
    setW(el.clientWidth);
    return () => ro.disconnect();
  }, []);
  const h = 600;
  const rx = Math.max(200, Math.min(w * 0.38, 330));
  const ry = 210;
  const spots = ringSpots(shown.length, rx, ry, shown.length === 2 ? 0 : -90);
  const owner = epic?.owner_id ? byId.get(epic.owner_id) : undefined;
  const people = stats.people.flatMap((id) => byId.get(id) ?? []);

  return (
    <div className="ep ep-in">
      <div className="ep-crumb">
        <button type="button" onClick={onBack} className="pos-back">
          <ArrowRight size={15} aria-hidden="true" className="ltr:rotate-180" />
          {tr("كل المحاور", "All tracks")}
        </button>
        <span className="ep-crumb-here" data-track={epic?.id} style={{ "--ep": color } as React.CSSProperties}>
          <i aria-hidden="true" />
          {epic && (
            <span dir="ltr" className="num">
              {epic.code}
            </span>
          )}
          <b dir="auto">{title}</b>
        </span>
        {sorts && (
          <OpenDone
            label={tr("المهام", "Tasks")}
            open={stats.open}
            done={stats.done}
            showsDone={over}
            onChange={(v) => {
              setOver(v);
              setPage(0);
              setTaskId(null);
            }}
          />
        )}
      </div>

      <div className="ep-split">
        <div ref={stage} className="ep-sky" style={{ "--ep-h": `${h}px` } as React.CSSProperties}>
          {w > 0 && (
            <svg aria-hidden="true" className="ep-lines" width={w} height={h} viewBox={`${-w / 2} ${-h / 2} ${w} ${h}`} style={rtl ? { transform: "scaleX(-1)" } : undefined}>
              <ellipse cx={0} cy={0} rx={rx} ry={ry} className="ep-orbit" />
              {spots.map((s, i) => (
                <line key={shown[i].id} x1={0} y1={0} x2={s.x} y2={s.y} className={cn("ep-line", shown[i].id === taskId && "is-lit")} style={{ "--i": i } as React.CSSProperties} />
              ))}
            </svg>
          )}

          {/* The track in the middle. */}
          <div className="ep-core is-epic" data-tone={epic ? epicTone(epic.tone) : undefined} style={{ "--ep": color } as React.CSSProperties} role="img" aria-label={tr(`${title}: أُنجز ${pct(stats.ratio)}`, `${title}: ${pct(stats.ratio)} done`)}>
            <Ring size={136} ratio={stats.ratio} color={color} />
            <span className="ep-core-ball num">{pct(stats.ratio)}</span>
            <span className="ep-core-name" dir="auto">
              {title}
            </span>
            <span className="ep-core-meta num">
              {tr(`${num(stats.done)} من ${num(stats.total)} منجزة`, `${stats.done} of ${stats.total} done`)}
            </span>
          </div>

          <ul className="ep-planets" aria-label={tr(`مهام ${title}`, `${title} tasks`)}>
            {shown.map((t, i) => {
              const s = spots[i] ?? { x: 0, y: 0 };
              const tone = toneOf(t);
              const st = statusOf(project, t.status);
              const who = t.assignee_id ? byId.get(t.assignee_id) : undefined;
              const steps = subtasks ? stepsOf(t.id, subtasks) : [];
              const total = subtasks ? steps.length : t.subtasks_total;
              const done = subtasks ? steps.filter((x) => x.done).length : t.subtasks_done;
              const late = !finished(t) && !!t.due && t.due < today;
              const size = 54;
              const moons = ringSpots(Math.min(total, 12), size / 2 + 11, size / 2 + 11);
              const cardId = `ep-task-${t.id}`;
              return (
                <li
                  key={t.id}
                  className={cn("ep-body is-task", s.y > 40 && "is-low", t.id === taskId && "is-lit")}
                  style={{ "--x": `${rtl ? -s.x : s.x}px`, "--y": `${s.y}px`, "--ep": tone ? `var(--st-${tone}-ink)` : "var(--accent)", "--sz": `${size}px`, "--i": i } as React.CSSProperties}
                >
                  <button type="button" className="ep-planet" data-task={t.id} aria-pressed={t.id === taskId} onClick={() => setTaskId(t.id === taskId ? null : t.id)} aria-describedby={cardId}>
                    <span className="ep-ball" aria-hidden="true">
                      {/* Its sub-tasks as moons: lit when ticked. */}
                      {moons.map((m, k) => (
                        <b key={k} className={cn("ep-moon", k < done && "is-on")} style={{ "--mx": `${m.x}px`, "--my": `${m.y}px` } as React.CSSProperties} />
                      ))}
                      <i className={cn(`is-${t.priority}`)} />
                    </span>
                    <span className="ep-name" dir="auto">
                      {t.title}
                    </span>
                    <span className="ep-meta num">
                      <span dir="ltr">{t.code}</span>
                      {total > 0 && <span>{`${num(done)}/${num(total)}`}</span>}
                      {late && <b className="ep-late">{tr("متأخرة", "Late")}</b>}
                    </span>
                  </button>
                  <div id={cardId} role="tooltip" className="ep-card">
                    <p className="ep-card-kicker">
                      <span dir="ltr" className="num">
                        {t.code}
                      </span>
                      {st && <StatusPill status={st} />}
                    </p>
                    <b className="ep-card-title" dir="auto">
                      {t.title}
                    </b>
                    {t.description && (
                      <span className="ep-card-text" dir="auto">
                        {t.description}
                      </span>
                    )}
                    {total > 0 && (
                      <span className="ep-card-bar" aria-hidden="true">
                        <i style={{ inlineSize: `${(done / total) * 100}%` }} />
                      </span>
                    )}
                    <span className="ep-card-stats is-three">
                      <span>
                        <b className="num">{total ? `${num(done)}/${num(total)}` : "—"}</b>
                        {tr("فرعية", "Sub-tasks")}
                      </span>
                      <span className={cn(late && "is-bad")}>
                        <b className="num">{t.due ? day(t.due) : "—"}</b>
                        {tr("التسليم", "Due")}
                      </span>
                      <span>
                        <b>{tr(t.priority === "high" ? "عالية" : t.priority === "medium" ? "متوسطة" : "منخفضة", t.priority === "high" ? "High" : t.priority === "medium" ? "Medium" : "Low")}</b>
                        {tr("الأولوية", "Priority")}
                      </span>
                    </span>
                    {who && (
                      <span className="ep-card-people">
                        <span className="ep-card-owner">
                          <Avatar user={who} size="sm" />
                          <span>
                            <small>{tr("المسؤول", "Assignee")}</small>
                            {nameOf(who)}
                          </span>
                        </span>
                      </span>
                    )}
                    <span className="ep-card-hint">{tr("اضغط لعرض المهام الفرعية", "Press to see its sub-tasks")}</span>
                  </div>
                </li>
              );
            })}
          </ul>

          {mine.length === 0 && <p className="ep-empty">{tr("لا مهام في هذا المحور بعد.", "No tasks in this track yet.")}</p>}

          <div className="ep-foot">
            {onAddTask && (
              <button type="button" className="ep-add" onClick={() => onAddTask(epicKey)}>
                <Plus size={15} aria-hidden="true" />
                {epicKey === NO_EPIC ? tr("مهمة جديدة", "New task") : tr("أضف مهمة للمحور", "Task in this track")}
              </button>
            )}
            {pages > 1 && (
              <div className="ob-pager">
                <button type="button" onClick={() => setPage(at - 1)} disabled={at === 0} aria-label={tr("الصفحة السابقة", "Previous page")}>
                  {rtl ? <ChevronRight size={15} aria-hidden="true" /> : <ChevronLeft size={15} aria-hidden="true" />}
                </button>
                <span className="num">{tr(`${num(at + 1)} من ${num(pages)}`, `${at + 1} of ${pages}`)}</span>
                <button type="button" onClick={() => setPage(at + 1)} disabled={at === pages - 1} aria-label={tr("الصفحة التالية", "Next page")}>
                  {rtl ? <ChevronLeft size={15} aria-hidden="true" /> : <ChevronRight size={15} aria-hidden="true" />}
                </button>
              </div>
            )}
          </div>
        </div>

        <aside className="ob-panel ep-panel" aria-live="polite" key={chosen ? `t${chosen.id}` : `e${epicKey}`} style={{ "--lane": chosen ? `var(--st-${toneOf(chosen) ?? "todo"}-ink)` : color } as React.CSSProperties}>
          {chosen ? (
            <TaskSide task={chosen} project={project} user={user} users={users} subtasks={subtasks} epics={epics} today={today} onChanged={onChanged} onEdit={onEditTask} onMove={onMove} onStatus={onShowStatus} />
          ) : (
            <>
              <p className="ob-kicker">
                {epic ? (
                  <span dir="ltr" className="num">
                    {epic.code}
                  </span>
                ) : (
                  tr("مهام بلا محور", "Tasks in no track")
                )}
              </p>
              <h2 className="ob-title" dir="auto">
                {title}
              </h2>
              {epic?.description && (
                <p className="ep-text" dir="auto">
                  <LinkedText text={epic.description} />
                </p>
              )}
              <div className="ep-panel-big">
                <svg viewBox="0 0 64 64" aria-hidden="true">
                  <circle cx="32" cy="32" r="27" className="ep-ring-track" />
                  {stats.ratio > 0 && <path d={ratioArc(32, 27, stats.ratio)} className="ep-ring-done" style={{ stroke: `var(--ep-line, ${color})` }} />}
                </svg>
                <span>
                  <b className="num">{pct(stats.ratio)}</b>
                  {tr(`منجز ${num(stats.done)} من ${num(stats.total)}`, `${stats.done} of ${enN(stats.total, G.task)} done`)}
                </span>
              </div>
              <div className="ep-card-stats ep-panel-stats">
                <span>
                  <b className="num">{num(stats.open)}</b>
                  {tr("مفتوحة", "Open")}
                </span>
                <span className={cn(stats.late > 0 && "is-bad")}>
                  <b className="num">{num(stats.late)}</b>
                  {tr("متأخرة", "Late")}
                </span>
                <span>
                  <b className="num">
                    {num(stats.subDone)}/{num(stats.subTotal)}
                  </b>
                  {tr("فرعية", "Sub-tasks")}
                </span>
                <span>
                  <b className="num">{epic?.due ? day(epic.due) : "—"}</b>
                  {tr("الانتهاء", "Ends")}
                </span>
              </div>
              {owner && (
                <p className="ep-card-owner">
                  <Avatar user={owner} size="sm" />
                  <span>
                    <small>{tr("المسؤول", "Owner")}</small>
                    {nameOf(owner)}
                  </span>
                </p>
              )}
              {people.length > 0 && (
                <div className="flex items-center gap-2 text-xs text-muted">
                  <AvatarStack users={people} max={6} />
                  {tr("الفريق", "Working on it")}
                </div>
              )}
              {epic?.start && epic.due && (
                <p className="flex items-center gap-1.5 text-xs text-muted">
                  <CalendarDays size={13} aria-hidden="true" />
                  <span className="num">{`${day(epic.start)} – ${day(epic.due)}`}</span>
                </p>
              )}
              <p className="text-xs text-muted">{epicKey === NO_EPIC ? tr("اختر مهمة لتضيفها إلى محور.", "Choose a task to put it in a track.") : tr("اختر مهمة لعرض مهامها الفرعية.", "Choose a task to see its sub-tasks.")}</p>
              {epic && onEdit && (
                <button type="button" className="ep-edit" onClick={() => onEdit(epic)}>
                  <Pencil size={14} aria-hidden="true" />
                  {tr("عدّل المحور", "Edit the track")}
                </button>
              )}
            </>
          )}
        </aside>
      </div>
    </div>
  );
}

/** The chosen task in the panel: where it stands, its person and day, its full page, and its sub-tasks. */
function TaskSide({ task, project, user, users, subtasks, epics, today, onChanged, onEdit, onMove, onStatus }: { task: Task; project: Project; user: User; users: User[]; subtasks: Subtask[] | null; epics: Epic[]; today: string; onChanged: () => void; onEdit?: (task: Task) => void; onMove?: (task: Task, to: string) => void; onStatus?: (task: Task) => void }) {
  const { tr, lang, day } = useFmt();
  const st = statusOf(project, task.status);
  const who = task.assignee_id ? users.find((u) => u.id === task.assignee_id) : undefined;
  const late = st?.tone !== "done" && st?.tone !== "cancelled" && !!task.due && task.due < today;
  // Every step ticked and the task still open: offer to complete it (Yasser, 19 December 2026). The same move as the
  // board, so someone who may not finish it alone sends it for approval instead.
  const doneKey = project.statuses.find((x) => x.tone === "done")?.key;
  const allSteps = task.subtasks_total > 0 && task.subtasks_done >= task.subtasks_total;
  const plan = doneKey && allSteps && st?.tone !== "done" && st?.tone !== "cancelled" ? planMove(user, project, task, doneKey) : null;
  const waiting = !!doneKey && task.approval?.state === "pending" && task.approval.to === doneKey;
  // Put the task in a track, move it to another or take it out (Yasser, 19 December 2026), for who may edit it.
  const toast = useToast();
  const [placing, setPlacing] = useState(false);
  const current = task.epic_id && epics.some((e) => e.id === task.epic_id) ? task.epic_id : NO_EPIC;
  const place = async (to: number) => {
    if (to === current) return;
    setPlacing(true);
    try {
      await tasksApi.updateTask(task.id, { epic_id: to === NO_EPIC ? null : to });
      const name = epics.find((e) => e.id === to)?.title;
      toast(name ? tr(`نُقلت ${task.code} إلى محور «${name}».`, `${task.code} moved to the "${name}" track.`) : tr(`أُخرجت ${task.code} من المحور.`, `${task.code} taken out of its track.`), "success");
      onChanged();
    } catch (e) {
      toast(errorText(e, tr), "danger");
    } finally {
      setPlacing(false);
    }
  };
  return (
    <>
      <p className="ob-kicker">
        <span dir="ltr" className="num">
          {task.code}
        </span>
        {st && <StatusPill status={st} />}
      </p>
      <h2 className="ob-title" dir="auto">
        {task.title}
      </h2>
      {task.description && (
        <p className="ep-text" dir="auto">
          <LinkedText text={task.description} />
        </p>
      )}
      <div className="ep-card-stats ep-panel-stats is-three">
        <span>
          {who ? <Avatar user={who} size="sm" /> : <b>—</b>}
          {who ? (lang === "en" && who.name_en ? who.name_en : who.name) : tr("بلا مسؤول", "Unassigned")}
        </span>
        <span className={cn(late && "is-bad")}>
          <b className="num">{task.due ? day(task.due) : "—"}</b>
          {tr("التسليم", "Due")}
        </span>
        <span>
          <b>{tr(task.priority === "high" ? "عالية" : task.priority === "medium" ? "متوسطة" : "منخفضة", task.priority === "high" ? "High" : task.priority === "medium" ? "Medium" : "Low")}</b>
          {tr("الأولوية", "Priority")}
        </span>
      </div>
      {/* Its status, changed right here (Yasser, 22 December 2026): the same move as the board, so blocking or cancelling
          asks why, and finishing it may ask for approval. */}
      {onMove && canMoveTask(user, project, task) && project.state !== "done" && (
        <label className="ep-place is-status">
          <span>{tr("الحالة", "Status")}</span>
          <Select value={task.status} onChange={(e) => onMove(task, e.target.value)} aria-label={tr("حالة المهمة", "The task's status")}>
            {project.statuses.map((x) => (
              <option key={x.key} value={x.key}>
                {lang === "en" ? x.name_en : x.name}
              </option>
            ))}
          </Select>
        </label>
      )}
      {canEditTask(user, project, task) && epics.length > 0 && (
        <label className="ep-place">
          <span>{tr("المحور", "Track")}</span>
          <Select value={current} disabled={placing} onChange={(e) => void place(Number(e.target.value))} aria-label={tr("محور المهمة", "The task's track")}>
            <option value={NO_EPIC}>{tr("بلا محور", "No track")}</option>
            {epics.map((e) => (
              <option key={e.id} value={e.id}>
                {e.title}
              </option>
            ))}
          </Select>
        </label>
      )}
      {subtasks ? (
        <Subtasks task={task} project={project} user={user} users={users} list={stepsOf(task.id, subtasks)} onChanged={onChanged} />
      ) : (
        task.subtasks_total > 0 && <p className="text-sm text-muted num">{tr(`المهام الفرعية: ${task.subtasks_done}/${task.subtasks_total}`, `Sub-tasks: ${task.subtasks_done}/${task.subtasks_total}`)}</p>
      )}
      {onMove && doneKey && (plan === "move" || plan === "request_approval" || (allSteps && waiting)) && (
        <div className="ep-finish" role="status">
          <CheckCheck size={18} aria-hidden="true" />
          <p>
            <b>{tr("أُنجزت كل المهام الفرعية", "Every sub-task is done")}</b>
            {waiting ? tr("بانتظار اعتماد الإكمال.", "Waiting for approval to complete.") : tr("هل انتهت المهمة؟", "Is the task finished?")}
          </p>
          {!waiting && (
            <button type="button" className="ep-finish-btn" onClick={() => onMove(task, doneKey)}>
              {plan === "request_approval" ? tr("اطلب اعتماد الإكمال", "Ask to complete") : tr("اجعلها مكتملة", "Mark complete")}
            </button>
          )}
        </div>
      )}
      <div className="ep-task-actions">
        {onEdit && canEditTask(user, project, task) && (
          <button type="button" className="ep-edit-task" onClick={() => onEdit(task)}>
            <Pencil size={14} aria-hidden="true" />
            {tr("عرض كامل وتعديل", "Full view and edit")}
          </button>
        )}
        {onStatus && (
          <button type="button" className="ob-open ep-open" onClick={() => onStatus(task)}>
            <CircleDot size={14} aria-hidden="true" />
            {tr("اعرضها في الحالة", "Show it in Status")}
          </button>
        )}
        <Link href={`/tasks/${task.id}`} className="ob-open ep-open">
          <ExternalLink size={14} aria-hidden="true" />
          {tr("افتح صفحة المهمة", "Open the task's page")}
        </Link>
      </div>
    </>
  );
}
