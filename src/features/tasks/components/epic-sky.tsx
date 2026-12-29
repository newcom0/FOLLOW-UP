import { CalendarDays, ChevronLeft, ChevronRight, Plus } from "lucide-react";
import { useLayoutEffect, useRef, useState } from "react";
import type { Project } from "@/features/projects";
import type { User } from "@/shared/api/types";
import { arN, enN, W } from "@/shared/lib/count-words";
import { useFmt } from "@/shared/lib/i18n";
import { cn } from "@/shared/lib/utils";
import { Avatar, AvatarStack } from "@/shared/ui";
import { EPIC_PAGE, epicColor, epicTone, epicStats, NO_EPIC, planetSize, ratioArc, ringSpots, tasksOf, type EpicStats } from "../epics";
import { statusOf } from "../rules";
import type { Epic, Task } from "../types";
import { OpenDone } from "./open-done";

/** One planet of the sky: a track, or the tasks in none (`epic` undefined). */
interface Body {
  key: number;
  epic?: Epic;
  stats: EpicStats;
}

/**
 * A project's tracks (محاور, its epics) as planets round the project (Yasser, 19 December 2026: "when I press a project
 * I see the epics… information when hover… if you enter the epic you will see the task and sub tasks"). The project is
 * the orb in the middle with its progress; each track is a planet of its colour, as big as its work, with a ring of how
 * much of it is done. Pointing at a planet (or reaching it with the keyboard) shows its card: what it is about, its
 * numbers, its owner, its people and its end. Pressing it enters the track. The tasks in no track have their own dim
 * planet. Eight planets at a time, with pages. On a phone the planets line up as cards with their numbers showing.
 */
