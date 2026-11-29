import { CalendarClock, ChevronDown, Crosshair } from "lucide-react";
import Link from "next/link";
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import type { Project, Sprint } from "@/features/projects";
import type { StatusTone, User } from "@/shared/api/types";
import { useFmt } from "@/shared/lib/i18n";
import { useMay } from "@/shared/lib/site";
import { cn, daysBetween } from "@/shared/lib/utils";
import { Avatar, Button, Empty, errorText, Select, TONE_CLASS, useToast } from "@/shared/ui";
import { tasksApi } from "../api";
import { canManageTasks, statusOf } from "../rules";
import {
  addDays,
  barOf,
  DAY_WIDTH,
  dayX,
  dependencyLinks,
  dragBar,
  dragPatch,
  groupSpan,
  groupTasks,
  HEADER_UNITS,
  segments,
  timelineRange,
  zoomFor,
  ZOOMS,
  type Bar,
  type DragEdge,
  type GroupBy,
  type TimelineGroup,
  type Zoom,
} from "../timeline";
import type { Task } from "../types";

const ROW = 40;
const GROUP_ROW = 36;
const ZOOM_KEY = "p3.timeline.zoom";

type Row = { kind: "group"; group: TimelineGroup; y: number } | { kind: "task"; task: Task; bar?: Bar; y: number; index: number };

interface Props {
  project: Project;
  tasks: Task[];
  users: User[];
  sprints: Sprint[];
  user: User;
  today: string;
  reload: () => void;
}

/**
 * The project's timeline (the client, 29 November 2026: "just like Jira, a timeline to see what and when and who"):
 * every task is a bar from its start to its due day, in rows by phase, person or sprint, under a calendar of months and
 * days, with today, the sprints, the late part of each late task, and an arrow to each task that waits for another (red
 * when the plan can't work). A bar or a row opens its task. Whoever may change due days drags a bar to move the task,
 * or one of its ends to change the start or the due day (with a mouse; on a phone the bars only open their task).
 * In Arabic the time runs from right to left, like the text.
 */
