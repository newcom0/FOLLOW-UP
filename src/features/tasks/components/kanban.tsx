import {
  DndContext,
  DragOverlay,
  KeyboardSensor,
  MouseSensor,
  pointerWithin,
  rectIntersection,
  TouchSensor,
  useDroppable,
  useSensor,
  useSensors,
  type Announcements,
  type CollisionDetection,
  type DragEndEvent,
  type KeyboardCoordinateGetter,
} from "@dnd-kit/core";
import { ChevronDown, ChevronsLeftRight, ChevronsRightLeft, ChevronUp } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { groupByStatus, lateDays, type Project } from "@/features/projects";
import type { TaskStatus, User } from "@/shared/api/types";
import { useFmt } from "@/shared/lib/i18n";
import { canMoveTask, DONE_SHOWN, latestFirst, movedBy, openDependencies, planMove, statusOf } from "../rules";
import { readSort, sortTasks, type SortKey } from "../task-sort";
import type { Task } from "../types";
import { cn } from "@/shared/lib/utils";
import { QuickAdd } from "./quick-add";
import { cardClass, TaskCard, TaskCardBody } from "./task-card";

/** One arrow key = the next column on that side, however wide it is (a folded one is narrow). */
const byColumn: KeyboardCoordinateGetter = (event, { currentCoordinates, context: { collisionRect, droppableRects } }) => {
  const way = event.code === "ArrowLeft" ? -1 : event.code === "ArrowRight" ? 1 : 0;
  if (!way || !collisionRect) return undefined;
  const at = collisionRect.left + collisionRect.width / 2;
  const steps = [...droppableRects.values()].map((r) => (r.left + r.width / 2 - at) * way).filter((d) => d > 8);
  return steps.length ? { ...currentCoordinates, x: currentCoordinates.x + way * Math.min(...steps) } : currentCoordinates;
};
/** The column under the mouse or the finger itself; with the keyboard, the one the card covers most. */
const underHand: CollisionDetection = (args) => {
  const hit = pointerWithin(args);
  return hit.length ? hit : rectIntersection(args);
};

/** The columns this person folded in a project, kept on this device. */
const FOLDED = "p3.folded-columns.";
function useFolded(project: number) {
  const [folded, setFolded] = useState<string[]>([]);
  useEffect(() => {
    try {
      const saved: unknown = JSON.parse(localStorage.getItem(FOLDED + project) ?? "[]");
      // Read once after the first paint, so the server's page and the first client one are the same.
      // eslint-disable-next-line react-hooks/set-state-in-effect
      if (Array.isArray(saved) && saved.length) setFolded(saved.map(String));
    } catch {
      // Nothing kept.
    }
  }, [project]);
  const flip = useCallback(
    (key: string) =>
      setFolded((old) => {
        const next = old.includes(key) ? old.filter((k) => k !== key) : [...old, key];
        try {
          localStorage.setItem(FOLDED + project, JSON.stringify(next));
        } catch {
          // A private window: it lasts for this visit.
        }
        return next;
      }),
    [project],
  );
  return [folded, flip] as const;
}

/**
 * One status. An empty one is a narrow strip, so the ones with work have the room; a card can still be let go on it. Any
 * other folds to such a strip with the button beside its count, and opens with a press anywhere on the strip.
 */
function Column({ status, count, strip, onFold, children }: { status: TaskStatus; count: number; strip: boolean; /** Absent for one that is a strip because it is empty, or that never folds. */ onFold?: () => void; children: React.ReactNode }) {
  const { tr } = useFmt();
  const { setNodeRef, isOver } = useDroppable({ id: status.key });
  const lane = { "--lane": `var(--st-${status.tone}-ink)` } as React.CSSProperties;
  const name = tr(status.name, status.name_en);
  return (
    <section ref={setNodeRef} aria-label={tr(`عمود ${status.name}`, `${status.name_en} column`)} style={lane} className="gx-lane" data-strip={strip || undefined} data-over={isOver || undefined}>
      <div className="gx-lane-head">
        <h2 className="gx-lane-name">{name}</h2>
        <span className="gx-lane-count num">{count}</span>
        {onFold && (
          <button
            type="button"
            onClick={onFold}
            aria-expanded={!strip}
            aria-label={strip ? tr(`افتح عمود ${status.name}`, `Open the ${status.name_en} column`) : tr(`اطوِ عمود ${status.name}`, `Fold the ${status.name_en} column`)}
            title={strip ? tr("افتح العمود", "Open the column") : tr("اطوِ العمود", "Fold the column")}
            className="gx-lane-fold"
          >
            {strip ? <ChevronsLeftRight size={14} aria-hidden="true" /> : <ChevronsRightLeft size={14} aria-hidden="true" />}
          </button>
        )}
      </div>
      {/* The cards scroll inside the column (Yasser, 16 December 2026: "scrolls inside the column, to all the page"); the
          title and the count stay on top.
          Only up and down is held inside the column, and only on a computer (the wheel stops at the column's end). A
          sideways swipe always goes on to the board: holding it here (overscroll-contain) stopped every swipe that
          started on a card, so on a phone the board barely moved left and right (TSK-1139, 17 December 2026). */}
      {!strip && <div className="gx-lane-cards md:overscroll-y-contain">{children}</div>}
    </section>
  );
}

