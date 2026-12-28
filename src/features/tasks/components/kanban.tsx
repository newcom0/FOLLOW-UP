import {
  DndContext,
  DragOverlay,
  KeyboardSensor,
  MouseSensor,
  TouchSensor,
  useDroppable,
  useSensor,
  useSensors,
  type Announcements,
  type DragEndEvent,
  type KeyboardCoordinateGetter,
} from "@dnd-kit/core";
import { ChevronDown, ChevronUp } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { groupByStatus, lateDays, type Project } from "@/features/projects";
import type { TaskStatus, User } from "@/shared/api/types";
import { useFmt } from "@/shared/lib/i18n";
import { canMoveTask, DONE_SHOWN, latestFirst, movedBy, openDependencies, planMove, statusOf } from "../rules";
import type { Task } from "../types";
import { cn } from "@/shared/lib/utils";
import { cardClass, TaskCard, TaskCardBody } from "./task-card";

/** Column width (260) + the gap between columns (12): one arrow key = one column. */
const COLUMN_STEP = 272;
const byColumn: KeyboardCoordinateGetter = (event, { currentCoordinates }) => {
  if (event.code === "ArrowLeft") return { ...currentCoordinates, x: currentCoordinates.x - COLUMN_STEP };
  if (event.code === "ArrowRight") return { ...currentCoordinates, x: currentCoordinates.x + COLUMN_STEP };
  return undefined;
};

function Column({ status, count, children }: { status: TaskStatus; count: number; children: React.ReactNode }) {
  const { tr } = useFmt();
  const { setNodeRef, isOver } = useDroppable({ id: status.key });
  // A column that is out of sight is not laid out until it comes near (content-visibility): its size is the board's.
  // The lane is lit by its status's colour (its cards carry the same colour along their side).
  const lane = { "--lane": `var(--st-${status.tone}-ink)` } as React.CSSProperties;
  return (
    <section
      ref={setNodeRef}
      aria-label={tr(`عمود ${status.name}`, `${status.name_en} column`)}
      style={lane}
      className={cn("gx-lane flex min-h-0 w-[260px] shrink-0 flex-col gap-2 p-1.5 transition-colors [content-visibility:auto]", isOver && "bg-accent-soft/60 ring-2 ring-accent")}
    >
      <div className="flex items-center justify-between px-1 pt-1">
        <h2 className="gx-lane-name">{tr(status.name, status.name_en)}</h2>
        <span className="num text-xs font-semibold text-muted">{count}</span>
      </div>
      {/* The cards scroll inside the column (Yasser, 16 December 2026: "scrolls inside the column, to all the page"); the
          title and the count stay on top. A little room on the sides so a card's focus ring isn't cut.
          Only up and down is held inside the column, and only on a computer (the wheel stops at the column's end). A
          sideways swipe always goes on to the board: holding it here (overscroll-contain) stopped every swipe that
          started on a card, so on a phone the board barely moved left and right (TSK-1139, 17 December 2026). */}
      <div className="-mx-1 flex min-h-0 flex-1 flex-col gap-2 overflow-y-auto px-1 pb-1 [scrollbar-width:thin] md:overscroll-y-contain">{children}</div>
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
      // The page's bottom room (2rem), the phone's bottom bar (4.75rem) and the sideways bar under the board.
      const below = 32 + (phone ? 76 : 0) + (wide ? 18 : 0);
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
  const { board: sideBoard, bar: sideBar, width: sideWidth, wide, onBoardScroll, onBarScroll } = useSideBar();
  const fill = useFillHeight(sideBoard, wide);
  // How many "done" cards each done column shows (5, then 10 more per "Show more").
  const [doneShown, setDoneShown] = useState<Record<string, number>>({});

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
      <div ref={sideBoard} onScroll={onBoardScroll} style={{ height: fill }} className={cn("-mx-3 -mt-1 flex flex-col overflow-x-auto overflow-y-hidden px-3 pt-1 pb-2 sm:-mx-7 sm:px-7", wide && "[scrollbar-width:none]")}>
        <div className="flex min-h-0 min-w-max flex-1 items-stretch gap-3">
          {columns.map(({ status, tasks: all }) => {
            // Done and cancelled columns grow forever: the latest first, 5 at a time.
            const done = status.tone === "done" || status.tone === "cancelled";
            const limit = doneShown[status.key] ?? DONE_SHOWN;
            const list = done ? latestFirst(all).slice(0, limit) : all;
            const more = all.length - list.length;
            return (
              <Column key={status.key} status={status} count={all.length}>
                {all.length === 0 ? (
                  <p className="rounded-xl border border-dashed border-line-strong px-3 py-6 text-center text-xs text-faint">{tr("لا توجد مهام", "No tasks")}</p>
                ) : (
                  list.map((task) => (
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
                      canDrag={canMoveTask(user, project, task)}
                      justDragged={() => Date.now() - lastDrop.current < 300}
                    />
                  ))
                )}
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
        <div ref={sideBar} onScroll={onBarScroll} aria-hidden="true" className="sticky bottom-0 z-10 -mx-3 overflow-x-auto bg-bg/90 py-1 sm:-mx-7">
          <div style={{ width: sideWidth, height: 1 }} />
        </div>
      )}
      {/* The copy that follows the pointer while dragging. It is drawn straight into <body>: inside the page, an ancestor
          with a transform (the page's entrance animation) would make its "fixed" position follow that box instead of the
          screen, so on a scrolled page the copy floated far above the pointer and the drop missed the column. */}
      {createPortal(
        <DragOverlay dropAnimation={null}>
          {dragging && (
            <div className={cn(cardClass, "w-[252px] rotate-2 cursor-grabbing shadow-xl")}>
              <TaskCardBody
                task={dragging}
                tone={statusOf(project, dragging.status)?.tone ?? "new"}
                assignee={dragging.assignee_id ? byId.get(dragging.assignee_id) : undefined}
                helpers={(dragging.helper_ids ?? []).flatMap((id) => byId.get(id) ?? [])}
                late={lateDays(project, dragging, today)}
                today={today}
                waiting={openDependencies(project, dragging, allTasks ?? tasks).length}
                mover={byId.get(movedBy(dragging) ?? 0)}
              />
            </div>
          )}
        </DragOverlay>,
        document.body,
      )}
    </DndContext>
  );
}
