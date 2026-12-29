import {
  ArrowUpLeft,
  Ban,
  ChevronLeft,
  ChevronRight,
  Circle,
  CircleCheck,
  CircleDashed,
  CircleDot,
  Eye,
  Flag,
  FlaskConical,
  Link2,
  type LucideIcon,
  OctagonPause,
  Plus,
  ShieldCheck,
  UsersRound,
} from "lucide-react";
import Link from "next/link";
import { useLayoutEffect, useRef, useState } from "react";
import { lateDays, type Project } from "@/features/projects";
import type { StatusTone, User } from "@/shared/api/types";
import { useFmt } from "@/shared/lib/i18n";
import { cn, daysBetween } from "@/shared/lib/utils";
import { Avatar, PRIORITY } from "@/shared/ui";
import { arcPoints, arcRange, cardCenters, curve, ORBIT, ORBIT_PAGE, pages, stageHeight } from "../orbit-layout";
import { canMoveTask, latestFirst, movedAt, openDependencies, statusOf, urgentFirst } from "../rules";
import { readSort, sortTasks, type SortKey } from "../task-sort";
import type { Task } from "../types";
import { HelperFaces } from "./helper-faces";
import { groupTasks, type ListGroup, type TaskGroup } from "./task-list";

const isClosed = (tone?: StatusTone) => tone === "done" || tone === "cancelled";

const TONE_ICON: Record<StatusTone, LucideIcon> = {
  new: CircleDashed,
  todo: Circle,
  progress: CircleDot,
  review: Eye,
  testing: FlaskConical,
  done: CircleCheck,
  blocked: OctagonPause,
  cancelled: Ban,
};

/**
 * The project as an orbit (Yasser, 19 December 2026, the "Control AI Policy Platform" reference: "when pressing on a
 * project I want this to show as the new window of task management… all the features of the old one, in this form").
 *
 * The reference maps a law at the centre of a universe: a glowing orb, lines that grow to a column of counted cards,
 * the chosen card lit, a fan of thin curves sweeping to an arc of items with small chips, and a panel that slides in
 * with the chosen item's details, a big number, a grid of four facts and an input at the bottom. Here:
 * - the orb is the project (its progress round it, its name written on its ring);
 * - the cards are its tasks' groups (by status, person or phase, like the list), each with its count;
 * - the arc is the chosen group's tasks (paged, 10 at a time), each with its priority, code, due day and person;
 * - the panel is the chosen task (its status, the move menu, sub-tasks as a bar, four facts, Open) or, with none
 *   chosen, the group (its share of the project and what in it needs a decision);
 * - the input at the bottom adds a task (the same window as "New task").
 * A task can also be dragged onto a status card to move it (the same move as the board's). The search, the filters
 * and the other views stay above it on the page. Below a wide screen the same parts stack: cards in a row, the tasks
 * as a list, then the panel.
 */
