import {
  Ban,
  ChevronDown,
  CircleCheck,
  Link2,
  ShieldCheck,
} from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { groupByStatus, lateDays, type Project } from "@/features/projects";
import type { StatusTone, User } from "@/shared/api/types";
import { useFmt } from "@/shared/lib/i18n";
import { cn, daysBetween } from "@/shared/lib/utils";
import { Avatar, PRIORITY } from "@/shared/ui";
import {
  canMoveTask,
  DONE_SHOWN,
  latestFirst,
  openDependencies,
  statusOf,
} from "../rules";
import type { Task } from "../types";
import { HelperFaces } from "./helper-faces";

export type ListGroup = "status" | "person" | "phase";
export const LIST_GROUPS: ListGroup[] = ["status", "person", "phase"];

interface Group {
  key: string;
  name: string;
  /** The status colour of the group's mark (a status group), else the accent. */
  tone?: StatusTone;
  tasks: Task[];
  /** Done or cancelled: folded at first, the latest first. */
  finished?: boolean;
}

/**
 * The project's tasks as a list (Yasser, 17 December 2026, the Stratify reference: "UX is the most important"): one
 * calm row per task, grouped by status, person or phase. A row reads like a sentence: the priority's dot, the title
 * and its code, small chips for what matters (late, due today, blocked, waiting, approval, sub-tasks), the status,
 * and who has it. The whole row opens the task; the status chip is a menu that moves it (the same move as dragging on
 * the board: a reason for blocked, an approval for done). The done groups start folded.
 */
export function TaskList({
  project,
  tasks,
  allTasks,
  users,
  user,
  today,
  group,
  onMove,
}: {
  project: Project;
  tasks: Task[];
  allTasks: Task[];
  users: User[];
  user: User;
  today: string;
  group: ListGroup;
  onMove: (task: Task, to: string) => void;
}) {
  const { tr, lang } = useFmt();
  const byId = new Map(users.map((u) => [u.id, u]));
  const nameOf = (u: User) => (lang === "en" && u.name_en ? u.name_en : u.name);
  const [open, setOpen] = useState<Record<string, boolean>>({});
  const [shown, setShown] = useState<Record<string, number>>({});

  const groups: Group[] =
    group === "status"
      ? groupByStatus(project, tasks).map(({ status, tasks: list }) => ({
          key: status.key,
          name: lang === "en" ? status.name_en : status.name,
          tone: status.tone,
          tasks: list,
          finished: status.tone === "done" || status.tone === "cancelled",
        }))
      : group === "person"
        ? [
            ...[...new Set(tasks.map((t) => t.assignee_id ?? 0))]
              .filter((id) => id && byId.has(id))
              .map((id) => ({
                key: `p${id}`,
                name: nameOf(byId.get(id)!),
                tasks: tasks.filter((t) => t.assignee_id === id),
              }))
              .sort((a, b) => b.tasks.length - a.tasks.length),
            {
              key: "p0",
              name: tr("غير مُسندة", "Unassigned"),
              tasks: tasks.filter(
                (t) => !t.assignee_id || !byId.has(t.assignee_id),
              ),
            },
          ]
        : [
            ...project.phases.map((ph) => ({
              key: `f${ph.id}`,
              name: ph.name,
              tasks: tasks.filter((t) => t.phase_id === ph.id),
            })),
            {
              key: "f0",
              name: tr("بلا مرحلة", "No phase"),
              tasks: tasks.filter(
                (t) =>
                  !t.phase_id ||
                  !project.phases.some((ph) => ph.id === t.phase_id),
              ),
            },
          ];
  // An empty person or phase group says nothing: it is left out (an empty status stays, so the flow reads whole).
  const visible = groups.filter(
    (g) => group === "status" || g.tasks.length > 0,
  );

  if (!tasks.length) {
    return (
      <p className="tl-empty">
        {tr(
          "لا توجد مهام تطابق ما اخترته. جرّب كلمة أخرى أو امسح التصفية.",
          "No tasks match. Try another word or clear the filters.",
        )}
      </p>
    );
  }

  return (
    <div className="flex flex-col gap-6">
      {visible.map((g) => {
        const isOpen = open[g.key] ?? !g.finished;
        const limit = shown[g.key] ?? (g.finished ? DONE_SHOWN : Infinity);
        const list = (g.finished ? latestFirst(g.tasks) : g.tasks).slice(
          0,
          limit,
        );
        const more = g.tasks.length - list.length;
        const mark = {
          "--lane": g.tone ? `var(--st-${g.tone}-ink)` : "var(--accent)",
        } as React.CSSProperties;
        return (
          <section
            key={g.key}
            aria-labelledby={`tl-${g.key}`}
            style={mark}
            className="tl-group"
          >
            <h2 id={`tl-${g.key}`} className="m-0">
              <button
                type="button"
                aria-expanded={isOpen}
                onClick={() => setOpen((o) => ({ ...o, [g.key]: !isOpen }))}
                className="tl-group-head"
              >
                <ChevronDown
                  size={15}
                  aria-hidden="true"
                  className={cn(
                    "shrink-0 transition-transform",
                    !isOpen && "-rotate-90 rtl:rotate-90",
                  )}
                />
                <span className="tl-group-dot" aria-hidden="true" />
                <span className="truncate">{g.name}</span>
                <span className="tl-count num">{g.tasks.length}</span>
              </button>
            </h2>
            {isOpen &&
              (g.tasks.length === 0 ? (
                <p className="tl-none">
                  {tr("لا شيء هنا الآن.", "Nothing here right now.")}
                </p>
              ) : (
                <ul className="tl-rows">
                  {list.map((task) => (
                    <Row
                      key={task.id}
                      task={task}
                      project={project}
                      assignee={
                        task.assignee_id
                          ? byId.get(task.assignee_id)
                          : undefined
                      }
                      helpers={(task.helper_ids ?? []).flatMap(
                        (id) => byId.get(id) ?? [],
                      )}
                      late={lateDays(project, task, today)}
                      waiting={openDependencies(project, task, allTasks).length}
                      today={today}
                      canMove={canMoveTask(user, project, task)}
                      onMove={onMove}
                    />
                  ))}
                  {g.finished && (more > 0 || limit > DONE_SHOWN) && (
                    <li>
                      <button
                        type="button"
                        onClick={() =>
                          setShown((s) => ({
                            ...s,
                            [g.key]: more > 0 ? limit + 10 : DONE_SHOWN,
                          }))
                        }
                        className="tl-more"
                      >
                        {more > 0
                          ? tr(
                              `اعرض المزيد · ${more} أخرى`,
                              `Show more · ${more} more`,
                            )
                          : tr("اعرض أقل", "Show fewer")}
                      </button>
                    </li>
                  )}
                </ul>
              ))}
          </section>
        );
      })}
    </div>
  );
}