export function Timeline({ project, tasks, users, sprints, user, today, reload }: Props) {
  const { tr, lang, day } = useFmt();
  const rtl = lang === "ar";
  const toast = useToast();
  const may = useMay();
  const canDrag = canManageTasks(user, project) && may(user, "change_due") && project.state !== "done";

  // Days saved by a drag show at once, until the reloaded tasks arrive (a new `tasks` list drops them).
  const [pending, setPending] = useState<{ of: Task[]; days: Record<number, Pick<Task, "start" | "due">> }>({ of: tasks, days: {} });
  const shown = useMemo(() => {
    const over = pending.of === tasks ? pending.days : {};
    return tasks.map((t) => (over[t.id] ? { ...t, ...over[t.id] } : t));
  }, [tasks, pending]);

  const [groupBy, setGroupBy] = useState<GroupBy>(project.phases.length ? "phase" : "person");
  const [people, setPeople] = useState<number[]>([]);
  const [closed, setClosed] = useState<string[]>([]);
  const bars = useMemo(() => new Map(shown.map((t) => [t.id, barOf(project, t, today)])), [shown, project, today]);
  const range = useMemo(() => timelineRange(project, [...bars.values()].filter((b): b is Bar => !!b), sprints, today), [project, bars, sprints, today]);
  const [zoom, setZoomState] = useState<Zoom>(() => {
    try {
      const saved = localStorage.getItem(ZOOM_KEY) as Zoom | null;
      if (saved && ZOOMS.includes(saved)) return saved;
    } catch {}
    return zoomFor(range.days);
  });
  const setZoom = (z: Zoom) => {
    setZoomState(z);
    try {
      localStorage.setItem(ZOOM_KEY, z);
    } catch {}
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

  const members = users.filter((u) => project.member_ids.includes(u.id) || tasks.some((t) => t.assignee_id === u.id));
  const filtered = people.length ? shown.filter((t) => people.includes(t.assignee_id ?? -1)) : shown;
  const groups = groupTasks(filtered, groupBy, project, sprints, members);
  const undated = filtered.filter((t) => !bars.get(t.id)).length;

  // The rows, top to bottom, with where each one starts (for the arrows).
  const rows: Row[] = [];
  let y = 0;
  let index = 0;
  for (const g of groups) {
    if (groupBy !== "none") {
      rows.push({ kind: "group", group: g, y });
      y += GROUP_ROW;
    }
    if (closed.includes(g.key)) continue;
    for (const t of g.tasks) {
      rows.push({ kind: "task", task: t, bar: bars.get(t.id), y, index: index++ });
      y += ROW;
    }
  }
  const height = y;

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
  const onMove = (e: React.PointerEvent) => {
    const s = dragStart.current;
    if (!s) return;
    const dx = (e.clientX - s.x) * (rtl ? -1 : 1);
    if (Math.abs(dx) > 3) s.moved = true;
    const days = Math.round(dx / dw);
    if (s.moved && (drag?.days !== days || drag.id !== s.id)) setDrag({ id: s.id, edge: s.edge, days });
  };
  const onUp = async (t: Task) => {
    const s = dragStart.current;
    dragStart.current = undefined;
    if (!s) return;
    const days = drag?.id === t.id ? drag.days : 0;
    setDrag(undefined);
    if (!s.moved) return;
    justDragged.current = true;
    setTimeout(() => (justDragged.current = false), 0);
    const bar = bars.get(t.id);
    const patch = bar && dragPatch(t, bar, s.edge, days);
    if (!patch) return;
    const next = { start: patch.start ?? t.start, due: patch.due ?? t.due };
    setPending({ of: tasks, days: { ...(pending.of === tasks ? pending.days : {}), [t.id]: next } });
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

  if (!tasks.length) {
    return <Empty title={tr("لا مهام بعد", "No tasks yet")} body={tr("أضف مهاماً بمواعيد بدء وتسليم لتظهر على الجدول الزمني.", "Add tasks with start and due days to see them on the timeline.")} />;
  }

  const nameOf = (u?: User) => (u ? (lang === "en" && u.name_en ? u.name_en : u.name) : tr("غير مُسندة", "Unassigned"));
  const groupLabel = (g: TimelineGroup): React.ReactNode => {
    if (groupBy === "phase") return g.key === "none" ? tr("بلا مرحلة", "No phase") : project.phases.find((p) => String(p.id) === g.key)?.name;
    if (groupBy === "sprint") {
      const s = sprints.find((x) => String(x.id) === g.key);
      return s ? `${s.name}${s.closed_at ? tr(" · منتهية", " · ended") : ""}` : tr("قائمة الانتظار", "Backlog");
    }
    const u = users.find((p) => String(p.id) === g.key);
    return (
      <span className="flex min-w-0 items-center gap-2">
        {u && <Avatar user={u} size="sm" />}
        <span className="truncate">{nameOf(u)}</span>
      </span>
    );
  };

  const [top, bottom] = HEADER_UNITS[zoom];
  const topCells = segments(range.from, to, top);
  const bottomCells = segments(range.from, to, bottom);
  const monthF = new Intl.DateTimeFormat(rtl ? "ar-IQ-u-nu-latn" : "en-GB", { month: "long", year: "numeric" });
  const shortMonthF = new Intl.DateTimeFormat(rtl ? "ar-IQ-u-nu-latn" : "en-GB", { month: zoom === "quarters" ? "short" : "long" });
  const asDate = (d: string) => new Date(d + "T00:00:00");
  const topLabel = (d: string) => {
    if (top === "month") return monthF.format(asDate(d));
    const q = Math.floor(asDate(d).getMonth() / 3) + 1;
    return tr(`الربع ${q} · ${asDate(d).getFullYear()}`, `Q${q} ${asDate(d).getFullYear()}`);
  };
  const links = dependencyLinks(project, filtered, today);
  const rowOf = new Map(rows.filter((r) => r.kind === "task").map((r) => [(r as Extract<Row, { kind: "task" }>).task.id, r]));
  const headerH = sprints.length ? 74 : 52;
  const zoomWords: Record<Zoom, [string, string]> = { weeks: ["أسابيع", "Weeks"], months: ["أشهر", "Months"], quarters: ["أرباع", "Quarters"] };
  const tones = [...new Set(project.statuses.map((s) => s.tone))];

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3">
          <label className="flex items-center gap-2 text-[13px] text-muted">
            {tr("التجميع حسب", "Group by")}
            <Select value={groupBy} onChange={(e) => setGroupBy(e.target.value as GroupBy)} className="h-9 w-auto text-text">
              {project.phases.length > 0 && <option value="phase">{tr("المرحلة", "Phase")}</option>}
              <option value="person">{tr("الشخص", "Person")}</option>
              {project.uses_sprints && <option value="sprint">{tr("الدورة", "Sprint")}</option>}
              <option value="none">{tr("بلا تجميع", "Nothing")}</option>
            </Select>
          </label>
          {/* Who: press people to see only their tasks (press again to show everyone). */}
          <div role="group" aria-label={tr("عرض مهام أشخاص", "Show people's tasks")} className="flex items-center gap-1">
            {members.map((u) => {
              const on = people.includes(u.id);
              return (
                <button
                  key={u.id}
                  type="button"
                  aria-pressed={on}
                  aria-label={tr(`مهام ${nameOf(u)}`, `${nameOf(u)}'s tasks`)}
                  title={nameOf(u)}
                  onClick={() => setPeople(on ? people.filter((p) => p !== u.id) : [...people, u.id])}
                  className={cn("rounded-full p-0.5 ring-2 transition-[box-shadow,opacity]", on ? "ring-accent" : "ring-transparent hover:ring-line-strong", people.length && !on && "opacity-50")}
                >
                  <Avatar user={u} size="sm" />
                </button>
              );
            })}
            {people.length > 0 && (
              <button type="button" onClick={() => setPeople([])} className="ms-1 rounded-md px-2 py-1 text-[13px] text-accent-ink hover:bg-chip">
                {tr("الكل", "Everyone")}
              </button>
            )}
          </div>
        </div>
        <div className="flex items-center gap-2">
          <Button variant="secondary" size="sm" pill onClick={() => toToday()}>
            <Crosshair size={14} aria-hidden="true" />
            {tr("اليوم", "Today")}
          </Button>
          <div role="radiogroup" aria-label={tr("مقياس الوقت", "Time scale")} className="flex gap-0.5 rounded-full bg-chip p-0.5">
            {ZOOMS.map((z) => (
              <button
                key={z}
                type="button"
                role="radio"
                aria-checked={zoom === z}
                onClick={() => setZoom(z)}
                className={cn("rounded-full px-3 py-1 text-[13px]", zoom === z ? "bg-card font-semibold shadow-card" : "text-muted hover:text-text")}
              >
                {tr(...zoomWords[z])}
              </button>
            ))}
          </div>
        </div>
      </div>

      <div
        ref={scroller}
        role="region"
        aria-label={tr("الجدول الزمني للمهام", "Task timeline")}
        className="relative max-h-[70vh] overflow-auto overscroll-x-contain rounded-xl border border-line bg-card [--tl-list:9.5rem] sm:[--tl-list:18rem]"
      >
        <div className="relative" style={{ width: `calc(var(--tl-list) + ${width}px)` }}>
          {/* ---- the calendar ---- */}
          <div className="sticky top-0 z-30 flex border-b border-line bg-card" style={{ height: headerH }}>
            <div ref={list} className="sticky start-0 z-40 flex w-(--tl-list) shrink-0 items-end border-e border-line bg-card px-3 pb-2 text-xs font-semibold text-muted">
              {tr("المهمة", "Task")}
            </div>
            <div className="relative shrink-0" style={{ width }}>
              {topCells.map((c) => (
                <div key={c.start} className="absolute top-0 flex h-6 items-center overflow-hidden border-s border-line px-2 text-xs font-semibold whitespace-nowrap" style={{ insetInlineStart: x(c.start), width: c.days * dw }}>
                  {c.days * dw >= 60 && topLabel(c.start)}
                </div>
              ))}
              {bottomCells.map((c) => {
                const d = asDate(c.start);
                const isToday = c.start === today && bottom === "day";
                return (
                  <div
                    key={c.start}
                    className={cn("absolute top-6 flex h-[26px] items-center justify-center overflow-hidden border-s border-line/70 text-[11px] whitespace-nowrap text-muted tabular-nums", bottom !== "day" && "justify-start px-1.5")}
                    style={{ insetInlineStart: x(c.start), width: c.days * dw }}
                  >
                    {bottom === "day" ? (
                      <span className={cn(isToday && "font-bold text-accent-ink", d.getDay() === 5 && !isToday && "text-faint")}>{d.getDate()}</span>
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
                  className={cn("absolute top-[54px] flex h-[16px] items-center overflow-hidden rounded-[4px] px-1.5 text-[10px] font-semibold whitespace-nowrap", s.closed_at ? "bg-chip text-faint" : "bg-accent-soft text-accent-ink")}
                  style={{ insetInlineStart: x(s.start) + 1, width: (daysBetween(s.start, s.end) + 1) * dw - 2 }}
                >
                  {s.name}
                </div>
              ))}
              {/* The project's planned end. */}
              <span className="absolute bottom-0 z-10 rounded-t-[4px] border border-b-0 border-dashed border-line-strong bg-card px-1 text-[10px] leading-4 text-muted" style={{ insetInlineStart: x(project.end) + dw }}>
                {tr("نهاية المشروع", "Project end")}
              </span>
              {/* Today's mark in the calendar. */}
              <span className="absolute bottom-0 z-10 -translate-x-1/2 rounded-t-[4px] bg-accent px-1 text-[10px] leading-4 font-semibold text-on-accent rtl:translate-x-1/2" style={{ insetInlineStart: x(today) + dw / 2 }}>
                {tr("اليوم", "Today")}
              </span>
            </div>
          </div>

          {/* ---- behind the bars: week lines, the project's end, today ---- */}
          <div aria-hidden="true" className="pointer-events-none absolute z-0" style={{ top: headerH, insetInlineStart: "var(--tl-list)", width, height }}>
            {(bottom === "day" ? segments(range.from, to, "week") : bottomCells).map((c) => (
              <span key={c.start} className="absolute inset-y-0 border-s border-line/60" style={{ insetInlineStart: x(c.start) }} />
            ))}
            {sprints
              .filter((s) => !s.closed_at && s.start <= today && today <= s.end)
              .map((s) => (
                <span key={s.id} className="absolute inset-y-0 bg-accent-soft/35" style={{ insetInlineStart: x(s.start), width: (daysBetween(s.start, s.end) + 1) * dw }} />
              ))}
            <span className="absolute inset-y-0 border-s-2 border-dashed border-line-strong" style={{ insetInlineStart: x(project.end) + dw }} title={tr("نهاية المشروع", "Project end")} />
            <span className="absolute inset-y-0 w-0.5 bg-accent" style={{ insetInlineStart: x(today) + dw / 2 - 1 }} />
          </div>

          {/* ---- the rows ---- */}
          {rows.map((r) => {
            if (r.kind === "group") {
              const g = r.group;
              const open = !closed.includes(g.key);
              const span = groupSpan(project, g.tasks, today);
              return (
                <div key={`g-${g.key}`} className="flex border-b border-line bg-card-2/70" style={{ height: GROUP_ROW }}>
                  <button
                    type="button"
                    aria-expanded={open}
                    onClick={() => setClosed(open ? [...closed, g.key] : closed.filter((k) => k !== g.key))}
                    className="sticky start-0 z-20 flex w-(--tl-list) shrink-0 items-center gap-2 border-e border-line bg-card-2 px-3 text-start text-[13px] font-semibold hover:bg-chip"
                  >
                    <ChevronDown size={14} aria-hidden="true" className={cn("shrink-0 text-muted transition-transform", !open && (rtl ? "rotate-90" : "-rotate-90"))} />
                    <span className="min-w-0 flex-1 truncate">{groupLabel(g)}</span>
                    <span className="shrink-0 text-xs font-normal text-muted tabular-nums">{g.tasks.length}</span>
                  </button>
                  <div className="relative shrink-0" style={{ width }}>
                    {span && (
                      <span
                        aria-hidden="true"
                        className="absolute top-1/2 h-2 -translate-y-1/2 overflow-hidden rounded-full bg-text/15"
                        style={{ insetInlineStart: x(span.start), width: (daysBetween(span.start, span.end) + 1) * dw }}
                      >
                        <span className="absolute inset-y-0 start-0 bg-text/45" style={{ width: `${span.ratio * 100}%` }} />
                      </span>
                    )}
                  </div>
                </div>
              );
            }
            const t = r.task;
            const status = statusOf(project, t.status);
            const tone: StatusTone = status?.tone ?? "new";
            const assignee = users.find((u) => u.id === t.assignee_id);
            const href = `/tasks/${t.id}`;
            const bar = r.bar && barNow(t, r.bar);
            const left = bar ? x(bar.start) : 0;
            const w = bar ? (daysBetween(bar.start, bar.end) + 1) * dw : 0;
            const inside = w >= 84;
            const dragging = drag?.id === t.id;
            const above = r.index > 2;
            const dates = bar ? (bar.start === bar.end ? day(bar.end) : `${day(bar.start)} – ${day(bar.end)}`) : tr("بلا مواعيد", "No dates");
            return (
              <div key={t.id} className="group/row relative flex border-b border-line/70 last:border-b-0 hover:z-[5] hover:bg-chip/40" style={{ height: ROW }}>
                {/* The task's name: the whole cell opens it. */}
                <Link href={href} className="sticky start-0 z-20 flex w-(--tl-list) shrink-0 items-center gap-2 border-e border-line bg-card px-3 group-hover/row:bg-card-2">
                  <span aria-hidden="true" className={cn("size-2 shrink-0 rounded-full", TONE_CLASS[tone].bar)} />
                  <span className="hidden shrink-0 text-[11px] text-muted sm:inline" dir="ltr">
                    {t.code}
                  </span>
                  <span className="min-w-0 flex-1 truncate text-[13px] font-medium" dir="auto">
                    <span className="sr-only sm:hidden">{t.code} </span>
                    {t.title}
                  </span>
                  {assignee && <Avatar user={assignee} size="sm" className="hidden sm:inline-flex" />}
                </Link>

                <div className="relative shrink-0" style={{ width }}>
                  {!bar ? (
                    <Link href={href} tabIndex={-1} aria-hidden="true" className="absolute top-1/2 -translate-y-1/2 rounded-md border border-dashed border-line-strong px-2 py-0.5 text-[11px] text-faint hover:border-accent hover:text-accent-ink" style={{ insetInlineStart: x(today) + dw }}>
                      {tr("بلا مواعيد", "No dates")}
                    </Link>
                  ) : (
                    <>
                      {/* The late part: from the due day to today, striped red. */}
                      {bar.late > 0 && (
                        <span
                          aria-hidden="true"
                          className="absolute top-1/2 h-[22px] -translate-y-1/2 rounded-e-md border border-s-0 border-danger/50 bg-[repeating-linear-gradient(135deg,var(--danger-soft)_0_4px,transparent_4px_8px)]"
                          style={{ insetInlineStart: left + w, width: Math.max(0, daysBetween(bar.end, today)) * dw }}
                          title={tr(`متأخرة ${bar.late} يوم`, `${bar.late} days late`)}
                        />
                      )}
                      <Link
                        href={href}
                        draggable={false}
                        aria-label={[t.code, t.title, dates, assignee && nameOf(assignee)].filter(Boolean).join(tr("، ", ", "))}
                        onClick={(e) => {
                          if (justDragged.current) e.preventDefault();
                        }}
                        onPointerDown={(e) => onDown(e, t, "move")}
                        onPointerMove={onMove}
                        onPointerUp={() => onUp(t)}
                        onPointerCancel={() => {
                          dragStart.current = undefined;
                          setDrag(undefined);
                        }}
                        className={cn(
                          "group/bar absolute top-1/2 flex h-[26px] -translate-y-1/2 items-center gap-1.5 rounded-md border px-1.5 text-xs font-medium shadow-[0_1px_0_rgb(0_0_0/0.04)] transition-[box-shadow] hover:shadow-card focus-visible:outline-2 focus-visible:outline-accent",
                          TONE_CLASS[tone].pill,
                          bar.late > 0 ? "border-danger/60" : "border-current/20",
                          bar.point && "justify-center px-0",
                          canDrag && "cursor-grab active:cursor-grabbing",
                          dragging && "z-10 shadow-card ring-2 ring-accent",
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
                            {assignee && w >= 120 && <Avatar user={assignee} size="sm" className="relative -ms-0.5 size-5 text-[10px]" />}
                            <span className="relative min-w-0 truncate" dir="auto">
                              {t.title}
                            </span>
                          </>
                        )}
                        {canDrag && !bar.point && (
                          <>
                            <span aria-hidden="true" onPointerDown={(e) => onDown(e, t, "start")} className="absolute inset-y-0 start-0 w-2 cursor-ew-resize rounded-s-md hover:bg-current/20" />
                            <span aria-hidden="true" onPointerDown={(e) => onDown(e, t, "end")} className="absolute inset-y-0 end-0 w-2 cursor-ew-resize rounded-e-md hover:bg-current/20" />
                          </>
                        )}
                        {/* What, when and who, on hover (and while dragging: the new days). */}
                        <span
                          className={cn(
                            "pointer-events-none absolute start-0 z-20 w-64 flex-col gap-1.5 rounded-lg border border-line bg-card p-3 text-start text-xs font-normal text-text shadow-xl",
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
                          {t.blocked_reason && <span className="text-danger">{t.blocked_reason}</span>}
                          <span className="flex items-center gap-1.5 border-t border-line pt-1.5 text-muted">
                            {assignee && <Avatar user={assignee} size="sm" className="size-5 text-[10px]" />}
                            {nameOf(assignee)}
                            {t.subtasks_total > 0 && <span className="ms-auto tabular-nums">{`${t.subtasks_done}/${t.subtasks_total}`}</span>}
                          </span>
                        </span>
                      </Link>
                      {/* A bar too short for its name: the name follows it (and opens the task too). */}
                      {!inside && (
                        <Link
                          href={href}
                          tabIndex={-1}
                          aria-hidden="true"
                          className="absolute top-1/2 max-w-64 -translate-y-1/2 truncate text-xs text-muted hover:text-text hover:underline"
                          style={{ insetInlineStart: left + Math.max(w, dw) + (bar.late > 0 ? Math.max(0, daysBetween(bar.end, today)) * dw : 0) + 6 }}
                          dir="auto"
                        >
                          {t.title}
                        </Link>
                      )}
                    </>
                  )}
                </div>
              </div>
            );
          })}

          {/* ---- the arrows: a task that waits for another ---- */}
          {links.length > 0 && (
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
                const a = rowOf.get(l.from) as Extract<Row, { kind: "task" }> | undefined;
                const b = rowOf.get(l.to) as Extract<Row, { kind: "task" }> | undefined;
                if (!a?.bar || !b?.bar) return null;
                const ab = barNow(a.task, a.bar);
                const bb = barNow(b.task, b.bar);
                const x1 = x(ab.end) + dw;
                const y1 = a.y + ROW / 2;
                const x2 = x(bb.start);
                const y2 = b.y + ROW / 2;
                const bend = Math.max(14, Math.abs(x2 - x1) / 2);
                const d = `M${x1} ${y1} C${x1 + bend} ${y1}, ${x2 - bend} ${y2}, ${x2 - 1} ${y2}`;
                return <path key={`${l.from}-${l.to}`} d={d} fill="none" strokeWidth={1.5} stroke={l.clash ? "var(--danger)" : "var(--muted)"} strokeDasharray={l.clash ? "4 3" : undefined} markerEnd={`url(#${l.clash ? "tl-arrow-clash" : "tl-arrow"})`} />;
              })}
            </svg>
          )}
          {!rows.length && <p className="px-4 py-10 text-center text-sm text-muted">{tr("لا مهام لهؤلاء الأشخاص.", "No tasks for these people.")}</p>}
        </div>
      </div>

      {/* ---- what the colours and lines mean ---- */}
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-xs text-muted">
        {tones.map((tone) => (
          <span key={tone} className="flex items-center gap-1.5">
            <span aria-hidden="true" className={cn("h-2.5 w-5 rounded-[3px] border border-current/20", TONE_CLASS[tone].pill)} />
            {lang === "en" ? project.statuses.find((s) => s.tone === tone)!.name_en : project.statuses.find((s) => s.tone === tone)!.name}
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
          <svg aria-hidden="true" width="22" height="8" className="rtl:-scale-x-100">
            <path d="M1 4h16" stroke="var(--danger)" strokeWidth="1.5" strokeDasharray="4 3" />
            <path d="M15 0.5 21 4 15 7.5z" fill="var(--danger)" />
          </svg>
          {tr("تبدأ قبل أن تنتهي التي تنتظرها", "Starts before the one it waits for ends")}
        </span>
        {undated > 0 && <span>{tr(`${undated} بلا مواعيد`, `${undated} without dates`)}</span>}
        {canDrag && <span className="text-faint">{tr("اسحب الشريط لنقل المهمة، أو طرفه لتغيير البدء أو التسليم.", "Drag a bar to move a task, or an end to change its start or due day.")}</span>}
      </div>
    </div>
  );
}
