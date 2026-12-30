// The tiles about everyone's work, for whoever sees the reports: the projects against their plan, the teams, the numbers.
import { Bug, CalendarRange, Clock, Gavel, GitCommitHorizontal, Users } from "lucide-react";
import Link from "next/link";
import type { Happening } from "@/features/overview";
import { PrioritySign } from "@/features/projects";
import { planHealth, totals, workFlow, type Overview, type ProjectRow, type TeamRow } from "@/features/reports";
import { arN, enN, G, W } from "@/shared/lib/count-words";
import { useFmt } from "@/shared/lib/i18n";
import { markedFirst, useMarkedProjects } from "@/shared/lib/marked-projects";
import { cn, today } from "@/shared/lib/utils";
import { usePaged } from "@/shared/ui";
import { onWheel, week } from "../day";
import { Bars, Big, Tile } from "./tile";
import { WeekBars } from "./week-bars";

const useNameOf = () => {
  const { lang } = useFmt();
  return (x: { name: string; name_en?: string }) => (lang === "en" && x.name_en ? x.name_en : x.name);
};

/** The running projects, each with how far it is and where its plan says it should be; the ones behind come first. */
export function Plan({ projects, wide }: { projects: ProjectRow[]; wide: number }) {
  const { tr, num, pct } = useFmt();
  const nameOf = useNameOf();
  const marks = useMarkedProjects();
  const health = planHealth(projects);
  const running = projects.filter((p) => p.state === "active").sort((a, b) => Number(b.overdue || b.behind) - Number(a.overdue || a.behind) || a.ratio - a.planned_ratio - (b.ratio - b.planned_ratio));
  const { items, pager, top } = usePaged(markedFirst(running, marks), { size: 6, param: null, label: tr("صفحات المشاريع", "Projects pages") });
  return (
    <Tile icon={CalendarRange} title={tr("المشاريع أمام خطتها", "Projects against plan")} href="/?show=active" note={tr(`على الخطة ${num(health.onPlan)} من ${num(health.running)}`, `${health.onPlan} of ${health.running} on plan`)} wide={wide} className="gl-tall">
      {running.length === 0 && <p className="gl-quiet">{tr("لا مشاريع نشطة الآن.", "No active projects right now.")}</p>}
      <ul ref={top} className="gl-meters">
        {items.map((p) => (
          <li key={p.id}>
            <Link href={`/projects/${p.id}`} className={cn("gl-meter", (p.overdue || p.behind) && "is-late")}>
              <span className="gl-meter-name">
                <PrioritySign id={p.id} /> <bdi>{nameOf(p)}</bdi>
              </span>
              <b dir="ltr">{pct(p.ratio)}</b>
              <Bars value={p.ratio} plan={p.end ? p.planned_ratio : undefined} />
              <span className="gl-meter-note">
                {p.end ? tr(`الخطة اليوم ${pct(p.planned_ratio)}`, `plan today ${pct(p.planned_ratio)}`) : tr("بلا موعد نهائي", "no deadline")}
                {p.late > 0 && tr(` · متأخرة ${num(p.late)}`, ` · ${p.late} late`)}
                {p.overdue && tr(" · تجاوز موعده", " · past its end")}
              </span>
            </Link>
          </li>
        ))}
      </ul>
      {running.length > 6 && <div className="gl-pager">{pager}</div>}
    </Tile>
  );
}