export function TaskOrbit({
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
  onAdd,
  start,
}: {
  project: Project;
  tasks: Task[];
  allTasks: Task[];
  users: User[];
  user: User;
  today: string;
  group: ListGroup;
  /** A group's tasks by this date; "" keeps the usual order (the most urgent first). */
  sort?: SortKey;
  /** Only one state was asked for: the group that has those tasks is the lit one. */
  oneStatus?: boolean;
  onMove: (task: Task, to: string) => void;
  /** Opens the new-task window with this title (when this person may add tasks). */
  onAdd?: (title: string) => void;
  /** Opens on this task, in its group (from a track's task: "show it in Status", 19 December 2026). */
  start?: Task;
}) {
  const { tr, lang, num, pct, day, due } = useFmt();
  const rtl = lang !== "en";
  const byId = new Map(users.map((u) => [u.id, u]));
  const nameOf = (u: User) => (lang === "en" && u.name_en ? u.name_en : u.name);
  const all = groupTasks(project, tasks, group, byId, nameOf, tr, lang);
  // A status stays even when empty (the flow reads whole); an empty person or phase says nothing.
  const groups = all.filter((g) => group === "status" || g.tasks.length > 0);

  // The group lit at first: the work in hand (in progress), else the first with tasks.
  const firstKey = (groups.find((g) => g.tone === "progress" && g.tasks.length) ?? groups.find((g) => g.tasks.length && !g.finished) ?? groups[0])?.key;
  const [chosenKey, setChosenKey] = useState<string | undefined>(start?.status);
  const pressed = groups.find((g) => g.key === chosenKey);
  const lit = (oneStatus && groups.find((g) => g.tasks.length)) || groups.find((g) => g.key === firstKey);
  const chosen = pressed && (pressed.tasks.length || !oneStatus) ? pressed : lit;
  const byDate = readSort(sort);
  // Finished work: the latest first; open work: the late, then the most important, then the nearest due.
  const list = chosen ? (byDate ? sortTasks(chosen.tasks, byDate, () => project) : chosen.finished ? latestFirst(chosen.tasks) : urgentFirst(chosen.tasks, today, (t) => isClosed(statusOf(project, t.status)?.tone))) : [];
  // The page the starting task is on (its group's list, in the same order).
  const [page, setPage] = useState(() => Math.max(0, Math.floor(list.findIndex((t) => t.id === start?.id) / ORBIT_PAGE)));
  const [taskId, setTaskId] = useState<number | null>(start?.id ?? null);
  const task = list.find((t) => t.id === taskId);
  const lastPage = pages(list.length) - 1;
  const at = Math.min(page, lastPage);
  const onPage = list.slice(at * ORBIT_PAGE, at * ORBIT_PAGE + ORBIT_PAGE);

  // Another order starts at its first page.
  const [seenSort, setSeenSort] = useState(sort);
  if (seenSort !== sort) {
    setSeenSort(sort);
    setPage(0);
  }

  const choose = (key: string) => {
    setChosenKey(key);
    setPage(0);
    setTaskId(null);
  };

  // The stage's width, for the arc (the drawing follows the window).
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

  const h = stageHeight(groups.length);
  const ys = cardCenters(groups.length, h);
  const chosenIndex = groups.findIndex((g) => g.key === chosen?.key);
  const cardY = ys[chosenIndex] ?? h / 2;
  const { x0, x1 } = arcRange(w || 1100);
  const pts = arcPoints(onPage.length, h, x0, x1);
  const cardEnd = ORBIT.cardX + ORBIT.cardW;

  // Dragging a task onto a status card moves it (the same move as the board's: a reason for blocked, an approval for done).
  const [dragId, setDragId] = useState<number | null>(null);
  const [over, setOver] = useState<string | null>(null);
  const dragTask = dragId === null ? undefined : allTasks.find((t) => t.id === dragId);

  const done = allTasks.filter((t) => statusOf(project, t.status)?.tone === "done").length;
  const ratio = allTasks.length ? done / allTasks.length : 0;
  const name = lang === "en" && project.name_en ? project.name_en : project.name;
  // Written twice round the ring, stretched to fit it exactly (a run that overflows the circle would not show).
  const ring = `${project.code} · ${name} · `.repeat(2);

  if (!groups.length) return <p className="tl-empty">{tr("لا توجد مهام هنا بعد.", "No tasks here yet.")}</p>;

  return (
    <div className="ob-room">
      <div className="ob" style={{ "--ob-h": `${h}px` } as React.CSSProperties}>
        <div ref={stage} className="ob-stage">
          {/* The lines: from the orb to every card, and from the chosen card to each of its tasks. Mirrored in Arabic. */}
          {w > 0 && (
            <svg aria-hidden="true" className="ob-lines" width={w} height={h} viewBox={`0 0 ${w} ${h}`} style={rtl ? { transform: "scaleX(-1)" } : undefined}>
              <circle cx={ORBIT.orbX} cy={h / 2} r={Math.min(h * 0.47, 290)} className="ob-halo" />
              {ys.map((y, i) => (
                <path
                  key={`c${groups[i].key}`}
                  d={curve({ x: ORBIT.orbX + ORBIT.orbR + 6, y: h / 2 }, { x: ORBIT.cardX, y })}
                  className={cn("ob-line", i === chosenIndex && "is-lit")}
                  pathLength={1}
                  style={{ "--i": i } as React.CSSProperties}
                />
              ))}
              {/* Each new choice draws its fan again (it grows out of the card). */}
              <g key={`${chosen?.key}-${at}`}>
                {pts.map((p, i) => (
                  <path key={onPage[i].id} d={curve({ x: cardEnd, y: cardY }, p, 0.42)} className={cn("ob-fan", onPage[i].id === taskId && "is-lit")} pathLength={1} style={{ "--i": i } as React.CSSProperties} />
                ))}
                {/* A few lights run from the card along the fan. */}
                {pts.slice(0, 3).map((p, i) => (
                  <circle key={`d${i}`} r={2.4} className="ob-spark">
                    <animateMotion dur={`${2.6 + i * 0.7}s`} begin={`${0.6 + i * 0.5}s`} repeatCount="indefinite" path={curve({ x: cardEnd, y: cardY }, pts[(i * 5 + 2) % pts.length] ?? p, 0.42)} />
                  </circle>
                ))}
              </g>
            </svg>
          )}

          {/* The project: an orb with its progress round it and its name on its ring. */}
          <div className="ob-orb" style={{ "--y": `${h / 2}px` } as React.CSSProperties}>
            <p className="ob-orb-name">
              <span dir="auto">{name}</span>
              <span className="num">{tr(`${num(done)} من ${num(allTasks.length)} منجزة`, `${done} of ${allTasks.length} done`)}</span>
            </p>
            <div className="ob-orb-body" role="img" aria-label={tr(`إنجاز المشروع ${pct(ratio)}`, `Project ${pct(ratio)} done`)}>
              <svg viewBox="0 0 140 140" aria-hidden="true" className="ob-orb-ring is-turning">
                <defs>
                  <path id={`ob-ring-${project.id}`} d="M70 70 m-62 0 a62 62 0 1 1 124 0 a62 62 0 1 1 -124 0" />
                </defs>
                <text direction="ltr">
                  <textPath textLength={382} lengthAdjust="spacing" href={`#ob-ring-${project.id}`}>{ring}</textPath>
                </text>
              </svg>
              <svg viewBox="0 0 140 140" aria-hidden="true" className="ob-orb-ring">
                <circle cx="70" cy="70" r="54" className="ob-orb-track" />
                <circle cx="70" cy="70" r="54" className="ob-orb-done" pathLength={100} strokeDasharray={`${Math.round(ratio * 100)} 100`} />
              </svg>
              <span className="ob-orb-core num">{pct(ratio)}</span>
            </div>
            <p className="ob-orb-chips">
              <span dir="ltr">{project.code}</span>
            </p>
          </div>

          {/* The groups: a card each, its count large; the chosen one is lit. */}
          <ul className="ob-cards" aria-label={tr("مجموعات المهام", "Task groups")}>
            {groups.map((g, i) => {
              const Icon = g.tone ? TONE_ICON[g.tone] : group === "phase" ? Flag : UsersRound;
              const lit = g.key === chosen?.key;
              const late = g.tasks.filter((t) => lateDays(project, t, today) > 0).length;
              const canDrop = group === "status" && !!dragTask && dragTask.status !== g.key;
              return (
                <li key={g.key} style={{ "--y": `${ys[i]}px`, "--lane": g.tone ? `var(--st-${g.tone}-ink)` : "var(--accent)", "--i": i } as React.CSSProperties}>
                  <button
                    type="button"
                    aria-pressed={lit}
                    onClick={() => choose(g.key)}
                    className={cn("ob-card", lit && "is-lit", over === g.key && "is-over")}
                    onDragOver={(e) => {
                      if (!canDrop) return;
                      e.preventDefault();
                      if (over !== g.key) setOver(g.key);
                    }}
                    onDragLeave={() => setOver((o) => (o === g.key ? null : o))}
                    onDrop={(e) => {
                      e.preventDefault();
                      setOver(null);
                      if (canDrop && dragTask) onMove(dragTask, g.key);
                      setDragId(null);
                    }}
                  >
                    <span className="ob-card-top">
                      {g.person ? <Avatar user={g.person} size="sm" /> : <Icon size={14} aria-hidden="true" className="ob-card-icon" />}
                      <span className="ob-card-count num">{num(g.tasks.length)}</span>
                    </span>
                    <span className="ob-card-name">
                      <span className="truncate">{g.name}</span>
                      {late > 0 && !g.finished && <span className="ob-card-late num">{tr(`${num(late)} متأخرة`, `${late} late`)}</span>}
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>

          {/* The chosen group's tasks on the arc. */}
          <ul className="ob-tasks" aria-label={chosen ? tr(`مهام ${chosen.name}`, `${chosen.name} tasks`) : undefined} key={`${chosen?.key}-${at}`}>
            {onPage.length === 0 && <li className="ob-none">{tr("لا مهام في هذه المجموعة.", "No tasks in this group.")}</li>}
            {onPage.map((t, i) => {
              const p = pts[i];
              const late = lateDays(project, t, today);
              const st = statusOf(project, t.status);
              const finished = st?.tone === "done" || st?.tone === "cancelled";
              const dueIn = t.due ? daysBetween(today, t.due) : undefined;
              const who = t.assignee_id ? byId.get(t.assignee_id) : undefined;
              return (
                <li key={t.id} style={{ "--x": `${p?.x ?? 0}px`, "--y": `${p?.y ?? 0}px`, "--i": i } as React.CSSProperties}>
                  <button
                    type="button"
                    aria-pressed={t.id === taskId}
                    onClick={() => setTaskId(t.id === taskId ? null : t.id)}
                    draggable={group === "status" && canMoveTask(user, project, t)}
                    onDragStart={(e) => {
                      e.dataTransfer.effectAllowed = "move";
                      e.dataTransfer.setData("text/plain", t.code);
                      setDragId(t.id);
                    }}
                    onDragEnd={() => {
                      setDragId(null);
                      setOver(null);
                    }}
                    className={cn("ob-task", t.id === taskId && "is-lit", late > 0 && !finished && "is-late")}
                  >
                    <span className={cn("ob-dot", `is-${t.priority}`)} aria-hidden="true" />
                    <span className="ob-task-title" dir="auto">
                      {t.title}
                    </span>
                    <span className="ob-task-chips">
                      <span className="ob-chip" dir="ltr">
                        {t.code}
                      </span>
                      {t.due && <span className={cn("ob-chip", late > 0 && !finished ? "is-bad" : dueIn !== undefined && dueIn >= 0 && dueIn <= 1 && !finished ? "is-soon" : "")}>{late > 0 && !finished ? due(-late) : day(t.due)}</span>}
                      {t.subtasks_total > 0 && <span className="ob-chip num">{t.subtasks_done}/{t.subtasks_total}</span>}
                      {t.approval?.state === "pending" && <ShieldCheck size={12} aria-label={tr("بانتظار الاعتماد", "Awaiting approval")} className="text-accent" />}
                      {who && <span className="ob-chip is-face">{nameOf(who).split(" ")[0]}</span>}
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
          {lastPage > 0 && (
            <div className="ob-pager">
              <button type="button" onClick={() => setPage(at - 1)} disabled={at === 0} aria-label={tr("الصفحة السابقة", "Previous page")}>
                {rtl ? <ChevronRight size={15} aria-hidden="true" /> : <ChevronLeft size={15} aria-hidden="true" />}
              </button>
              <span className="num">{tr(`${num(at + 1)} من ${num(lastPage + 1)}`, `${at + 1} of ${lastPage + 1}`)}</span>
              <button type="button" onClick={() => setPage(at + 1)} disabled={at === lastPage} aria-label={tr("الصفحة التالية", "Next page")}>
                {rtl ? <ChevronLeft size={15} aria-hidden="true" /> : <ChevronRight size={15} aria-hidden="true" />}
              </button>
            </div>
          )}
        </div>

        <aside className="ob-panel" aria-live="polite" key={task ? `t${task.id}` : `g${chosen?.key}`}>
          {task ? (
            <TaskSide task={task} project={project} allTasks={allTasks} users={users} user={user} today={today} onMove={onMove} />
          ) : chosen ? (
            <GroupSide g={chosen} project={project} total={allTasks.length} today={today} />
          ) : null}
          {onAdd && <QuickAdd onAdd={onAdd} />}
        </aside>
      </div>
    </div>
  );
}

/** The chosen task: what it is, where it stands, a move, its sub-tasks as a bar and four facts. */
function TaskSide({ task, project, allTasks, users, user, today, onMove }: { task: Task; project: Project; allTasks: Task[]; users: User[]; user: User; today: string; onMove: (task: Task, to: string) => void }) {
  const { tr, lang, num, pct, day, due, ago } = useFmt();
  const status = statusOf(project, task.status) ?? project.statuses[0];
  const Icon = TONE_ICON[status.tone];
  const finished = status.tone === "done" || status.tone === "cancelled";
  const late = lateDays(project, task, today);
  const dueIn = task.due ? daysBetween(today, task.due) : undefined;
  const byId = new Map(users.map((u) => [u.id, u]));
  const who = task.assignee_id ? byId.get(task.assignee_id) : undefined;
  const helpers = (task.helper_ids ?? []).flatMap((id) => byId.get(id) ?? []);
  const waits = openDependencies(project, task, allTasks);
  const p = PRIORITY[task.priority];
  const statusName = (s: typeof status) => (lang === "en" ? s.name_en : s.name);
  const hasSubs = task.subtasks_total > 0;
  return (
    <div className="ob-side" style={{ "--lane": `var(--st-${status.tone}-ink)` } as React.CSSProperties}>
      <p className="ob-kicker">
        <Icon size={14} aria-hidden="true" />
        {statusName(status)}
        <span aria-hidden="true">·</span>
        <span dir="ltr">{task.code}</span>
      </p>
      {/* h2: the panel sits right under the page title (h1), with no section heading between. */}
      <h2 className="ob-title" dir="auto">
        {task.title}
      </h2>
      <div className="ob-row">
        <span className={cn("ob-badge", task.priority === "high" && "is-bad")}>{tr(p.ar, p.en)}</span>
        <span className="ob-muted">{tr(`آخر تحريك ${ago(movedAt(task))}`, `Last moved ${ago(movedAt(task))}`)}</span>
        <Link href={`/tasks/${task.id}`} className="ob-open">
          {tr("افتح المهمة", "Open task")}
          <ArrowUpLeft size={14} aria-hidden="true" className="ltr:-scale-x-100" />
        </Link>
      </div>
      {task.blocked_reason && status.tone === "blocked" && (
        <p className="ob-reason">
          <b>{tr("سبب التوقف:", "Blocked:")}</b> {task.blocked_reason}
        </p>
      )}

      {/* The big number: its sub-tasks done (each one a bar), or how far its due day is. */}
      <div className={cn("ob-big", late > 0 && !finished && "is-bad")}>
        <span className="ob-big-label">{hasSubs ? tr("المهام الفرعية", "Sub-tasks") : tr("التسليم", "Due")}</span>
        <span className="ob-big-value num">{hasSubs ? pct(task.subtasks_done / task.subtasks_total) : task.due ? (finished ? day(task.due) : due(dueIn ?? 0)) : tr("بلا موعد", "No due day")}</span>
        <span className="ob-big-note">{hasSubs ? tr(`${num(task.subtasks_done)} من ${num(task.subtasks_total)} منجزة`, `${task.subtasks_done} of ${task.subtasks_total} done`) : task.due ? day(task.due) : ""}</span>
        {hasSubs && (
          <span className="ob-bars" aria-hidden="true">
            {Array.from({ length: Math.min(task.subtasks_total, 24) }, (_, i) => (
              <i key={i} className={cn(i < Math.round((task.subtasks_done / task.subtasks_total) * Math.min(task.subtasks_total, 24)) && "is-on")} />
            ))}
          </span>
        )}
      </div>

      <dl className="ob-facts">
        <div>
          <dt>{tr("المسؤول", "Assignee")}</dt>
          <dd>{who ? <Avatar user={who} size="sm" /> : <span className="ob-muted">{tr("بلا أحد", "Nobody")}</span>}{helpers.length > 0 && <HelperFaces people={helpers} />}</dd>
        </div>
        <div>
          <dt>{tr("تنتظر", "Waits for")}</dt>
          <dd className="num">
            <Link2 size={14} aria-hidden="true" />
            {waits.length ? tr(`${num(waits.length)} مهام`, `${waits.length} tasks`) : tr("لا شيء", "Nothing")}
          </dd>
        </div>
        <div>
          <dt>{tr("البدء", "Start")}</dt>
          <dd>{task.start ? day(task.start) : "-"}</dd>
        </div>
        <div>
          <dt>{tr("التسليم", "Due")}</dt>
          <dd className={cn(late > 0 && !finished && "text-danger")}>{task.due ? day(task.due) : "-"}</dd>
        </div>
      </dl>

      {canMoveTask(user, project, task) && (
        <label className="ob-move">
          <span>{tr("انقل إلى", "Move to")}</span>
          <select value={status.key} onChange={(e) => e.target.value !== status.key && onMove(task, e.target.value)}>
            {project.statuses.map((s) => (
              <option key={s.key} value={s.key}>
                {statusName(s)}
              </option>
            ))}
          </select>
        </label>
      )}
    </div>
  );
}

/** The chosen group: its share of the project and what in it needs a decision. */
function GroupSide({ g, project, total, today }: { g: TaskGroup; project: Project; total: number; today: string }) {
  const { tr, num, pct } = useFmt();
  const late = g.tasks.filter((t) => lateDays(project, t, today) > 0);
  const urgent = g.tasks.filter((t) => t.priority === "high");
  const asked = g.tasks.filter((t) => t.approval?.state === "pending");
  const nobody = g.tasks.filter((t) => !t.assignee_id);
  const share = total ? g.tasks.length / total : 0;
  const name = project.name;
  return (
    <div className="ob-side" style={{ "--lane": g.tone ? `var(--st-${g.tone}-ink)` : "var(--accent)" } as React.CSSProperties}>
      <p className="ob-kicker" dir="auto">
        {name}
      </p>
      <h2 className="ob-title">{g.name}</h2>
      <p className="ob-muted">{tr("اختر مهمة من المدار لترى تفاصيلها وتنقلها.", "Pick a task on the orbit to see it and move it.")}</p>
      <div className={cn("ob-big", late.length > 0 && !g.finished && "is-bad")}>
        <span className="ob-big-label">{tr("من مهام المشروع", "Of the project's tasks")}</span>
        <span className="ob-big-value num">{pct(share)}</span>
        <span className="ob-big-note num">{tr(`${num(g.tasks.length)} من ${num(total)}`, `${g.tasks.length} of ${total}`)}</span>
        {g.tasks.length > 0 && (
          <span className="ob-bars" aria-hidden="true">
            {g.tasks.slice(0, 24).map((t) => (
              <i key={t.id} className={cn("is-on", lateDays(project, t, today) > 0 && "is-bad")} />
            ))}
          </span>
        )}
      </div>
      <dl className="ob-facts">
        {[
          { label: tr("متأخرة", "Late"), n: late.length, bad: late.length > 0 && !g.finished },
          { label: tr("عاجلة", "Urgent"), n: urgent.length, bad: false },
          { label: tr("بانتظار الاعتماد", "Awaiting approval"), n: asked.length, bad: false },
          { label: tr("بلا مسؤول", "Unassigned"), n: nobody.length, bad: false },
        ].map((f) => (
          <div key={f.label}>
            <dt>{f.label}</dt>
            <dd className={cn("num text-xl", f.bad && "text-danger")}>{num(f.n)}</dd>
          </div>
        ))}
      </dl>
    </div>
  );
}

/** The input at the bottom of the panel: write a title and the new-task window opens with it. */
function QuickAdd({ onAdd }: { onAdd: (title: string) => void }) {
  const { tr } = useFmt();
  const [v, setV] = useState("");
  return (
    <form
      className="ob-ask"
      onSubmit={(e) => {
        e.preventDefault();
        onAdd(v.trim());
        setV("");
      }}
    >
      <input value={v} onChange={(e) => setV(e.target.value)} placeholder={tr("أضف مهمة…", "Add a task…")} aria-label={tr("عنوان مهمة جديدة", "A new task's title")} />
      <button type="submit" aria-label={tr("أضف المهمة", "Add the task")}>
        <Plus size={16} aria-hidden="true" />
      </button>
    </form>
  );
}
