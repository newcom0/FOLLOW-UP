import { useRef } from "react";
import { requestStage } from "@/features/monitoring";
import { myNumbers } from "@/features/tasks";
import { totals } from "@/features/reports";
import { navFor } from "@/shared/lib/access";
import { arN, enN, G, W } from "@/shared/lib/count-words";
import { useFmt } from "@/shared/lib/i18n";
import { usePageTitle } from "@/shared/lib/page-title";
import { useUser } from "@/shared/lib/session";
import { today } from "@/shared/lib/utils";
import { ErrorBox, LoadingBlock } from "@/shared/ui";
import { Activity, AllLate, Bugs, Decide, Flow, Plan, Teams } from "../components/company-tiles";
import { DayTile } from "../components/day-tile";
import { Gaps } from "../components/gaps";
import { Birthdays, Here, MyToday, News, Waiting } from "../components/shared-tiles";
import { FirstThree, MyDone, MyLate, MyList, MyProjects, MyWeek } from "../components/task-tiles";
import { type GlanceData, useGlance } from "../use-glance";

/**
 * The whole day on one page (Yasser, 30 December 2026: "a pure dashboard without a map… it only has a dashboard", after
 * the planner of his video): tiles of glass of many sizes, close together, over one light. It is the first page in the
 * themes that are only a dashboard, for every job: who is given tasks sees theirs, who sees the reports sees everyone's.
 * Every tile opens the page behind it, and nothing on it is invented.
 */
export function GlancePage() {
  const { tr } = useFmt();
  usePageTitle(tr("لوحة التحكم", "Dashboard"));
  const load = useGlance(useUser());
  if (load.state.status === "error") return <ErrorBox error={load.state.error} onRetry={load.reload} />;
  return load.data ? <Board data={load.data} /> : <Waits />;
}

function Board({ data }: { data: GlanceData }) {
  const { tr } = useFmt();
  const user = useUser();
  const board = useRef<HTMLDivElement>(null);
  const { projects, tasks, users, news, numbers, week, notes } = data;
  const day = today();
  const mine = tasks && { tasks, projects, day };
  const ceo = user.role === "ceo", monitor = user.role === "monitor";
  const teamPages = navFor(user.role).some((n) => n.key === "teams");

  // One true sentence under the hello, and how much is done: my own tasks, else everyone's.
  const n = mine && myNumbers(tasks, projects, day);
  const all = numbers && totals(numbers);
  const line = n
    ? n.dueToday + n.late > 0
      ? [n.dueToday > 0 && tr(`موعد اليوم: ${arN(n.dueToday, W.task)}`, `${enN(n.dueToday, W.task)} due today`), n.late > 0 && tr(`متأخرة: ${arN(n.late, W.task)}`, `${n.late} late`)].filter(Boolean).join(tr("، ", ", ")) + "."
      : n.dueWeek > 0
        ? tr(`لا موعد اليوم. خلال الأسبوع: ${arN(n.dueWeek, W.task)}.`, `Nothing due today. This week: ${enN(n.dueWeek, W.task)}.`)
        : tr("لا موعد هذا الأسبوع. وقت مناسب للتقدّم.", "Nothing is due this week. A good time to get ahead.")
    : all
      ? all.attention.length > 0
        ? tr(`تحتاج إلى قرار: ${arN(all.attention.length, W.project)}.`, `${enN(all.attention.length, W.project)} ${all.attention.length === 1 ? "needs" : "need"} a decision.`)
        : tr("كل المشاريع في موعدها وعلى خطتها.", "Every project is on time and on plan.")
      : tr(`في الموقع ${arN(projects.length, W.project)} مفتوحة.`, `${enN(projects.length, W.project)} open on the site.`);

  return (
    <div ref={board} className="gl">
      <Gaps board={board} />
      <div className="gl-line-of">
        <DayTile user={user} line={line} done={n && n.total > 0 ? n.ratio : all ? all.ratio : undefined} doneName={n && n.total > 0 ? tr("من مهامي", "my tasks") : tr("المنجز", "done")} />
        {mine ? <FirstThree {...mine} wide={4} /> : numbers && <Decide numbers={numbers} wide={4} />}
        {mine && <MyToday wide={3} />}
        {ceo && notes && <Waiting notes={notes.filter((x) => x.ceo_state === "new")} href="/inbox" title={tr("ملاحظات المتابعة", "Monitoring notes")} wide={3} />}
        {monitor && notes && <Waiting notes={notes.filter((x) => x.kind === "request" && x.author_id !== user.id && ["waiting", "to_send"].includes(requestStage(x)))} href="/monitoring/requests" title={tr("طلبات الموظفين", "Employee requests")} wide={3} />}
        {!mine && !ceo && !monitor && <Here users={users} wide={3} />}
      </div>

      <div className="gl-line-of">
        {mine ? <MyList {...mine} wide={5} /> : numbers && <Plan projects={numbers.projects} wide={5} />}
        <div className="gl-side" style={{ "--wide": 7 } as React.CSSProperties}>
          <div className="gl-line-of">
            {mine ? <MyWeek {...mine} wide={4} /> : week && <Activity happenings={week.happenings} wide={4} />}
            {mine ? <MyLate {...mine} wide={3} /> : numbers && <AllLate numbers={numbers} wide={3} />}
          </div>
          <div className="gl-line-of">
            {mine && <MyDone {...mine} wide={4} />}
            {!mine && numbers && <Flow numbers={numbers} wide={4} />}
            {(mine || ceo || monitor) && <Here users={users} wide={3} />}
            {!mine && !ceo && !monitor && numbers && <Bugs numbers={numbers} wide={3} />}
          </div>
        </div>
      </div>

      {mine && numbers && (
        <div className="gl-line-of">
          <Plan projects={numbers.projects} wide={5} />
          <Teams teams={numbers.teams} pages={teamPages} wide={4} />
          <div className="gl-side" style={{ "--wide": 3 } as React.CSSProperties}>
            <AllLate numbers={numbers} wide={1} />
            <Bugs numbers={numbers} wide={1} />
          </div>
        </div>
      )}
      <div className="gl-line-of">
        {!mine && numbers && <Teams teams={numbers.teams} pages={teamPages} wide={5} />}
        {mine && <MyProjects {...mine} wide={6} />}
        {news && <News news={news} wide={4} />}
        {(ceo || monitor) && numbers && <Bugs numbers={numbers} wide={3} />}
      </div>
      {monitor && (
        <div className="gl-line-of">
          <Birthdays users={users} day={day} wide={1} />
        </div>
      )}
    </div>
  );
}

/** The first moment: the same tiles, empty. */
function Waits() {
  const board = useRef<HTMLDivElement>(null);
  return (
    <LoadingBlock className="gl-wait">
      <div ref={board} className="gl">
        <Gaps board={board} />
        {[
          [5, 4, 3],
          [5, 4, 3],
          [4, 4, 4],
        ].map((line, i) => (
          <div key={i} className="gl-line-of">
            {line.map((wide, k) => (
              <div key={k} className="gl-tile" style={{ "--wide": wide } as React.CSSProperties} />
            ))}
          </div>
        ))}
      </div>
    </LoadingBlock>
  );
}
