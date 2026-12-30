// The tiles about the person's own tasks, for everyone who is given work.
import { CalendarDays, CircleAlert, Flame, Layers, ListChecks, Target } from "lucide-react";
import Link from "next/link";
import { isDone, isFinished, lateDays, PrioritySign, type ProjectSummary } from "@/features/projects";
import { dateOf, myNumbers, openByProject, type Task, urgentFirst } from "@/features/tasks";
import { arN, enN, W } from "@/shared/lib/count-words";
import { useFmt } from "@/shared/lib/i18n";
import { markedFirst, useMarkedProjects } from "@/shared/lib/marked-projects";
import { cn, daysBetween, today } from "@/shared/lib/utils";
import { usePaged } from "@/shared/ui";
import { strength, week, weeksOf } from "../day";
import { Bars, Big, Ring, Tile } from "./tile";
import { WeekBars } from "./week-bars";

export interface Mine {
  tasks: Task[];
  projects: ProjectSummary[];
  day: string;
}
const byId = (projects: ProjectSummary[]) => new Map(projects.map((p) => [p.id, p]));
const openOf = ({ tasks, projects }: Mine) => {
  const of = byId(projects);
  return tasks.filter((t) => {
    const p = of.get(t.project_id);
    return !p || !isFinished(p, t);
  });
};

/** One task as a line: how far its steps are as a small ring, its name, its project and its day. All of it opens the task. */
function TaskLine({ task, project, day, where }: { task: Task; project?: ProjectSummary; day: string; where?: boolean }) {
  const { lang, due } = useFmt();
  const late = !!project && lateDays(project, task, day) > 0;
  return (
    <Link href={`/tasks/${task.id}`} className="gl-row">
      <Ring value={task.subtasks_total ? task.subtasks_done / task.subtasks_total : 0} size={20} />
      <span className="gl-row-words">
        <span dir="auto" className="gl-row-name">
          {task.title}
        </span>
        {where && project && <span className="gl-row-note">{lang === "en" && project.name_en ? project.name_en : project.name}</span>}
      </span>
      {task.due && <span className={cn("gl-when", late && "is-late")}>{due(daysBetween(day, task.due))}</span>}
    </Link>
  );
}

/** The three to do first: the longest late, then the most important, then the nearest. */
export function FirstThree(mine: Mine & { wide: number }) {
  const { tr } = useFmt();
  const of = byId(mine.projects);
  const three = urgentFirst(openOf(mine), mine.day).slice(0, 3);
  return (
    <Tile icon={Target} title={tr("ابدأ بهذه", "Top 3")} note={tr("الأكثر استعجالاً", "most urgent")} wide={mine.wide} className="gl-first">
      {three.length === 0 ? (
        <p className="gl-quiet">{tr("لا مهام مفتوحة لديك الآن.", "You have no open tasks right now.")}</p>
      ) : (
        <ol className="gl-rows">
          {three.map((t) => (
            <li key={t.id}>
              <TaskLine task={t} project={of.get(t.project_id)} day={mine.day} />
            </li>
          ))}
        </ol>
      )}
    </Tile>
  );
}

/** All my open tasks, the nearest day first. */
export function MyList(mine: Mine & { wide: number }) {
  const { tr, num } = useFmt();
  const of = byId(mine.projects);
  const open = openOf(mine).sort((a, b) => (a.due ?? "~").localeCompare(b.due ?? "~") || a.code.localeCompare(b.code, "en", { numeric: true }));
  const { items, pager, top } = usePaged(open, { size: 7, param: null, label: tr("صفحات مهامي", "My tasks pages") });
  return (
    <Tile icon={ListChecks} title={tr("مهامي", "My tasks")} href="/my-tasks" note={tr(`مفتوحة ${num(open.length)}`, `${open.length} open`)} wide={mine.wide} className="gl-tall">
      {open.length === 0 && <p className="gl-quiet">{tr("كل مهامك منجزة. حين تُسند إليك مهمة تظهر هنا.", "Everything is done. When you are given a task, it shows here.")}</p>}
      <ul ref={top} className="gl-rows">
        {items.map((t) => (
          <li key={t.id}>
            <TaskLine task={t} project={of.get(t.project_id)} day={mine.day} where />
          </li>
        ))}
      </ul>
      {open.length > 7 && <div className="gl-pager">{pager}</div>}
    </Tile>
  );
}