/**
 * The board's sideways scroll bar, kept at the bottom of the screen while the board is on it (the client, 7 December
 * 2026: "when I want to scroll left and right I have to go down"). The board's own bar is hidden and this one moves
 * with it both ways; it shows only when the columns are wider than the screen. Wheel, trackpad and touch still scroll
 * the board itself.
 */
function useSideBar() {
  const board = useRef<HTMLDivElement>(null);
  const bar = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(0);
  const [wide, setWide] = useState(false);
  useEffect(() => {
    const el = board.current;
    if (!el) return;
    const measure = () => {
      setWidth(el.scrollWidth);
      setWide(el.scrollWidth > el.clientWidth + 1);
    };
    // Its first call comes by itself, once the browser has laid the board out.
    const seen = new ResizeObserver(measure);
    seen.observe(el);
    if (el.firstElementChild) seen.observe(el.firstElementChild);
    return () => seen.disconnect();
  }, []);
  // Each follows the other; setting the same value fires nothing, so they don't chase each other.
  const follow = (from: HTMLDivElement | null, to: HTMLDivElement | null) => {
    if (from && to && Math.abs(to.scrollLeft - from.scrollLeft) > 0.5) to.scrollLeft = from.scrollLeft;
  };
  return { board, bar, width, wide, onBoardScroll: () => follow(board.current, bar.current), onBarScroll: () => follow(bar.current, board.current) };
}

/**
 * How tall the board is: from where it starts down to the bottom of the screen (above the phone's bottom bar and the
 * page's own bottom room), so each column fills the page and scrolls inside itself, like Jira and Trello. Measured as
 * if the page were scrolled to the top, and again when the window or what is above the board changes. Never less than
 * 26rem, so on a short screen (or with much above it) the columns still show a few cards; the page scrolls then.
 */
function useFillHeight(board: React.RefObject<HTMLDivElement | null>, wide: boolean) {
  const [height, setHeight] = useState<number>();
  useEffect(() => {
    const el = board.current;
    if (!el) return;
    const measure = () => {
      const top = el.getBoundingClientRect().top + window.scrollY;
      const phone = window.innerWidth < 768;
      // The page's own bottom room, the phone's bottom bar (4.75rem) and the sideways bar under the board.
      const page = el.closest("main");
      const below = 24 + (page ? parseFloat(getComputedStyle(page).paddingBottom) || 0 : 0) + (phone ? 76 : 0) + (wide ? 14 : 0);
      const next = Math.max(416, Math.round(window.innerHeight - top - below));
      setHeight((h) => (h === next ? h : next));
    };
    window.addEventListener("resize", measure);
    // Filters opening or a banner above the board move it down. The first call comes by itself, after the first layout.
    const seen = new ResizeObserver(measure);
    if (el.parentElement) seen.observe(el.parentElement);
    seen.observe(document.body);
    return () => {
      window.removeEventListener("resize", measure);
      seen.disconnect();
    };
  }, [board, wide]);
  return height;
}

/**
 * The Kanban board: one column per status of THIS project (never a fixed list, the brief lets projects add
 * their own). Cards move between columns by dragging; `onMove` decides what that means (a reason for "blocked",
 * approval for "done"). The card shows in its new column at once, then the saved data replaces it.
 * Many columns scroll sideways inside the board, so the page itself never scrolls sideways.
 */