/** The three that wait for a decision: past their end, or far behind their plan. */
export function Decide({ numbers, wide }: { numbers: Overview; wide: number }) {
  const { tr, num, pct } = useFmt();
  const nameOf = useNameOf();
  const waiting = markedFirst(totals(numbers).attention, useMarkedProjects());
  return (
    <Tile icon={Gavel} title={tr("تحتاج إلى قرار", "Needs a decision")} href="/?show=attention" note={num(waiting.length)} wide={wide} className="gl-first">
      {waiting.length === 0 ? (
        <p className="gl-quiet">{tr("كل المشاريع في موعدها وعلى خطتها.", "Every project is on time and on plan.")}</p>
      ) : (
        <ul className="gl-rows">
          {waiting.slice(0, 3).map((p) => (
            <li key={p.id}>
              <Link href={`/projects/${p.id}`} className="gl-row">
                <span className="gl-row-words">
                  <span className="gl-row-name">
                    <PrioritySign id={p.id} /> <bdi>{nameOf(p)}</bdi>
                  </span>
                  <span className="gl-row-note">{p.overdue ? tr("تجاوز موعد انتهائه", "past its end day") : tr("متأخر عن الخطة", "behind the plan")}</span>
                </span>
                <span dir="ltr" className="gl-when is-late">
                  {pct(p.ratio)}
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </Tile>
  );
}

/** Late tasks over all the projects one sees. */
export function AllLate({ numbers, wide }: { numbers: Overview; wide: number }) {
  const { tr, num } = useFmt();
  const { tasks } = totals(numbers);
  return (
    <Tile icon={Clock} title={tr("مهام متأخرة", "Late tasks")} href="/?show=attention" wide={wide} className={cn("gl-small", tasks.late > 0 && "is-late")}>
      <Big of={tr(`من ${num(tasks.left)} متبقية`, `/ ${tasks.left} left`)}>{num(tasks.late)}</Big>
      <Bars value={tasks.left ? tasks.late / tasks.left : 0} />
      <p className="gl-foot">{tasks.blocked > 0 ? tr(`متوقفة: ${num(tasks.blocked)}`, `${tasks.blocked} blocked`) : tr("لا شيء متوقف.", "Nothing is blocked.")}</p>
    </Tile>
  );
}

export function Bugs({ numbers, wide }: { numbers: Overview; wide: number }) {
  const { tr, num } = useFmt();
  const { bugs } = numbers;
  return (
    <Tile icon={Bug} title={tr("أخطاء مفتوحة", "Open bugs")} href={bugs.late > 0 ? "/bugs?show=late" : "/bugs"} wide={wide} className={cn("gl-small", bugs.late > 0 && "is-late")}>
      <Big of={tr(`أُغلقت ${num(bugs.closed)}`, `${bugs.closed} closed`)}>{num(bugs.open)}</Big>
      <p className="gl-foot">{tr(`متأخرة ${num(bugs.late)} · حرجة ${num(bugs.critical_open)}`, `${bugs.late} late · ${bugs.critical_open} critical`)}</p>
    </Tile>
  );
}

/** Where everyone's work is now, each share as a row of bars. */
export function Flow({ numbers, wide }: { numbers: Overview; wide: number }) {
  const { tr, num } = useFmt();
  const flow = workFlow(numbers);
  const all = flow.open + flow.done;
  const rows = [
    { key: "done", name: tr("منجزة", "Done"), value: flow.done },
    { key: "doing", name: tr("قيد العمل", "In work"), value: Math.max(0, flow.open - flow.review - flow.blocked) },
    { key: "review", name: tr("قيد المراجعة", "In review"), value: flow.review },
    { key: "blocked", name: tr("متوقفة", "Blocked"), value: flow.blocked },
  ];
  return (
    <Tile icon={GitCommitHorizontal} title={tr("أين العمل الآن", "Where the work is")} href="/reports?tab=people" note={tr(arN(all, W.task), enN(all, W.task))} wide={wide}>
      <ul className="gl-meters is-two">
        {rows.map((r) => (
          <li key={r.key} className="gl-meter">
            <span className="gl-meter-name">{r.name}</span>
            <b>{num(r.value)}</b>
            <Bars value={all ? r.value / all : 0} />
          </li>
        ))}
      </ul>
    </Tile>
  );
}

const MOST_ARMS = 8;
/**
 * The teams as a wheel: an arm for each, the point on it as far out as the share of its tasks that is done, and all of them
 * joined into one shape. Two teams make no shape: they are rows of bars, as is every team past the eighth.
 */
export function Teams({ teams, pages, wide }: { teams: TeamRow[]; pages: boolean; wide: number }) {
  const { tr, num, pct } = useFmt();
  const nameOf = useNameOf();
  const href = (t: TeamRow) => (pages ? `/teams/${t.team_id}` : `/reports?tab=people&team=${t.team_id}`);
  const on = teams.slice(0, MOST_ARMS), n = on.length;
  const last = [...teams].sort((a, b) => a.ratio - b.ratio)[0];
  const at = (i: number, v: number) => {
    const p = onWheel(i, n, v * 100);
    return `${p.x.toFixed(1)},${p.y.toFixed(1)}`;
  };
  return (
    <Tile icon={Users} title={tr("مستوى الفرق", "Team levels")} href={pages ? "/teams" : "/reports?tab=people"} note={tr(arN(teams.length, W.team), enN(teams.length, W.team))} wide={wide}>
      {n === 0 && <p className="gl-quiet">{tr("لا توجد مهام لفرق بعد.", "No team tasks yet.")}</p>}
      {n >= 3 ? (
        <div className="gl-wheel">
          <svg viewBox="-104 -104 208 208" aria-hidden="true">
            {[0.25, 0.5, 0.75, 1].map((r) => (
              <polygon key={r} points={on.map((_, i) => at(i, r)).join(" ")} />
            ))}
            {on.map((t, i) => (
              <line key={t.team_id} x2={onWheel(i, n, 100).x} y2={onWheel(i, n, 100).y} />
            ))}
            <polygon className="gl-wheel-shape" points={on.map((t, i) => at(i, Math.max(0.03, t.ratio))).join(" ")} />
            {on.map((t, i) => {
              const p = onWheel(i, n, Math.max(0.03, t.ratio) * 100);
              return <circle key={t.team_id} cx={p.x} cy={p.y} r="3.4" />;
            })}
          </svg>
          <ul>
            {on.map((t, i) => {
              const p = onWheel(i, n, 1);
              return (
                <li key={t.team_id} style={{ left: `${50 + p.x * 41}%`, top: `${50 + p.y * 44}%` }}>
                  <Link href={href(t)} title={tr(`${arN(t.members, W.member)} · مفتوحة ${num(t.open)} · متأخرة ${num(t.late)}`, `${enN(t.members, W.member)} · ${t.open} open · ${t.late} late`)}>
                    <bdi>{nameOf(t)}</bdi> <b dir="ltr">{pct(t.ratio)}</b>
                  </Link>
                </li>
              );
            })}
          </ul>
        </div>
      ) : (
        <ul className="gl-meters">
          {on.map((t) => (
            <li key={t.team_id}>
              <Link href={href(t)} className="gl-meter">
                <span className="gl-meter-name">
                  <bdi>{nameOf(t)}</bdi>
                </span>
                <b dir="ltr">{pct(t.ratio)}</b>
                <Bars value={t.ratio} />
              </Link>
            </li>
          ))}
        </ul>
      )}
      {n >= 3 && last && <p className="gl-foot">{tr(`الأقل إنجازاً الآن: ${nameOf(last)}. ابدأ منه.`, `Lowest right now: ${nameOf(last)}. Start there.`)}</p>}
    </Tile>
  );
}

/** How much happened on each of the last seven days, in every project. */
export function Activity({ happenings, wide }: { happenings: Happening[]; wide: number }) {
  const { tr, num } = useFmt();
  const day = today();
  const days = week(happenings.map((h) => today(0, new Date(h.at))), today(-6));
  const sum = days.reduce((n, d) => n + d.count, 0);
  return (
    <Tile icon={CalendarRange} title={tr("حركة الأسبوع", "This week")} href="/overview" note={tr(`المعدل ${num(Math.round(sum / 7))} في اليوم`, `${Math.round(sum / 7)} a day on average`)} wide={wide}>
      <Big of={tr("تحديثاً اليوم", "updates today")}>{num(days[6].count)}</Big>
      <WeekBars days={days} lit={day} name={(n) => tr(arN(n, G.update), enN(n, W.update))} />
    </Tile>
  );
}