/** What is due in the seven days from today. */
export function MyWeek(mine: Mine & { wide: number }) {
  const { tr, num } = useFmt();
  const days = week(openOf(mine).map((t) => t.due), mine.day);
  const sum = days.reduce((n, d) => n + d.count, 0);
  return (
    <Tile icon={CalendarDays} title={tr("أسبوعي", "My week")} href="/my-tasks" note={tr(`اليوم ${num(days[0].count)}`, `${days[0].count} today`)} wide={mine.wide}>
      <Big of={tr("موعدها خلال 7 أيام", "due in 7 days")}>{num(sum)}</Big>
      <WeekBars days={days} lit={mine.day} name={(n) => tr(arN(n, W.task), enN(n, W.task))} />
    </Tile>
  );
}

export function MyLate(mine: Mine & { wide: number }) {
  const { tr, num, due } = useFmt();
  const n = myNumbers(mine.tasks, mine.projects, mine.day);
  return (
    <Tile icon={CircleAlert} title={tr("متأخرة", "Late")} href="/my-tasks?state=late" wide={mine.wide} className={cn("gl-small", n.late > 0 && "is-late")}>
      <Big of={tr(`من ${num(n.open)} مفتوحة`, `/ ${n.open} open`)}>{num(n.late)}</Big>
      <Bars value={n.open ? n.late / n.open : 0} />
      <p className="gl-foot">{n.late > 0 ? tr(`أقدمها ${due(-n.longestLate)}`, `the oldest: ${due(-n.longestLate)}`) : tr("كل شيء في موعده.", "Everything is on time.")}</p>
    </Tile>
  );
}

/** Every day of the last weeks as a square, lit by how many of my tasks were finished on it. */
export function MyDone(mine: Mine & { wide: number }) {
  const { tr, num, day: dayName } = useFmt();
  const of = byId(mine.projects);
  const dates = mine.tasks.flatMap((t) => {
    const p = of.get(t.project_id), at = p && isDone(p, t) ? dateOf(p, t, "done") : undefined;
    return at ? [today(0, new Date(at))] : [];
  });
  const weeks = weeksOf(dates, mine.day, 17);
  const most = Math.max(1, ...weeks.flat().map((d) => d?.count ?? 0));
  const sum = weeks.flat().reduce((n, d) => n + (d?.count ?? 0), 0);
  return (
    <Tile icon={Flame} title={tr("ما أنجزته", "What I finished")} href="/my-tasks?state=done" note={tr(`${arN(sum, W.task)} في 17 أسبوعاً`, `${enN(sum, W.task)} in 17 weeks`)} wide={mine.wide}>
      <div aria-hidden="true" className="gl-year">
        {weeks.map((w, i) => (
          <span key={i}>
            {w.map((d, k) => (
              <i key={k} data-lit={d ? strength(d.count, most) : undefined} data-now={d?.date === mine.day || undefined} title={d ? `${dayName(d.date)}: ${num(d.count)}` : undefined} />
            ))}
          </span>
        ))}
      </div>
    </Tile>
  );
}

/** My open tasks in each project, the most first. */
export function MyProjects(mine: Mine & { wide: number }) {
  const { tr, lang, num } = useFmt();
  const bars = markedFirst(openByProject(mine.tasks, mine.projects), useMarkedProjects());
  const { items, pager, top } = usePaged(bars, { size: 5, param: null, label: tr("صفحات مشاريعي", "My projects pages") });
  return (
    <Tile icon={Layers} title={tr("مهامي حسب المشروع", "My tasks by project")} href="/" note={tr("المفتوحة", "open")} wide={mine.wide}>
      {bars.length === 0 && <p className="gl-quiet">{tr("لا مهام مفتوحة لديك الآن.", "You have no open tasks right now.")}</p>}
      <ul ref={top} className="gl-meters">
        {items.map((b) => (
          <li key={b.id}>
            <Link href={`/projects/${b.id}`} className="gl-meter">
              <span className="gl-meter-name">
                <PrioritySign id={b.id} /> <bdi>{lang === "en" && b.name_en ? b.name_en : b.name}</bdi>
              </span>
              <b>{num(b.open)}</b>
              <Bars value={b.length} />
            </Link>
          </li>
        ))}
      </ul>
      {bars.length > 5 && <div className="gl-pager">{pager}</div>}
    </Tile>
  );
}
