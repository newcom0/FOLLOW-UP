import { AlertTriangle, CalendarClock, Check, ChevronDown, Crosshair, Plus, Search, Settings2, SquareCheckBig } from "lucide-react";
import { takesWork } from "@/shared/lib/access";
import Link from "next/link";
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import type { Project, Sprint } from "@/features/projects";
import type { StatusTone, User } from "@/shared/api/types";
import { useFmt } from "@/shared/lib/i18n";
import { useMay } from "@/shared/lib/site";
import { cn, daysBetween } from "@/shared/lib/utils";
import { Avatar, Empty, errorText, Input, Select, TONE_CLASS, useToast } from "@/shared/ui";
import { tasksApi } from "../api";
import { canManageTasks, isOnTask, LIMITS, statusOf } from "../rules";
import {
  addDays,
  barOf,
  canLink,
  categoryOf,
  DAY_WIDTH,
  dayX,
  dependencyLinks,
  dragBar,
  dragPatch,
  groupSpan,
  groupTasks,
  HEADER_UNITS,
  scheduleAt,
  SCHEDULE_DAYS,
  segments,
  STATUS_CATEGORIES,
  statusSplit,
  timelineFilter,
  timelineRange,
  warningOf,
  zoomFor,
  ZOOMS,
  type Bar,
  type DragEdge,
  type GroupBy,
  type StatusCategory,
  type TimelineGroup,
  type Zoom,
} from "../timeline";
import type { Task, TaskInput } from "../types";
import { HelperFaces } from "./helper-faces";
import { TimelinePeek } from "./timeline-peek";

// Sized to be read at a glance (the client, 7 December 2026: "make it bigger").
const ROW = 54;
const GROUP_ROW = 58;
const CREATE_ROW = 46;
const ZOOM_KEY = "p3.timeline.zoom";
const LIST_KEY = "p3.timeline.list";
const SETTINGS_KEY = "p3.timeline.settings";
const NO_DAYS: Record<number, Pick<Task, "start" | "due">> = {};

type TaskRow = { kind: "task"; task: Task; bar?: Bar; y: number; index: number };
type Row = { kind: "group"; group: TimelineGroup; y: number } | TaskRow | { kind: "create"; group: TimelineGroup; y: number };

/** Each kind of status: its words, and the colour of its part in a phase's progress bar. */
const CATEGORY: Record<StatusCategory, { ar: string; en: string; tone: StatusTone }> = {
  todo: { ar: "لم تبدأ", en: "To do", tone: "todo" },
  doing: { ar: "قيد العمل", en: "In progress", tone: "progress" },
  blocked: { ar: "متوقفة", en: "Blocked", tone: "blocked" },
  done: { ar: "مكتملة", en: "Done", tone: "done" },
};

const readLocal = <T,>(key: string, fallback: T): T => {
  try {
    const v = localStorage.getItem(key);
    return v ? (JSON.parse(v) as T) : fallback;
  } catch {
    return fallback;
  }
};
const writeLocal = (key: string, value: unknown) => {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {}
};

interface Props {
  project: Project;
  tasks: Task[];
  /** Every task of the project, for the links and the side panel (`tasks` may be narrowed by the board's filter). */
  allTasks?: Task[];
  users: User[];
  sprints: Sprint[];
  user: User;
  today: string;
  reload: () => void;
  /** Changes a task's status (the board's own move, with its questions: why blocked, approval). */
  onMove: (task: Task, to: string) => void;
  /** The board's filter (a person, late…) narrowed `tasks`: an empty timeline says so instead of "no tasks yet". */
  narrowed?: boolean;
  /** It fills the window it is in (a column with a height of its own), and only the calendar scrolls. */
  fill?: boolean;
}

/**
 * The project's timeline, like Jira's (the client, 29–30 November 2026: "a timeline to see what, when and who … make it
 * just like Jira's"). Each task is a bar from its start to its due day, in rows by phase (with the phase's progress),
 * person or sprint, under a calendar of months and days with today, the sprints and the weekends. Above it: a search, a
 * filter by kind of status and the view settings; in its corner: Today and the time scale.
 *
 * - Pressing a task (its bar or its row) opens it in a side panel, where its status, person and days change; Ctrl or ⌘
 *   with the press opens its full page.
 * - Whoever may change due days drags a bar to move it, or an end to change its start or due day (with a mouse).
 * - A task without days: a faint bar follows the mouse on its row, and a press schedules it there (a working week).
 * - The dots at the ends of a bar link tasks: drag from a bar's end to another task and that one waits for it (from its
 *   start: this one waits for the other). Pressing an arrow shows the link and removes it.
 * - "+ Task" at the end of a group adds one there, in place.
 *
 * In Arabic the time runs from right to left, like the text.
 */