function Row({
  task,
  project,
  assignee,
  helpers,
  late,
  waiting,
  today,
  canMove,
  onMove,
}: {
  task: Task;
  project: Project;
  assignee?: User;
  helpers: User[];
  late: number;
  waiting: number;
  today: string;
  canMove: boolean;
  onMove: (task: Task, to: string) => void;
}) {
  const { tr, lang, due, day, num } = useFmt();
  const status = statusOf(project, task.status) ?? project.statuses[0];
  const tone = status.tone;
  const finished = tone === "done" || tone === "cancelled";
  const dueIn = task.due ? daysBetween(today, task.due) : undefined;
  const soon = !finished && dueIn !== undefined && dueIn >= 0 && dueIn <= 1;
  const p = PRIORITY[task.priority];
  const statusName = (s: typeof status) => (lang === "en" ? s.name_en : s.name);

  return (
    <li
      className={cn(
        "tl-row",
        late > 0 && !finished && "is-late",
        tone === "blocked" && "is-blocked",
        finished && "is-finished",
      )}
    >
      <span
        className={cn("tl-prio", `is-${task.priority}`)}
        title={tr(`الأولوية: ${p.ar}`, `Priority: ${p.en}`)}
        aria-hidden="true"
      />
      <span className="flex min-w-0 shrink flex-col gap-1">
        <span className="flex min-w-0 items-baseline gap-2">
          {/* The whole row opens the task: this link's box covers it (tl-row a::after), the chips sit above. */}
          <Link href={`/tasks/${task.id}`} className="tl-title">
            {tone === "done" && (
              <CircleCheck
                size={14}
                aria-hidden="true"
                className="me-1 inline-block -translate-y-px text-(--st-done-ink)"
              />
            )}
            {tone === "cancelled" && (
              <Ban
                size={13}
                aria-hidden="true"
                className="me-1 inline-block -translate-y-px text-(--st-cancelled-ink)"
              />
            )}
            <span
              className={cn(
                tone === "cancelled" &&
                  "line-through decoration-(--st-cancelled-ink)/60",
              )}
            >
              {task.title}
            </span>
            <span className="sr-only">
              {tr(`، الأولوية ${p.ar}`, `, ${p.en} priority`)}
            </span>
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
        {task.priority === "high" && !finished && (
          <span className="tl-chip is-bad">{tr("عاجلة", "Urgent")}</span>
        )}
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
          <span
            className="tl-chip num"
            title={tr("المهام الفرعية المنجزة", "Sub-tasks done")}
          >
            {task.subtasks_done}/{task.subtasks_total}
          </span>
        )}
        {task.due && (
          <span
            className={cn(
              "tl-chip",
              late > 0 && !finished ? "is-bad" : soon ? "is-soon" : "",
            )}
            title={day(task.due)}
          >
            {(late > 0 && !finished) || soon ? due(dueIn ?? 0) : day(task.due)}
          </span>
        )}
      </span>

      {/* The status: a menu that moves the task, for someone who may move it; just the name for anyone else. */}
      {canMove ? (
        <label
          className="tl-status"
          style={{ "--lane": `var(--st-${tone}-ink)` } as React.CSSProperties}
        >
          <span className="sr-only">
            {tr(`حالة ${task.code}`, `${task.code} status`)}
          </span>
          <select
            value={status.key}
            onChange={(e) =>
              e.target.value !== status.key && onMove(task, e.target.value)
            }
          >
            {project.statuses.map((s) => (
              <option key={s.key} value={s.key}>
                {statusName(s)}
              </option>
            ))}
          </select>
          <ChevronDown size={13} aria-hidden="true" />
        </label>
      ) : (
        <span
          className="tl-status is-still"
          style={{ "--lane": `var(--st-${tone}-ink)` } as React.CSSProperties}
        >
          {statusName(status)}
        </span>
      )}

      <span className="tl-people">
        {assignee ? (
          <Avatar user={assignee} size="sm" />
        ) : (
          <span
            className="tl-nobody"
            title={tr("غير مُسندة", "Unassigned")}
            aria-label={tr("غير مُسندة", "Unassigned")}
          />
        )}
        {helpers.length > 0 && <HelperFaces people={helpers} />}
      </span>
    </li>
  );
}