export function EpicSky({
  project,
  epics,
  tasks,
  users,
  today,
  onOpen,
  onAdd,
}: {
  project: Project;
  epics: Epic[];
  tasks: Task[];
  users: User[];
  today: string;
  onOpen: (key: number) => void;
  /** Add a track (only for those who may). */
  onAdd?: () => void;
}) {
  const { tr, lang, num, pct, day } = useFmt();
  const rtl = lang === "ar";
  const byId = new Map(users.map((u) => [u.id, u]));
  const finished = (t: Task) => {
    const tone = statusOf(project, t.status)?.tone;
    return tone === "done" || tone === "cancelled";
  };
  const bodies: Body[] = epics.map((e) => ({ key: e.id, epic: e, stats: epicStats(tasksOf(e.id, tasks, epics), finished, today) }));
  const loose = tasksOf(NO_EPIC, tasks, epics);
  if (loose.length) bodies.push({ key: NO_EPIC, stats: epicStats(loose, finished, today) });

  // A track is completed when all its tasks are. In a completed project all of them show at once.
  const [over, setOver] = useState(false);
  const isOver = (b: Body) => b.stats.total > 0 && !b.stats.open;
  const sorts = project.state !== "done" && bodies.length > 0;
  const list = sorts ? bodies.filter((b) => isOver(b) === over) : bodies;

  const [page, setPage] = useState(0);
  const pages = Math.max(1, Math.ceil(list.length / EPIC_PAGE));
  const at = Math.min(page, pages - 1);
  const shown = list.slice(at * EPIC_PAGE, at * EPIC_PAGE + EPIC_PAGE);

  // The sky's width, for the ellipse the planets sit on.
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
  const rx = Math.max(220, Math.min(w * 0.36, 430));
  const ry = 205;
  const spots = ringSpots(shown.length, rx, ry, shown.length === 2 ? 0 : -90);

  const all = epicStats(tasks, finished, today);
  const name = lang === "en" && project.name_en ? project.name_en : project.name;

  return (
    <div className="ep">
      {sorts && (
        <OpenDone
          label={tr("المحاور", "Tracks")}
          open={bodies.filter((b) => !isOver(b)).length}
          done={bodies.filter(isOver).length}
          showsDone={over}
          onChange={(v) => {
            setOver(v);
            setPage(0);
          }}
        />
      )}
      <div ref={stage} className="ep-sky" style={{ "--ep-h": `${h}px` } as React.CSSProperties}>
        {/* The lines from the project to each planet (wide screens), mirrored in Arabic. */}
        {w > 0 && (
          <svg aria-hidden="true" className="ep-lines" width={w} height={h} viewBox={`${-w / 2} ${-h / 2} ${w} ${h}`} style={rtl ? { transform: "scaleX(-1)" } : undefined}>
            <ellipse cx={0} cy={0} rx={rx} ry={ry} className="ep-orbit" />
            {spots.map((s, i) => (
              <line key={shown[i].key} x1={0} y1={0} x2={s.x} y2={s.y} className="ep-line" style={{ "--i": i } as React.CSSProperties} />
            ))}
          </svg>
        )}

        {/* The project in the middle. */}
        <div className="ep-core" role="img" aria-label={tr(`${name}: أُنجز ${pct(all.ratio)}`, `${name}: ${pct(all.ratio)} done`)}>
          <Ring size={124} ratio={all.ratio} color="var(--accent)" />
          <span className="ep-core-ball num">{pct(all.ratio)}</span>
          <span className="ep-core-name" dir="auto">
            {name}
          </span>
          <span className="ep-core-meta num">
            {tr(`${arN(epics.length, W.track)} · ${arN(tasks.length, W.task)}`, `${enN(epics.length, W.track)} · ${enN(tasks.length, W.task)}`)}
          </span>
        </div>

        <ul className="ep-planets" aria-label={tr("محاور المشروع", "The project's tracks")}>
          {shown.map((b, i) => {
            const s = spots[i] ?? { x: 0, y: 0 };
            const size = planetSize(b.stats.total);
            const owner = b.epic?.owner_id ? byId.get(b.epic.owner_id) : undefined;
            const people = b.stats.people.flatMap((id) => byId.get(id) ?? []);
            const title = b.epic ? b.epic.title : tr("بلا محور", "No track");
            const color = b.epic ? epicColor(b.epic.tone) : "var(--muted)";
            const late = b.epic?.due && b.epic.due < today && b.stats.open > 0;
            const cardId = `ep-card-${b.key}`;
            return (
              <li
                key={b.key}
                data-tone={b.epic ? epicTone(b.epic.tone) : undefined}
                className={cn("ep-body", !b.epic && "is-loose", s.y > 40 && "is-low")}
                style={{ "--x": `${rtl ? -s.x : s.x}px`, "--y": `${s.y}px`, "--ep": color, "--sz": `${size}px`, "--i": i } as React.CSSProperties}
              >
                <button type="button" className="ep-planet" data-track={b.key} onClick={() => onOpen(b.key)} aria-describedby={cardId}>
                  <span className="ep-ball" aria-hidden="true">
                    <Ring size={size + 18} ratio={b.stats.ratio} color={color} />
                    <i />
                    {/* Who answers for it, on its edge (Yasser, 29 December 2026); the name is in its card. */}
                    {owner && <Avatar user={owner} size="sm" className="ep-lead" />}
                  </span>
                  <span className="ep-name" dir="auto">
                    {title}
                  </span>
                  <span className="ep-meta num">
                    {tr(`${arN(b.stats.total, W.task)} · ${pct(b.stats.ratio)}`, `${enN(b.stats.total, W.task)} · ${pct(b.stats.ratio)}`)}
                    {b.stats.late > 0 && <b className="ep-late">{tr(`${num(b.stats.late)} متأخرة`, `${b.stats.late} late`)}</b>}
                  </span>
                </button>

                {/* Its card: on hover or keyboard focus on a computer, always under it on a phone. */}
                <div id={cardId} role="tooltip" className="ep-card">
                  <p className="ep-card-kicker">
                    {b.epic ? (
                      <span dir="ltr" className="num">
                        {b.epic.code}
                      </span>
                    ) : (
                      <span>{tr("مهام لم تُضف إلى محور", "Tasks in no track")}</span>
                    )}
                    {b.epic?.due && (
                      <span className={cn("ep-card-due", late && "is-late")}>
                        <CalendarDays size={12} aria-hidden="true" />
                        {tr(`حتى ${day(b.epic.due)}`, `Until ${day(b.epic.due)}`)}
                      </span>
                    )}
                  </p>
                  <b className="ep-card-title" dir="auto">
                    {title}
                  </b>
                  {b.epic?.description && (
                    <span className="ep-card-text" dir="auto">
                      {b.epic.description}
                    </span>
                  )}
                  <span className="ep-card-bar" aria-hidden="true">
                    <i style={{ inlineSize: `${b.stats.ratio * 100}%` }} />
                  </span>
                  <span className="ep-card-stats">
                    <span>
                      <b className="num">{num(b.stats.total)}</b>
                      {tr("مهام", "Tasks")}
                    </span>
                    <span>
                      <b className="num">{num(b.stats.done)}</b>
                      {tr("منجزة", "Done")}
                    </span>
                    <span className={cn(b.stats.late > 0 && "is-bad")}>
                      <b className="num">{num(b.stats.late)}</b>
                      {tr("متأخرة", "Late")}
                    </span>
                    <span>
                      <b className="num">
                        {num(b.stats.subDone)}/{num(b.stats.subTotal)}
                      </b>
                      {tr("فرعية", "Sub-tasks")}
                    </span>
                  </span>
                  {(owner || people.length > 0) && (
                    <span className="ep-card-people">
                      {owner && (
                        <span className="ep-card-owner">
                          <Avatar user={owner} size="sm" />
                          <span>
                            <small>{tr("المسؤول", "Owner")}</small>
                            {lang === "en" && owner.name_en ? owner.name_en : owner.name}
                          </span>
                        </span>
                      )}
                      {people.length > 0 && <AvatarStack users={people} max={4} />}
                    </span>
                  )}
                  <span className="ep-card-hint">{tr("اضغط لعرض مهام المحور", "Press to enter the track and see its tasks")}</span>
                </div>
              </li>
            );
          })}
        </ul>

        {bodies.length > 0 && list.length === 0 && <p className="ep-empty">{over ? tr("لا محاور مكتملة بعد.", "No completed tracks yet.") : tr("كل المحاور مكتملة.", "Every track is completed.")}</p>}
        {bodies.length === 0 && (
          <p className="ep-empty">{onAdd ? tr("لا محاور بعد. أضف أول محور لتجمع المهام الكبيرة فيه.", "No tracks yet. Add the first one to group the big pieces of work.") : tr("لا محاور ولا مهام بعد.", "No tracks or tasks yet.")}</p>
        )}

        <div className="ep-foot">
          {onAdd && (
            <button type="button" className="ep-add" onClick={onAdd}>
              <Plus size={15} aria-hidden="true" />
              {tr("محور جديد", "New track")}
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
    </div>
  );
}

/** A thin ring round a planet: the track behind, the done share drawn over it from the top. */
export function Ring({ size, ratio, color }: { size: number; ratio: number; color: string }) {
  const c = size / 2;
  const r = c - 3;
  return (
    <svg className="ep-ring" width={size} height={size} viewBox={`0 0 ${size} ${size}`} aria-hidden="true">
      <circle cx={c} cy={c} r={r} className="ep-ring-track" />
      {ratio > 0 && <path d={ratioArc(c, r, ratio)} className="ep-ring-done" style={{ stroke: `var(--ep-line, ${color})` }} />}
    </svg>
  );
}