export function Kanban({
  project,
  tasks,
  users,
  user,
  today,
  details,
  sort = "",
  onAdd,
  onMove,
  allTasks,
}: {
  project: Project;
  tasks: Task[];
  /** Every task of the project, to count what a card waits for (a shown task may wait for one not shown). */
  allTasks?: Task[];
  users: User[];
  user: User;
  today: string;
  /** The cards also say who moved them, and when they were made and moved. */
  details?: boolean;
  /** Every column's cards by this date; "" keeps the usual order (finished work the latest first). */
  sort?: SortKey;
  /** Writes a new task from the first column. Absent for someone who may not. */
  onAdd?: (title: string) => void;
  onMove: (task: Task, to: string) => void;
}) {
  const { tr, lang } = useFmt();
  const byId = new Map(users.map((u) => [u.id, u]));
  const [dragging, setDragging] = useState<Task | null>(null);
  const lastDrop = useRef(0);

  // Where a card was dropped, until the new data arrives (then the server's answer wins).
  const [moved, setMoved] = useState<Record<number, string>>({});
  const [shownFor, setShownFor] = useState(tasks);
  if (shownFor !== tasks) {
    setShownFor(tasks);
    setMoved({});
  }
  const view = tasks.map((t) => (moved[t.id] ? { ...t, status: moved[t.id] } : t));
  const columns = groupByStatus(project, view);
  const byDate = readSort(sort);
  const { board: sideBoard, bar: sideBar, width: sideWidth, wide, onBoardScroll, onBarScroll } = useSideBar();
  const fill = useFillHeight(sideBoard, wide);
  // How many "done" cards each done column shows (5, then 10 more per "Show more").
  const [doneShown, setDoneShown] = useState<Record<string, number>>({});
  const [folded, fold] = useFolded(project.id);

  const sensors = useSensors(
    useSensor(MouseSensor, { activationConstraint: { distance: 8 } }),
    // On a phone a long press starts the drag, so a normal swipe still scrolls the board.
    useSensor(TouchSensor, { activationConstraint: { delay: 250, tolerance: 8 } }),
    // Space picks up and drops (Enter still opens the task), arrows move one column, Escape cancels.
    useSensor(KeyboardSensor, { coordinateGetter: byColumn, keyboardCodes: { start: ["Space"], cancel: ["Escape"], end: ["Space"] } }),
  );

  const statusName = (key: string | number | undefined) => {
    const s = key === undefined ? undefined : statusOf(project, String(key));
    return s ? (lang === "en" ? s.name_en : s.name) : "";
  };
  const codeOf = (id: string | number) => tasks.find((t) => t.id === id)?.code ?? "";

  // What screen readers hear while dragging.
  const announcements: Announcements = {
    onDragStart: ({ active }) => tr(`بدأ سحب ${codeOf(active.id)}.`, `Picked up ${codeOf(active.id)}.`),
    onDragOver: ({ over }) => (over ? tr(`فوق عمود ${statusName(over.id)}.`, `Over ${statusName(over.id)}.`) : ""),
    onDragEnd: ({ active, over }) =>
      over ? tr(`أُفلتت ${codeOf(active.id)} في عمود ${statusName(over.id)}.`, `Dropped in ${statusName(over.id)}.`) : tr("أُلغي السحب.", "Cancelled."),
    onDragCancel: () => tr("أُلغي السحب.", "Cancelled."),
  };

  const onDragEnd = ({ active, over }: DragEndEvent) => {
    setDragging(null);
    lastDrop.current = Date.now();
    const task = tasks.find((t) => t.id === active.id);
    if (!task || !over || over.id === task.status) return;
    const to = String(over.id);
    // Show it in the new column at once, unless it needs a reason or an approval first.
    if (planMove(user, project, task, to) === "move") setMoved((m) => ({ ...m, [task.id]: to }));
    onMove(task, to);
  };

  return (
    <DndContext
      sensors={sensors}
      collisionDetection={underHand}
      accessibility={{
        announcements,
        screenReaderInstructions: {
          draggable: tr(
            "لنقل المهمة: اضغط مفتاح المسافة، ثم السهمين يميناً ويساراً لاختيار العمود، ثم المسافة للإفلات، أو Escape للإلغاء. Enter يفتح المهمة.",
            "To move the task: press Space, use the left and right arrows to pick a column, then Space to drop, or Escape to cancel. Enter opens the task.",
          ),
        },
      }}
      onDragStart={({ active }) => setDragging(tasks.find((t) => t.id === active.id) ?? null)}
      onDragCancel={() => setDragging(null)}
      onDragEnd={onDragEnd}
    >
      {/* Room above the columns (pulled back up by -mt-1) so a column's drop ring isn't cut by the scroll area. */}
      <div ref={sideBoard} onScroll={onBoardScroll} style={{ height: fill }} className={cn("-mx-3 -mt-1 flex flex-col overflow-x-auto overflow-y-hidden px-3 pt-1 pb-1 sm:-mx-7 sm:px-7", wide && "[scrollbar-width:none]")}>
        <div className="gx-lanes">
          {columns.map(({ status, tasks: all }, i) => {
            const adds = i === 0 && !!onAdd;
            // Done and cancelled columns grow forever: 5 at a time, the latest first (or in the order that was chosen).
            const done = status.tone === "done" || status.tone === "cancelled";
            const limit = doneShown[status.key] ?? DONE_SHOWN;
            const ordered = byDate ? sortTasks(all, byDate, () => project) : done ? latestFirst(all) : all;
            const list = done ? ordered.slice(0, limit) : ordered;
            const more = all.length - list.length;
            return (
              <Column key={status.key} status={status} count={all.length} strip={adds ? false : !all.length || folded.includes(status.key)} onFold={adds || !all.length ? undefined : () => fold(status.key)}>
                {adds && <QuickAdd onAdd={onAdd} />}
                {list.map((task) => (
                  <TaskCard
                    key={task.id}
                    task={task}
                    tone={status.tone}
                    assignee={task.assignee_id ? byId.get(task.assignee_id) : undefined}
                    helpers={(task.helper_ids ?? []).flatMap((id) => byId.get(id) ?? [])}
                    late={lateDays(project, task, today)}
                    today={today}
                    waiting={openDependencies(project, task, allTasks ?? tasks).length}
                    mover={byId.get(movedBy(task) ?? 0)}
                    details={details}
                    canDrag={canMoveTask(user, project, task)}
                    justDragged={() => Date.now() - lastDrop.current < 300}
                  />
                ))}
                {done && (more > 0 || limit > DONE_SHOWN) && (
                  <button
                    type="button"
                    aria-expanded={more === 0}
                    onClick={() => setDoneShown((s) => ({ ...s, [status.key]: more > 0 ? limit + 10 : DONE_SHOWN }))}
                    className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-line bg-card px-3 py-2 text-[13px] font-medium text-muted transition-colors hover:border-accent hover:text-text"
                  >
                    {more > 0 ? <ChevronDown size={15} aria-hidden="true" /> : <ChevronUp size={15} aria-hidden="true" />}
                    {more > 0 ? tr(`اعرض المزيد · ${more} أخرى`, `Show more · ${more} more`) : tr("اعرض أقل", "Show fewer")}
                  </button>
                )}
              </Column>
            );
          })}
        </div>
      </div>
      {/* The sideways bar, stuck to the bottom of the screen while the board is on it. */}
      {wide && (
        <div ref={sideBar} onScroll={onBarScroll} aria-hidden="true" className="gx-side-bar">
          <div style={{ width: sideWidth, height: 1 }} />
        </div>
      )}
      {/* The copy that follows the pointer while dragging. It is drawn straight into <body>: inside the page, an ancestor
          with a transform (the page's entrance animation) would make its "fixed" position follow that box instead of the
          screen, so on a scrolled page the copy floated far above the pointer and the drop missed the column. */}
      {createPortal(
        <DragOverlay dropAnimation={null}>
          {dragging && (
            <div className={cn(cardClass, "w-[240px] rotate-2 cursor-grabbing shadow-xl")}>
              <TaskCardBody
                task={dragging}
                tone={statusOf(project, dragging.status)?.tone ?? "new"}
                assignee={dragging.assignee_id ? byId.get(dragging.assignee_id) : undefined}
                helpers={(dragging.helper_ids ?? []).flatMap((id) => byId.get(id) ?? [])}
                late={lateDays(project, dragging, today)}
                today={today}
                waiting={openDependencies(project, dragging, allTasks ?? tasks).length}
                mover={byId.get(movedBy(dragging) ?? 0)}
                details={details}
              />
            </div>
          )}
        </DragOverlay>,
        document.body,
      )}
    </DndContext>
  );
}