export function Timeline({ project, tasks, allTasks, users, sprints, user, today, reload, onMove, narrowed, fill }: Props) {
  const { tr, lang, day } = useFmt();
  const rtl = lang === "ar";
  const toast = useToast();
  const may = useMay();
  const manage = canManageTasks(user, project) && project.state !== "done";
  const canDrag = manage && may(user, "change_due");
  const everyTask = allTasks ?? tasks;

  // Days saved by a drag or a click show at once, until the reloaded tasks arrive (a new `tasks` list drops them).
  const [pending, setPending] = useState<{ of: Task[]; days: Record<number, Pick<Task, "start" | "due">> }>({ of: tasks, days: {} });
  const over = useMemo(() => (pending.of === tasks ? pending.days : NO_DAYS), [pending, tasks]);
  const shown = useMemo(() => tasks.map((t) => (over[t.id] ? { ...t, ...over[t.id] } : t)), [tasks, over]);

  // ---- the view: grouping, search, status filter, settings, the list's width ----
  const [groupBy, setGroupBy] = useState<GroupBy>(project.phases.length ? "phase" : "person");
  const [closed, setClosed] = useState<string[]>([]);
  const [q, setQ] = useState("");
  const [cats, setCats] = useState<StatusCategory[]>([]);
  const [settings, setSettingsState] = useState(() => readLocal(SETTINGS_KEY, { links: true, progress: true }));
  const setSettings = (next: typeof settings) => {
    setSettingsState(next);
    writeLocal(SETTINGS_KEY, next);
  };
  const [listW, setListW] = useState(() => readLocal(LIST_KEY, 340));

  const bars = useMemo(() => new Map(shown.map((t) => [t.id, barOf(project, t, today)])), [shown, project, today]);
  const range = useMemo(() => timelineRange(project, [...bars.values()].filter((b): b is Bar => !!b), sprints, today), [project, bars, sprints, today]);
  const [zoom, setZoomState] = useState<Zoom>(() => {
    const saved = readLocal<Zoom | null>(ZOOM_KEY, null);
    return saved && ZOOMS.includes(saved) ? saved : zoomFor(range.days);
  });
  const setZoom = (z: Zoom) => {
    setZoomState(z);
    writeLocal(ZOOM_KEY, z);
  };
  const dw = DAY_WIDTH[zoom];

  // The calendar always fills the box: when the range is narrower than the screen, more days are added at its end.
  const scroller = useRef<HTMLDivElement>(null);
  const list = useRef<HTMLDivElement>(null);
  const [room, setRoom] = useState(0);
  useEffect(() => {
    const box = scroller.current;
    if (!box) return;
    const watch = new ResizeObserver(() => setRoom(box.clientWidth - (list.current?.offsetWidth ?? 0)));
    watch.observe(box);
    return () => watch.disconnect();
  }, []);
  const days = Math.max(range.days, Math.ceil(room / dw));
  const to = addDays(range.from, days - 1);
  const width = days * dw;
  const x = (d: string) => dayX(range.from, d, dw);

  // A deleted account keeps its row only while a task here is still theirs (TSK-1240), so no task disappears.
  const members = users.filter((u) => (!u.deleted_at && project.member_ids.includes(u.id)) || tasks.some((t) => isOnTask(u.id, t)));
  const filtered = timelineFilter(project, shown, q, cats);
  const groups = groupTasks(filtered, groupBy, project, sprints, members);
  const undated = filtered.filter((t) => !bars.get(t.id)).length;
  const links = dependencyLinks(project, shown, today);

  // ---- adding a task in place ("+ Task" at the end of a group) ----
  // The quick "+ Task": its title and who it is for (the client, 7 December 2026: "when someone makes a task, they can
  // assign it"). In a person's group it starts on that person.
  const [adding, setAdding] = useState<{ key: string; title: string; assignee: string; busy?: boolean } | null>(null);
  const startAdding = (key: string) => setAdding({ key, title: "", assignee: groupBy === "person" && key !== "none" && key !== "all" ? key : "" });
  // The title box takes the focus once, when the row opens (not again while the person is chosen).
  const focusOnce = useCallback((el: HTMLInputElement | null) => el?.focus(), []);
  // Who a task can be given to: anyone active but the system admin; the project's people first.
  const assignable = users.filter((u) => u.active && takesWork(u));
  const inProject = (u: User) => u.id === project.pm_id || project.member_ids.includes(u.id);
  /** "+ Task" at the end of a group: for the managers; not in an ended sprint (it takes no new tasks). */
  const createIn = (g: TimelineGroup) => {
    if (!manage) return false;
    if (groupBy === "sprint") return g.key === "none" || !sprints.find((sp) => String(sp.id) === g.key)?.closed_at;
    return true;
  };
  const create = async () => {
    if (!adding?.title.trim()) return;
    const k = adding.key;
    const input: TaskInput = { title: adding.title.trim(), priority: "medium", ...(adding.assignee ? { assignee_id: Number(adding.assignee) } : {}) };
    if (k !== "none" && k !== "all") {
      if (groupBy === "phase") input.phase_id = Number(k);
      if (groupBy === "person" && !adding.assignee) input.assignee_id = Number(k);
      if (groupBy === "sprint") input.sprint_id = Number(k);
    }
    setAdding({ ...adding, busy: true });
    try {
      const t = await tasksApi.createTask(project.id, input);
      toast(tr(`أُضيفت ${t.code}.`, `${t.code} added.`));
      setAdding({ key: k, title: "", assignee: adding.assignee });
      reload();
    } catch (e) {
      toast(errorText(e, tr), "danger");
      setAdding({ ...adding, busy: false });
    }
  };

  // The rows, top to bottom, with where each one starts (for the arrows).
  const rows: Row[] = [];
  let y = 0;
  let index = 0;
  // An empty timeline (no tasks yet, nothing searched) still offers "+ Task" to whoever may add one.
  const groupsShown: TimelineGroup[] = groups.length || !manage || q || cats.length ? groups : [{ key: "all", tasks: [] }];
  for (const g of groupsShown) {
    if (groupBy !== "none" && g.key !== "all") {
      rows.push({ kind: "group", group: g, y });
      y += GROUP_ROW;
    }
    if (closed.includes(g.key)) continue;
    for (const t of g.tasks) {
      rows.push({ kind: "task", task: t, bar: bars.get(t.id), y, index: index++ });
      y += ROW;
    }
    if (createIn(g)) {
      rows.push({ kind: "create", group: g, y });
      y += CREATE_ROW;
    }
  }
  const height = y;
  const rowOf = new Map(rows.filter((r): r is TaskRow => r.kind === "task").map((r) => [r.task.id, r]));

  // ---- the side panel ----
  const [peek, setPeek] = useState<number>();
  const peeked = peek ? everyTask.map((t) => (over[t.id] ? { ...t, ...over[t.id] } : t)).find((t) => t.id === peek) : undefined;
  /** A plain press opens the side panel; with Ctrl, ⌘, Shift or the middle button the link opens the full page. */
  const openPeek = (e: React.MouseEvent, id: number) => {
    if (e.ctrlKey || e.metaKey || e.shiftKey || e.button !== 0) return;
    e.preventDefault();
    setPeek(id);
  };

  // ---- saving new days (a drag, or a click on an empty row) ----
  const saveDays = async (t: Task, patch: { start?: string; due?: string }) => {
    const next = { start: patch.start ?? t.start, due: patch.due ?? t.due };
    setPending({ of: tasks, days: { ...over, [t.id]: next } });
    try {
      await tasksApi.updateTask(t.id, patch);
      const when = next.start && next.due && next.start !== next.due ? `${day(next.start)} – ${day(next.due)}` : day(next.due ?? next.start);
      toast(tr(`مواعيد ${t.code} الآن: ${when}`, `${t.code} now runs ${when}`));
      reload();
    } catch (err) {
      setPending({ of: tasks, days: {} });
      toast(errorText(err, tr), "danger");
    }
  };

  // ---- dragging a bar (mouse only) ----
  const [drag, setDrag] = useState<{ id: number; edge: DragEdge; days: number }>();
  const dragStart = useRef<{ id: number; edge: DragEdge; x: number; moved: boolean }>(undefined);
  const justDragged = useRef(false);
  const barNow = (t: Task, bar: Bar) => (drag?.id === t.id ? { ...bar, ...dragBar(bar, drag.edge, drag.days) } : bar);

  const onDown = (e: React.PointerEvent, t: Task, edge: DragEdge) => {
    if (!canDrag || e.pointerType !== "mouse" || e.button !== 0) return;
    e.preventDefault();
    e.stopPropagation();
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    dragStart.current = { id: t.id, edge, x: e.clientX, moved: false };
  };
  const onMoveBar = (e: React.PointerEvent) => {
    const s = dragStart.current;
    if (!s) return;
    const dx = (e.clientX - s.x) * (rtl ? -1 : 1);
    if (Math.abs(dx) > 3) s.moved = true;
    const d = Math.round(dx / dw);
    if (s.moved && (drag?.days !== d || drag.id !== s.id)) setDrag({ id: s.id, edge: s.edge, days: d });
  };
  const onUp = (t: Task) => {
    const s = dragStart.current;
    dragStart.current = undefined;
    if (!s) return;
    const d = drag?.id === t.id ? drag.days : 0;
    setDrag(undefined);
    if (!s.moved) return;
    justDragged.current = true;
    setTimeout(() => (justDragged.current = false), 0);
    const bar = bars.get(t.id);
    const patch = bar && dragPatch(t, bar, s.edge, d);
    if (patch) saveDays(t, patch);
  };

  // ---- scheduling a task with no days: a faint bar follows the mouse; a press places it ----
  const [ghost, setGhost] = useState<{ id: number; day: string }>();
  const dayAt = (e: React.PointerEvent | React.MouseEvent) => {
    const r = (e.currentTarget as HTMLElement).getBoundingClientRect();
    const offset = rtl ? r.right - e.clientX : e.clientX - r.left;
    return addDays(range.from, Math.max(0, Math.floor(offset / dw)));
  };

  // ---- linking tasks by dragging from a bar's end dot ----
  const [linking, setLinking] = useState<{ from: Task; side: "start" | "end"; x0: number; y0: number; x: number; y: number }>();
  const startLink = (e: React.PointerEvent, t: Task, side: "start" | "end") => {
    if (!manage || e.button !== 0) return;
    e.preventDefault();
    e.stopPropagation();
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    const r = (e.currentTarget as HTMLElement).getBoundingClientRect();
    setLinking({ from: t, side, x0: r.left + r.width / 2, y0: r.top + r.height / 2, x: e.clientX, y: e.clientY });
  };
  const moveLink = (e: React.PointerEvent) => linking && setLinking({ ...linking, x: e.clientX, y: e.clientY });
  const endLink = async (e: React.PointerEvent) => {
    const l = linking;
    setLinking(undefined);
    if (!l) return;
    const id = Number((document.elementFromPoint(e.clientX, e.clientY) as HTMLElement | null)?.closest<HTMLElement>("[data-task-bar]")?.dataset.taskBar);
    const target = everyTask.find((t) => t.id === id);
    if (!target || target.id === l.from.id) return;
    // From a bar's end: the other task waits for this one. From its start: this one waits for the other.
    const [waiting, first] = l.side === "end" ? [target, l.from] : [l.from, target];
    const ok = canLink(waiting, first, everyTask, LIMITS.dependencies);
    if (ok !== "ok") {
      const why = {
        self: tr("لا تنتظر المهمة نفسها.", "A task can't wait for itself."),
        already: tr(`${waiting.code} تنتظر ${first.code} من قبل.`, `${waiting.code} already waits for ${first.code}.`),
        limit: tr(`تنتظر ${waiting.code} أكبر عدد ممكن من المهام.`, `${waiting.code} already waits for the most tasks it can.`),
        loop: tr("لا يمكن: كل مهمة منهما ستنتظر الأخرى.", "Can't: each would wait for the other."),
      }[ok];
      toast(why, "info");
      return;
    }
    try {
      await tasksApi.setDependencies(waiting.id, [...(waiting.depends_on ?? []), first.id]);
      toast(tr(`${waiting.code} تنتظر الآن ${first.code}.`, `${waiting.code} now waits for ${first.code}.`));
      reload();
    } catch (err) {
      toast(errorText(err, tr), "danger");
    }
  };

  // ---- an arrow pressed: what it links, and removing it ----
  const [arrow, setArrow] = useState<{ from: number; to: number; x: number; y: number }>();
  const unlink = async (fromId: number, toId: number) => {
    const waiting = everyTask.find((t) => t.id === toId);
    setArrow(undefined);
    if (!waiting) return;
    try {
      await tasksApi.setDependencies(waiting.id, (waiting.depends_on ?? []).filter((d) => d !== fromId));
      toast(tr("أُزيل الارتباط.", "Link removed."));
      reload();
    } catch (err) {
      toast(errorText(err, tr), "danger");
    }
  };
  useEffect(() => {
    if (!arrow) return;
    const close = (e: Event) => {
      if (e instanceof KeyboardEvent && e.key !== "Escape") return;
      if (e instanceof PointerEvent && (e.target as HTMLElement).closest("[data-arrow-menu]")) return;
      // This Escape is for the menu, not for the window the timeline is in.
      if (e instanceof KeyboardEvent) e.preventDefault();
      setArrow(undefined);
    };
    document.addEventListener("pointerdown", close);
    document.addEventListener("keydown", close);
    return () => {
      document.removeEventListener("pointerdown", close);
      document.removeEventListener("keydown", close);
    };
  }, [arrow]);

  // ---- the view settings menu ----
  const [menu, setMenu] = useState(false);
  const menuBox = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!menu) return;
    const close = (e: Event) => {
      if (e instanceof KeyboardEvent ? e.key !== "Escape" : menuBox.current?.contains(e.target as Node)) return;
      if (e instanceof KeyboardEvent) e.preventDefault();
      setMenu(false);
    };
    document.addEventListener("pointerdown", close);
    document.addEventListener("keydown", close);
    return () => {
      document.removeEventListener("pointerdown", close);
      document.removeEventListener("keydown", close);
    };
  }, [menu]);

  // ---- resizing the list of tasks (the line between it and the calendar) ----
  const resizing = useRef<{ x: number; w: number }>(undefined);

  // ---- scrolling to today ----
  const toToday = (smooth = true) => {
    const box = scroller.current;
    if (!box) return;
    const visible = box.clientWidth - (list.current?.offsetWidth ?? 0);
    const left = Math.max(0, x(today) - visible / 3);
    box.scrollTo({ left: rtl ? -left : left, behavior: smooth ? "smooth" : "auto" });
  };
  // On opening and on each zoom, today is in view (a third of the way in, so the coming days show).
  useLayoutEffect(() => toToday(false), [zoom, rtl]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!tasks.length && narrowed) {
    return <Empty title={tr("لا مهام تطابق هذا العرض", "No tasks match this view")} body={tr("أزل شيئاً من العرض فوق اللوحة لترى مهاماً أكثر.", "Remove something from the view above the board to see more tasks.")} />;
  }
  if (!tasks.length && !manage) {
    return <Empty title={tr("لا مهام بعد", "No tasks yet")} body={tr("حين تُضاف مهام إلى المشروع تظهر هنا على الجدول الزمني.", "When tasks are added to the project, they show here on the timeline.")} />;
  }

  const nameOf = (u?: User) => (u ? (lang === "en" && u.name_en ? u.name_en : u.name) : tr("غير مُسندة", "Unassigned"));
  const groupText = (g: TimelineGroup): string => {
    if (g.key === "all") return tr("كل المهام", "All tasks");
    if (groupBy === "phase") return g.key === "none" ? tr("بلا مرحلة", "No phase") : project.phases.find((p) => String(p.id) === g.key)?.name ?? "-";
    if (groupBy === "sprint") return sprints.find((sp) => String(sp.id) === g.key)?.name ?? tr("قائمة الانتظار", "Backlog");
    return nameOf(users.find((u) => String(u.id) === g.key));
  };
  const groupLabel = (g: TimelineGroup): React.ReactNode => {
    if (groupBy === "phase") return g.key === "none" ? tr("بلا مرحلة", "No phase") : project.phases.find((p) => String(p.id) === g.key)?.name;
    if (groupBy === "sprint") {
      const s = sprints.find((sp) => String(sp.id) === g.key);
      return s ? `${s.name}${s.closed_at ? tr(" · منتهية", " · ended") : ""}` : tr("قائمة الانتظار", "Backlog");
    }
    if (groupBy === "none") return tr("كل المهام", "All tasks");
    const u = users.find((p) => String(p.id) === g.key);
    return (
      <span className="flex min-w-0 items-center gap-2">
        {u && <Avatar user={u} size="sm" className="size-6 text-[11px]" />}
        <span className="truncate">{nameOf(u)}</span>
      </span>
    );
  };

  const [top, bottom] = HEADER_UNITS[zoom];
  const topCells = segments(range.from, to, top);
  const bottomCells = segments(range.from, to, bottom);
  const locale = rtl ? "ar-IQ-u-nu-latn" : "en-GB";
  const monthF = new Intl.DateTimeFormat(locale, { month: "long", year: "numeric" });
  const shortMonthF = new Intl.DateTimeFormat(locale, { month: zoom === "quarters" ? "short" : "long" });
  const asDate = (d: string) => new Date(d + "T00:00:00");
  const topLabel = (d: string) => {
    if (top === "month") return monthF.format(asDate(d));
    const qn = Math.floor(asDate(d).getMonth() / 3) + 1;
    return tr(`الربع ${qn} · ${asDate(d).getFullYear()}`, `Q${qn} ${asDate(d).getFullYear()}`);
  };
  const headerH = sprints.length ? 94 : 68;
  const zoomWords: Record<Zoom, [string, string]> = { weeks: ["أسابيع", "Weeks"], months: ["أشهر", "Months"], quarters: ["أرباع", "Quarters"] };
  // The weekend (Friday and Saturday in Iraq), shaded when the days are wide enough to see.
  const weekend = zoom === "weeks" ? segments(range.from, to, "day").filter((c) => [5, 6].includes(asDate(c.start).getDay())) : [];
  const allOpen = closed.length === 0;

  /** A phase's progress: a bar in four parts (done, in progress, blocked, not started). */
  const progress = (g: TimelineGroup, className?: string) => {
    const split = statusSplit(project, g.tasks);
    const n = g.tasks.length || 1;
    return (
      <span
        role="img"
        aria-label={tr(
          `مكتملة ${split.done}، قيد العمل ${split.doing}، متوقفة ${split.blocked}، لم تبدأ ${split.todo}`,
          `${split.done} done, ${split.doing} in progress, ${split.blocked} blocked, ${split.todo} to do`,
        )}
        className={cn("flex h-1.5 overflow-hidden rounded-full bg-line", className)}
      >
        {(["done", "doing", "blocked"] as const).map((c) => split[c] > 0 && <span key={c} className={TONE_CLASS[CATEGORY[c].tone].bar} style={{ width: `${(split[c] / n) * 100}%` }} />)}
      </span>
    );
  };

  /** Leaves the quick "+ Task" row; the window behind it stays. */
  const leaveRow = (e: React.KeyboardEvent) => {
    if (e.key !== "Escape") return;
    e.preventDefault();
    setAdding(null);
  };

  return (
    <div className={cn("flex flex-col gap-3", fill && "min-h-0 flex-1")}>
      {/* ---- the toolbar: search, status, grouping, view settings ---- */}
      <div className="flex flex-wrap items-center gap-2">
        <div className="relative flex items-center">
          <Search size={15} aria-hidden="true" className="pointer-events-none absolute start-2.5 text-muted" />
          <Input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder={tr("ابحث في الجدول", "Search the timeline")} aria-label={tr("ابحث في الجدول الزمني", "Search the timeline")} className="h-9 w-48 ps-8 sm:w-56" />
        </div>
        <div role="group" aria-label={tr("الحالة", "Status")} className="flex flex-wrap items-center gap-1">
          {STATUS_CATEGORIES.map((c) => {
            const on = cats.includes(c);
            return (
              <button
                key={c}
                type="button"
                aria-pressed={on}
                onClick={() => setCats(on ? cats.filter((k) => k !== c) : [...cats, c])}
                className={cn(
                  "inline-flex h-8 items-center gap-1.5 rounded-full border px-2.5 text-[13px] transition-colors",
                  on ? "border-accent bg-accent-soft font-semibold text-accent-ink" : "border-line text-muted hover:border-accent hover:text-text",
                )}
              >
                <span aria-hidden="true" className={cn("size-2 rounded-full", TONE_CLASS[CATEGORY[c].tone].bar)} />
                {tr(CATEGORY[c].ar, CATEGORY[c].en)}
              </button>
            );
          })}
        </div>
        <label className="flex items-center gap-2 text-[13px] text-muted">
          {tr("التجميع حسب", "Group by")}
          <Select value={groupBy} onChange={(e) => setGroupBy(e.target.value as GroupBy)} className="h-9 w-auto text-text">
            {project.phases.length > 0 && <option value="phase">{tr("المرحلة", "Phase")}</option>}
            <option value="person">{tr("الشخص", "Person")}</option>
            {project.uses_sprints && <option value="sprint">{tr("الدورة", "Sprint")}</option>}
            <option value="none">{tr("بلا تجميع", "Nothing")}</option>
          </Select>
        </label>
        <div ref={menuBox} className="relative ms-auto">
          <button
            type="button"
            aria-haspopup="menu"
            aria-expanded={menu}
            onClick={() => setMenu(!menu)}
            className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-line bg-card px-3 text-[13px] font-medium hover:border-accent"
          >
            <Settings2 size={15} aria-hidden="true" />
            {tr("إعدادات العرض", "View settings")}
          </button>
          {menu && (
            <div role="menu" aria-label={tr("إعدادات العرض", "View settings")} className="absolute end-0 top-full z-50 mt-1 flex w-60 flex-col rounded-xl border border-line bg-card p-1 shadow-xl">
              {(
                [
                  ["links", tr("الارتباطات (الأسهم)", "Links (arrows)")],
                  ["progress", tr("تقدّم المجموعات", "Group progress")],
                ] as const
              ).map(([k, label]) => (
                <button
                  key={k}
                  type="button"
                  role="menuitemcheckbox"
                  aria-checked={settings[k]}
                  onClick={() => setSettings({ ...settings, [k]: !settings[k] })}
                  className="flex items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-start text-sm hover:bg-chip"
                >
                  {label}
                  <span className={cn("flex size-4 items-center justify-center rounded border", settings[k] ? "border-accent bg-accent text-on-accent" : "border-line-strong")}>
                    {settings[k] && <Check size={12} aria-hidden="true" />}
                  </span>
                </button>
              ))}
              {groupBy !== "none" && (
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setClosed(allOpen ? groups.map((g) => g.key) : []);
                    setMenu(false);
                  }}
                  className="mt-1 rounded-lg border-t border-line px-2.5 py-2 text-start text-sm hover:bg-chip"
                >
                  {allOpen ? tr("اطوِ كل المجموعات", "Collapse all") : tr("وسّع كل المجموعات", "Expand all")}
                </button>
              )}
            </div>
          )}
        </div>
      </div>

      <div className={cn("relative", fill && "flex min-h-0 flex-1 flex-col")}>
        <div
          ref={scroller}
          role="region"
          aria-label={tr("الجدول الزمني للمهام", "Task timeline")}
          className={cn("relative overflow-auto overscroll-x-contain rounded-xl border border-line bg-card [--tl-list:11rem] sm:[--tl-list:var(--tl-list-w)]", fill ? "min-h-0 flex-1" : "min-h-[68vh] max-h-[82vh]", linking && "cursor-crosshair select-none")}
          style={{ "--tl-list-w": `${listW}px` } as React.CSSProperties}
        >
          <div className={cn("relative pb-12", fill && "min-h-full")} style={{ width: `calc(var(--tl-list) + ${width}px)` }}>
            {/* ---- the calendar ---- */}
            <div className="sticky top-0 z-30 flex border-b border-line bg-card" style={{ height: headerH }}>
              <div ref={list} className="sticky start-0 z-40 w-(--tl-list) shrink-0 border-e border-line bg-card text-xs font-semibold text-muted">
                <span className="absolute start-4 top-[42px] text-sm">{tr("العمل", "Work")}</span>
                {sprints.length > 0 && <span className="absolute start-4 top-[71px] text-[11px] font-medium text-faint">{tr("الدورات", "Sprints")}</span>}
                {/* The line between the list and the calendar: drag it to make the list wider or narrower. */}
                <button
                  type="button"
                  aria-label={tr("غيّر عرض قائمة المهام (بالسحب أو بالسهمين)", "Resize the task list (drag, or the arrow keys)")}
                  onKeyDown={(e) => {
                    const step = (e.key === "ArrowLeft" ? -1 : e.key === "ArrowRight" ? 1 : 0) * (rtl ? -1 : 1) * 16;
                    if (!step) return;
                    e.preventDefault();
                    const w = Math.min(480, Math.max(180, listW + step));
                    setListW(w);
                    writeLocal(LIST_KEY, w);
                  }}
                  onPointerDown={(e) => {
                    e.preventDefault();
                    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
                    resizing.current = { x: e.clientX, w: listW };
                  }}
                  onPointerMove={(e) => {
                    const r = resizing.current;
                    if (r) setListW(Math.min(480, Math.max(180, r.w + (e.clientX - r.x) * (rtl ? -1 : 1))));
                  }}
                  onPointerUp={() => {
                    resizing.current = undefined;
                    writeLocal(LIST_KEY, listW);
                  }}
                  className="absolute inset-y-0 -end-1 hidden w-2 cursor-col-resize hover:bg-accent/30 focus-visible:bg-accent/40 focus-visible:outline-none sm:block"
                ></button>
              </div>
              <div className="relative shrink-0" style={{ width }}>
                {topCells.map((c) => (
                  <div key={c.start} className="absolute top-0 flex h-8 items-center overflow-hidden border-s border-line px-2.5 text-sm font-semibold whitespace-nowrap" style={{ insetInlineStart: x(c.start), width: c.days * dw }}>
                    {c.days * dw >= 60 && topLabel(c.start)}
                  </div>
                ))}
                {bottomCells.map((c) => {
                  const d = asDate(c.start);
                  const isToday = c.start === today && bottom === "day";
                  return (
                    <div
                      key={c.start}
                      className={cn("absolute top-8 flex h-9 items-center justify-center overflow-hidden border-s border-line/70 text-[13px] whitespace-nowrap text-muted tabular-nums", bottom !== "day" && "justify-start px-1.5")}
                      style={{ insetInlineStart: x(c.start), width: c.days * dw }}
                    >
                      {bottom === "day" ? (
                        <span className={cn(isToday && "font-bold text-accent-ink", [5, 6].includes(d.getDay()) && !isToday && "text-faint")}>{d.getDate()}</span>
                      ) : bottom === "week" ? (
                        c.days >= 4 && d.getDate()
                      ) : (
                        c.days * dw >= 30 && shortMonthF.format(d)
                      )}
                    </div>
                  );
                })}
                {/* The sprints, under the days. */}
                {sprints.map((s) => (
                  <div
                    key={s.id}
                    title={`${s.name}: ${day(s.start)} – ${day(s.end)}`}
                    className={cn("absolute top-[70px] flex h-[20px] items-center overflow-hidden rounded-[5px] px-2 text-[11px] font-semibold whitespace-nowrap", s.closed_at ? "bg-chip text-faint" : "bg-accent-soft text-accent-ink")}
                    style={{ insetInlineStart: x(s.start) + 1, width: (daysBetween(s.start, s.end) + 1) * dw - 2 }}
                  >
                    {s.name}
                  </div>
                ))}
                {project.end && (
                  <span className="absolute bottom-0 z-10 rounded-t-[4px] border border-b-0 border-dashed border-line-strong bg-card px-1.5 text-[11px] leading-5 text-muted" style={{ insetInlineStart: x(project.end) + dw }}>
                    {tr("نهاية المشروع", "Project end")}
                  </span>
                )}
                <span className="absolute bottom-0 z-10 -translate-x-1/2 rounded-t-[5px] bg-accent px-1.5 text-[11px] leading-5 font-semibold text-on-accent rtl:translate-x-1/2" style={{ insetInlineStart: x(today) + dw / 2 }}>
                  {tr("اليوم", "Today")}
                </span>
              </div>
            </div>

            {/* ---- behind the bars: weekends, week lines, the open sprint, the project's end, today ---- */}
            <div aria-hidden="true" className="pointer-events-none absolute z-0" style={{ top: headerH, insetInlineStart: "var(--tl-list)", width, height: fill ? `max(${height}px, calc(100% - ${headerH}px))` : `max(${height}px, calc(68vh - ${headerH}px))` }}>
              {weekend.map((c) => (
                <span key={c.start} className="absolute inset-y-0 bg-chip/45" style={{ insetInlineStart: x(c.start), width: dw }} />
              ))}
              {(bottom === "day" ? segments(range.from, to, "week") : bottomCells).map((c) => (
                <span key={c.start} className="absolute inset-y-0 border-s border-line/60" style={{ insetInlineStart: x(c.start) }} />
              ))}
              {sprints
                .filter((s) => !s.closed_at && s.start <= today && today <= s.end)
                .map((s) => (
                  <span key={s.id} className="absolute inset-y-0 bg-accent-soft/30" style={{ insetInlineStart: x(s.start), width: (daysBetween(s.start, s.end) + 1) * dw }} />
                ))}
              {project.end && <span className="absolute inset-y-0 border-s-2 border-dashed border-line-strong" style={{ insetInlineStart: x(project.end) + dw }} />}
              <span className="absolute inset-y-0 w-0.5 bg-accent" style={{ insetInlineStart: x(today) + dw / 2 - 1 }} />
            </div>

            {/* ---- the rows ---- */}
            {rows.map((r) => {
              if (r.kind === "group") {
                const g = r.group;
                const open = !closed.includes(g.key);
                const span = groupSpan(project, g.tasks, today);
                const split = statusSplit(project, g.tasks);
                return (
                  <div key={`g-${g.key}`} className="flex border-b border-line bg-card-2/70" style={{ height: GROUP_ROW }}>
                    <button
                      type="button"
                      aria-expanded={open}
                      onClick={() => setClosed(open ? [...closed, g.key] : closed.filter((k) => k !== g.key))}
                      className="sticky start-0 z-20 flex w-(--tl-list) shrink-0 items-center gap-2 border-e border-line bg-card-2 px-3 text-start hover:bg-chip"
                    >
                      <ChevronDown size={14} aria-hidden="true" className={cn("shrink-0 text-muted transition-transform", !open && (rtl ? "rotate-90" : "-rotate-90"))} />
                      <span className="flex min-w-0 flex-1 flex-col gap-1">
                        <span className="flex items-center gap-2 text-[15px] font-semibold">
                          <span className="min-w-0 flex-1 truncate">{groupLabel(g)}</span>
                          <span className="shrink-0 text-[11px] font-normal text-muted tabular-nums">{tr(`${split.done}/${g.tasks.length}`, `${split.done}/${g.tasks.length}`)}</span>
                        </span>
                        {settings.progress && progress(g)}
                      </span>
                    </button>
                    <div className="relative shrink-0" style={{ width }}>
                      {span && (
                        // The group's span, like a Jira epic: from its first start to its last due day, in its progress colours.
                        <span
                          aria-hidden="true"
                          className="absolute top-1/2 flex h-3.5 -translate-y-1/2 overflow-hidden rounded-md border border-text/15 bg-text/10"
                          style={{ insetInlineStart: x(span.start), width: (daysBetween(span.start, span.end) + 1) * dw }}
                        >
                          {settings.progress &&
                            (["done", "doing", "blocked"] as const).map((c) => split[c] > 0 && <span key={c} className={cn("opacity-70", TONE_CLASS[CATEGORY[c].tone].bar)} style={{ width: `${(split[c] / g.tasks.length) * 100}%` }} />)}
                        </span>
                      )}
                    </div>
                  </div>
                );
              }

              if (r.kind === "create") {
                const g = r.group;
                const on = adding?.key === g.key;
                return (
                  <div key={`c-${g.key}`} className="flex border-b border-line/70" style={{ height: CREATE_ROW }}>
                    <div className="sticky start-0 z-20 flex w-(--tl-list) shrink-0 items-center border-e border-line bg-card px-2">
                      {on ? (
                        <form
                          className="flex w-full items-center gap-1"
                          onSubmit={(e) => {
                            e.preventDefault();
                            create();
                          }}
                        >
                          <Input
                            ref={focusOnce}
                            value={adding.title}
                            disabled={adding.busy}
                            onChange={(e) => setAdding({ ...adding, title: e.target.value })}
                            onKeyDown={leaveRow}
                            // Leaving the row empty closes it; going to the person's list doesn't.
                            onBlur={(e) => !adding.title.trim() && !e.currentTarget.form?.contains(e.relatedTarget as Node) && setAdding(null)}
                            maxLength={LIMITS.title}
                            placeholder={tr("ماذا يجب أن يُنجز؟", "What needs to be done?")}
                            aria-label={tr("عنوان المهمة الجديدة", "New task's title")}
                            className="h-9 min-w-0 flex-1 text-sm"
                          />
                          <Select
                            value={adding.assignee}
                            disabled={adding.busy}
                            onChange={(e) => setAdding({ ...adding, assignee: e.target.value })}
                            onKeyDown={leaveRow}
                            aria-label={tr("المسؤول عن المهمة الجديدة", "Who the new task is for")}
                            className="h-9 w-32 shrink-0 px-2 text-[13px]"
                          >
                            <option value="">{tr("غير مُسندة", "Unassigned")}</option>
                            <optgroup label={tr("أعضاء المشروع", "The project's members")}>
                              {assignable.filter(inProject).map((u) => (
                                <option key={u.id} value={u.id}>
                                  {nameOf(u)}
                                </option>
                              ))}
                            </optgroup>
                            {assignable.some((u) => !inProject(u)) && (
                              <optgroup label={tr("آخرون (يُضافون إلى المشروع)", "Others (they join the project)")}>
                                {assignable
                                  .filter((u) => !inProject(u))
                                  .map((u) => (
                                    <option key={u.id} value={u.id}>
                                      {nameOf(u)}
                                    </option>
                                  ))}
                              </optgroup>
                            )}
                          </Select>
                          <button type="submit" disabled={adding.busy || !adding.title.trim()} aria-label={tr("أضف المهمة", "Add the task")} className="inline-flex size-9 shrink-0 items-center justify-center rounded-lg bg-accent text-on-accent disabled:opacity-40">
                            <Plus size={16} aria-hidden="true" />
                          </button>
                        </form>
                      ) : (
                        <button
                          type="button"
                          onClick={() => startAdding(g.key)}
                          aria-label={tr(`أضف مهمة إلى «${groupText(g)}»`, `Add a task to "${groupText(g)}"`)}
                          className="flex w-full items-center gap-2 rounded-md px-1.5 py-1 text-[13px] text-muted hover:bg-chip hover:text-text"
                        >
                          <Plus size={14} aria-hidden="true" />
                          {tr("مهمة", "Task")}
                        </button>
                      )}
                    </div>
                    <div className="shrink-0" style={{ width }} />
                  </div>
                );
              }

              const t = r.task;
              const status = statusOf(project, t.status);
              const tone: StatusTone = status?.tone ?? "new";
              const assignee = users.find((u) => u.id === t.assignee_id);
              const helpers = (t.helper_ids ?? []).flatMap((id) => users.find((u) => u.id === id) ?? []);
              const href = `/tasks/${t.id}`;
              const bar = r.bar && barNow(t, r.bar);
              const left = bar ? x(bar.start) : 0;
              const w = bar ? (daysBetween(bar.start, bar.end) + 1) * dw : 0;
              const inside = w >= 96;
              const dragging = drag?.id === t.id;
              const above = r.index > 2;
              const dates = bar ? (bar.start === bar.end ? day(bar.end) : `${day(bar.start)} – ${day(bar.end)}`) : tr("بلا مواعيد", "No dates");
              const warn = warningOf(links, t, bar);
              const lateW = bar && bar.late > 0 ? Math.max(0, daysBetween(bar.end, today)) * dw : 0;
              const selected = peek === t.id;
              return (
                <div key={t.id} className={cn("group/row relative flex border-b border-line/70 hover:z-[5] hover:bg-chip/40", selected && "bg-accent-soft/40")} style={{ height: ROW }}>
                  {/* The task's name: a press opens it beside the timeline (Ctrl or ⌘: its full page). */}
                  <Link
                    href={href}
                    onClick={(e) => openPeek(e, t.id)}
                    className={cn("sticky start-0 z-20 flex w-(--tl-list) shrink-0 items-center gap-2 border-e border-line bg-card ps-4 pe-3 group-hover/row:bg-card-2", selected && "bg-accent-soft")}
                  >
                    <SquareCheckBig size={14} aria-hidden="true" className={cn("hidden shrink-0 sm:block", TONE_CLASS[tone].text)} />
                    <span aria-hidden="true" className={cn("size-2 shrink-0 rounded-full sm:hidden", TONE_CLASS[tone].bar)} />
                    <span className="hidden shrink-0 text-[11px] text-muted sm:inline" dir="ltr">
                      {t.code}
                    </span>
                    {/* Outside the name: the name's own first letter says which way it is written, so its end is what is cut. */}
                    <span className="sr-only sm:hidden">{t.code} </span>
                    <span className={cn("min-w-0 flex-1 truncate text-sm font-medium", categoryOf(tone) === "done" && "text-muted line-through decoration-muted/50")} dir="auto">
                      {t.title}
                    </span>
                    {warn && <AlertTriangle size={13} aria-label={warn === "late" ? tr("متأخرة", "Late") : tr("تبدأ قبل أن تنتهي التي تنتظرها", "Starts before what it waits for ends")} className="shrink-0 text-danger" />}
                    {assignee && <Avatar user={assignee} size="sm" className="hidden size-7 text-xs sm:inline-flex" />}
                    {helpers.length > 0 && (
                      <span className="hidden sm:inline-flex">
                        <HelperFaces people={helpers} max={2} />
                      </span>
                    )}
                  </Link>

                  <div
                    className="relative shrink-0"
                    style={{ width }}
                    {...(!bar && canDrag
                      ? {
                          onPointerMove: (e: React.PointerEvent) => e.pointerType === "mouse" && setGhost({ id: t.id, day: dayAt(e) }),
                          onPointerLeave: () => setGhost(undefined),
                          onClick: (e: React.MouseEvent) => {
                            const d = dayAt(e);
                            setGhost(undefined);
                            saveDays(t, scheduleAt(d));
                          },
                        }
                      : {})}
                  >
                    {!bar ? (
                      canDrag ? (
                        ghost?.id === t.id ? (
                          // A task with no days: where a press would place it.
                          <span
                            aria-hidden="true"
                            className="pointer-events-none absolute top-1/2 flex h-9 -translate-y-1/2 items-center justify-center rounded-lg border-2 border-dashed border-accent/60 bg-accent-soft/40 text-xs whitespace-nowrap text-accent-ink"
                            style={{ insetInlineStart: x(ghost.day), width: SCHEDULE_DAYS * dw }}
                          >
                            {SCHEDULE_DAYS * dw >= 70 && tr("انقر للجدولة", "Click to schedule")}
                          </span>
                        ) : (
                          <span aria-hidden="true" className="pointer-events-none absolute top-1/2 -translate-y-1/2 text-[11px] text-faint" style={{ insetInlineStart: x(today) + dw + 6 }}>
                            {tr("بلا مواعيد · مرّر الفأرة هنا وانقر لجدولتها", "No dates · point here and click to schedule")}
                          </span>
                        )
                      ) : (
                        <Link href={href} onClick={(e) => openPeek(e, t.id)} tabIndex={-1} aria-hidden="true" className="absolute top-1/2 -translate-y-1/2 rounded-md border border-dashed border-line-strong px-2 py-0.5 text-[11px] text-faint hover:border-accent hover:text-accent-ink" style={{ insetInlineStart: x(today) + dw }}>
                          {tr("بلا مواعيد", "No dates")}
                        </Link>
                      )
                    ) : (
                      <>
                        {/* The late part: from the due day to today, striped red. */}
                        {lateW > 0 && (
                          <span
                            aria-hidden="true"
                            className="absolute top-1/2 h-[30px] -translate-y-1/2 rounded-e-lg border border-s-0 border-danger/50 bg-[repeating-linear-gradient(135deg,var(--danger-soft)_0_4px,transparent_4px_8px)]"
                            style={{ insetInlineStart: left + w, width: lateW }}
                          />
                        )}
                        <Link
                          href={href}
                          draggable={false}
                          data-task-bar={t.id}
                          aria-label={[t.code, t.title, dates, assignee && nameOf(assignee), ...helpers.map((u) => nameOf(u))].filter(Boolean).join(tr("، ", ", "))}
                          onClick={(e) => {
                            if (justDragged.current) e.preventDefault();
                            else openPeek(e, t.id);
                          }}
                          onPointerDown={(e) => onDown(e, t, "move")}
                          onPointerMove={onMoveBar}
                          onPointerUp={() => onUp(t)}
                          onPointerCancel={() => {
                            dragStart.current = undefined;
                            setDrag(undefined);
                          }}
                          className={cn(
                            "group/bar absolute top-1/2 flex h-9 -translate-y-1/2 items-center gap-2 rounded-lg border px-2 text-[13px] font-medium shadow-[0_1px_0_rgb(0_0_0/0.04)] transition-[box-shadow] hover:shadow-card focus-visible:outline-2 focus-visible:outline-accent",
                            TONE_CLASS[tone].pill,
                            bar.late > 0 ? "border-danger/60" : "border-current/20",
                            bar.point && "justify-center px-0",
                            canDrag && "cursor-grab active:cursor-grabbing",
                            (dragging || selected) && "z-10 shadow-card ring-2 ring-accent",
                            linking && linking.from.id !== t.id && "ring-2 ring-accent/40",
                          )}
                          style={{ insetInlineStart: left, width: Math.max(w, bar.point ? dw : 0, 10) }}
                        >
                          {/* Sub-tasks done, as a darker part of the bar. */}
                          {t.subtasks_total > 0 && !bar.point && (
                            <span aria-hidden="true" className="absolute inset-y-0 start-0 rounded-s-[5px] bg-current opacity-[0.12]" style={{ width: `${(t.subtasks_done / t.subtasks_total) * 100}%` }} />
                          )}
                          {bar.point && <CalendarClock size={12} aria-hidden="true" className="shrink-0" />}
                          {inside && (
                            <>
                              {assignee && w >= 130 && <Avatar user={assignee} size="sm" className="relative -ms-0.5 size-6 text-[11px]" />}
                              <span className="relative min-w-0 truncate" dir="auto">
                                {t.title}
                              </span>
                              {warn && <AlertTriangle size={12} aria-hidden="true" className="relative ms-auto shrink-0 text-danger" />}
                            </>
                          )}
                          {canDrag && !bar.point && (
                            <>
                              <span aria-hidden="true" onPointerDown={(e) => onDown(e, t, "start")} className="absolute inset-y-0 start-0 w-2 cursor-ew-resize rounded-s-md hover:bg-current/20" />
                              <span aria-hidden="true" onPointerDown={(e) => onDown(e, t, "end")} className="absolute inset-y-0 end-0 w-2 cursor-ew-resize rounded-e-md hover:bg-current/20" />
                            </>
                          )}
                          {/* The dots that link tasks (shown on hover): drag from one to another bar. */}
                          {manage && !drag &&
                            (["start", "end"] as const).map((side) => (
                              <span
                                key={side}
                                aria-hidden="true"
                                title={side === "end" ? tr("اسحب إلى مهمة تنتظر هذه", "Drag to a task that waits for this one") : tr("اسحب إلى مهمة تنتظرها هذه", "Drag to a task this one waits for")}
                                onPointerDown={(e) => startLink(e, t, side)}
                                onPointerMove={moveLink}
                                onPointerUp={endLink}
                                onClick={(e) => {
                                  e.preventDefault();
                                  e.stopPropagation();
                                }}
                                className={cn(
                                  "absolute top-1/2 z-10 hidden size-3.5 -translate-y-1/2 cursor-crosshair rounded-full border-2 border-accent bg-card group-hover/bar:block hover:scale-125 hover:bg-accent",
                                  side === "start" ? "-start-5" : "-end-5",
                                  linking?.from.id === t.id && linking.side === side && "block bg-accent",
                                )}
                              />
                            ))}
                          {/* What, when and who, on hover (and while dragging: the new days). */}
                          {!linking && (
                            <span
                              className={cn(
                                "pointer-events-none absolute start-0 z-20 w-72 flex-col gap-1.5 rounded-xl border border-line bg-card p-3.5 text-start text-[13px] font-normal text-text shadow-xl",
                                dragging ? "flex" : "hidden group-hover/bar:flex group-focus-visible/bar:flex",
                                above ? "bottom-full mb-1.5" : "top-full mt-1.5",
                              )}
                            >
                              <span className="flex items-center justify-between gap-2 text-muted">
                                <span dir="ltr">{t.code}</span>
                                {status && (
                                  <span className="flex items-center gap-1.5">
                                    <span className={cn("size-1.5 rounded-full", TONE_CLASS[tone].bar)} />
                                    {lang === "en" ? status.name_en : status.name}
                                  </span>
                                )}
                              </span>
                              <span className="text-[13px] leading-snug font-semibold" dir="auto">
                                {t.title}
                              </span>
                              <span className={cn("tabular-nums", dragging && "font-semibold text-accent-ink")}>{dates}</span>
                              {bar.late > 0 && <span className="text-danger">{tr(`متأخرة ${bar.late} ${bar.late === 1 ? "يوم" : "أيام"}`, `${bar.late} day${bar.late === 1 ? "" : "s"} late`)}</span>}
                              {warn === "clash" && <span className="text-danger">{tr("تبدأ قبل أن تنتهي مهمة تنتظرها.", "Starts before a task it waits for ends.")}</span>}
                              {t.blocked_reason && <span className="text-danger">{t.blocked_reason}</span>}
                              <span className="flex items-center gap-1.5 border-t border-line pt-1.5 text-muted">
                                {assignee && <Avatar user={assignee} size="sm" className="size-5 text-[10px]" />}
                                {nameOf(assignee)}
                                {helpers.length > 0 && <span>{tr(`ومعه ${helpers.map((u) => nameOf(u)).join("، ")}`, `with ${helpers.map((u) => nameOf(u)).join(", ")}`)}</span>}
                                {t.subtasks_total > 0 && <span className="ms-auto tabular-nums">{`${t.subtasks_done}/${t.subtasks_total}`}</span>}
                              </span>
                            </span>
                          )}
                        </Link>
                        {/* A bar too short for its name: the name follows it (and opens the task too). */}
                        {!inside && (
                          <Link
                            href={href}
                            onClick={(e) => openPeek(e, t.id)}
                            tabIndex={-1}
                            aria-hidden="true"
                            className="absolute top-1/2 flex max-w-72 -translate-y-1/2 items-center gap-1 truncate text-[13px] text-muted hover:text-text hover:underline"
                            style={{ insetInlineStart: left + Math.max(w, dw) + lateW + 8 }}
                            dir="auto"
                          >
                            {warn && <AlertTriangle size={12} className="shrink-0 text-danger" />}
                            {t.title}
                          </Link>
                        )}
                      </>
                    )}
                  </div>
                </div>
              );
            })}

            {/* ---- the arrows: a task that waits for another (press one to see or remove it) ---- */}
            {settings.links && links.length > 0 && (
              <svg
                aria-hidden="true"
                className="pointer-events-none absolute z-[3] overflow-visible"
                style={{ top: headerH, insetInlineStart: "var(--tl-list)", width, height, transform: rtl ? "scaleX(-1)" : undefined }}
              >
                <defs>
                  <marker id="tl-arrow" viewBox="0 0 8 8" refX="7" refY="4" markerWidth="7" markerHeight="7" orient="auto">
                    <path d="M0 0 8 4 0 8z" fill="var(--muted)" />
                  </marker>
                  <marker id="tl-arrow-clash" viewBox="0 0 8 8" refX="7" refY="4" markerWidth="7" markerHeight="7" orient="auto">
                    <path d="M0 0 8 4 0 8z" fill="var(--danger)" />
                  </marker>
                </defs>
                {links.map((l) => {
                  const a = rowOf.get(l.from);
                  const b = rowOf.get(l.to);
                  if (!a?.bar || !b?.bar) return null;
                  const ab = barNow(a.task, a.bar);
                  const bb = barNow(b.task, b.bar);
                  const x1 = x(ab.end) + dw;
                  const y1 = a.y + ROW / 2;
                  const x2 = x(bb.start);
                  const y2 = b.y + ROW / 2;
                  const bend = Math.max(14, Math.abs(x2 - x1) / 2);
                  const d = `M${x1} ${y1} C${x1 + bend} ${y1}, ${x2 - bend} ${y2}, ${x2 - 1} ${y2}`;
                  const on = arrow?.from === l.from && arrow.to === l.to;
                  return (
                    <g key={`${l.from}-${l.to}`}>
                      <path d={d} fill="none" strokeWidth={on ? 2.5 : 1.5} stroke={l.clash ? "var(--danger)" : on ? "var(--accent)" : "var(--muted)"} strokeDasharray={l.clash ? "4 3" : undefined} markerEnd={`url(#${l.clash ? "tl-arrow-clash" : "tl-arrow"})`} />
                      {/* A wide, invisible line over it, so the arrow is easy to press. */}
                      <path
                        d={d}
                        fill="none"
                        stroke="transparent"
                        strokeWidth={12}
                        className="cursor-pointer"
                        style={{ pointerEvents: "stroke" }}
                        onClick={(e) => setArrow({ from: l.from, to: l.to, x: e.clientX, y: e.clientY })}
                      />
                    </g>
                  );
                })}
              </svg>
            )}
            {!rows.length && <p className="px-4 py-10 text-center text-sm text-muted">{tr("لا مهام تطابق هذا العرض.", "No tasks match this view.")}</p>}
          </div>
        </div>

        {/* ---- in the corner, like Jira: Today and the time scale ---- */}
        <div className="pointer-events-none absolute end-3 bottom-3 z-40 flex">
          <div role="radiogroup" aria-label={tr("مقياس الوقت", "Time scale")} className="pointer-events-auto flex items-center gap-0.5 rounded-full border border-line bg-card p-1 shadow-card">
            <button type="button" onClick={() => toToday()} className="inline-flex items-center gap-1 rounded-full px-3 py-1 text-[13px] font-medium hover:bg-chip">
              <Crosshair size={13} aria-hidden="true" />
              {tr("اليوم", "Today")}
            </button>
            <span aria-hidden="true" className="mx-0.5 h-4 w-px bg-line" />
            {ZOOMS.map((z) => (
              <button
                key={z}
                type="button"
                role="radio"
                aria-checked={zoom === z}
                onClick={() => setZoom(z)}
                className={cn("rounded-full px-3 py-1 text-[13px]", zoom === z ? "bg-accent font-semibold text-on-accent" : "text-muted hover:text-text")}
              >
                {tr(...zoomWords[z])}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* ---- what the colours and lines mean (in a narrow window the room is for the calendar) ---- */}
      <div className={cn("flex flex-wrap items-center gap-x-4 gap-y-2 text-xs text-muted", fill && "max-lg:hidden")}>
        {STATUS_CATEGORIES.map((c) => (
          <span key={c} className="flex items-center gap-1.5">
            <span aria-hidden="true" className={cn("h-2.5 w-5 rounded-[3px] border border-current/20", TONE_CLASS[CATEGORY[c].tone].pill)} />
            {tr(CATEGORY[c].ar, CATEGORY[c].en)}
          </span>
        ))}
        <span className="flex items-center gap-1.5">
          <span aria-hidden="true" className="h-2.5 w-5 rounded-[3px] border border-danger/50 bg-[repeating-linear-gradient(135deg,var(--danger-soft)_0_3px,transparent_3px_6px)]" />
          {tr("تأخير بعد موعد التسليم", "Late past the due day")}
        </span>
        <span className="flex items-center gap-1.5">
          <svg aria-hidden="true" width="22" height="8" className="rtl:-scale-x-100">
            <path d="M1 4h16" stroke="var(--muted)" strokeWidth="1.5" />
            <path d="M15 0.5 21 4 15 7.5z" fill="var(--muted)" />
          </svg>
          {tr("تنتظر مهمة أخرى", "Waits for another task")}
        </span>
        <span className="flex items-center gap-1.5">
          <AlertTriangle size={12} aria-hidden="true" className="text-danger" />
          {tr("تحتاج انتباهاً", "Needs attention")}
        </span>
        {undated > 0 && <span>{tr(`${undated} بلا مواعيد`, `${undated} without dates`)}</span>}
        {manage && (
          <span className="text-faint">
            {tr("انقر مهمة لفتحها بجانب الجدول · اسحب الشريط لنقلها · اسحب من نقطة طرفه إلى مهمة أخرى لربطهما.", "Click a task to open it beside the timeline · drag a bar to move it · drag from its end dot to another task to link them.")}
          </span>
        )}
      </div>

      {/* The side panel, the line drawn while linking, and the arrow's menu: drawn straight into <body> (inside the
          page, the animated page box would move anything "fixed"). */}
      {typeof document !== "undefined" &&
        createPortal(
          <>
            {peeked && (
              <TimelinePeek
                key={peeked.id}
                task={peeked}
                project={project}
                tasks={everyTask}
                users={users}
                sprints={sprints}
                user={user}
                today={today}
                onMove={onMove}
                onOpen={setPeek}
                onClose={() => setPeek(undefined)}
                onSaved={reload}
              />
            )}
            {linking && (
              <svg aria-hidden="true" className="pointer-events-none fixed inset-0 z-[60] h-full w-full">
                <line x1={linking.x0} y1={linking.y0} x2={linking.x} y2={linking.y} stroke="var(--accent)" strokeWidth={2} strokeDasharray="5 4" />
                <circle cx={linking.x} cy={linking.y} r={4} fill="var(--accent)" />
              </svg>
            )}
            {arrow &&
              (() => {
                const from = everyTask.find((t) => t.id === arrow.from);
                const waiting = everyTask.find((t) => t.id === arrow.to);
                if (!from || !waiting) return null;
                return (
                  <div
                    data-arrow-menu
                    role="dialog"
                    aria-label={tr("ارتباط", "Link")}
                    className="fixed z-[60] flex w-64 flex-col gap-2 rounded-xl border border-line bg-card p-3 text-sm shadow-xl"
                    style={{ left: Math.min(arrow.x, window.innerWidth - 272), top: Math.min(arrow.y + 10, window.innerHeight - 140) }}
                  >
                    <p>
                      <button type="button" className="font-semibold text-accent-ink hover:underline" dir="ltr" onClick={() => setPeek(waiting.id)}>
                        {waiting.code}
                      </button>{" "}
                      {tr("تنتظر", "waits for")}{" "}
                      <button type="button" className="font-semibold text-accent-ink hover:underline" dir="ltr" onClick={() => setPeek(from.id)}>
                        {from.code}
                      </button>
                    </p>
                    <p className="text-xs text-muted" dir="auto">
                      {waiting.title} ← {from.title}
                    </p>
                    {manage && (
                      <button type="button" onClick={() => unlink(from.id, waiting.id)} className="self-start rounded-lg border border-line px-3 py-1.5 text-[13px] font-medium text-danger hover:border-danger">
                        {tr("أزل الارتباط", "Remove the link")}
                      </button>
                    )}
                  </div>
                );
              })()}
          </>,
          document.body,
        )}
    </div>
  );
}
