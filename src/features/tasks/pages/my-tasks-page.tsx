import { useEffect } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { isCancelled, isFinished, lateDays, projectsApi, type ProjectSummary } from "@/features/projects";
import { useFmt } from "@/shared/lib/i18n";
import { isCeo } from "@/shared/lib/access";
import { usePageTitle } from "@/shared/lib/page-title";
import { useQueryParam } from "@/shared/lib/query-param";
import { useUser } from "@/shared/lib/session";
import { useLoad } from "@/shared/lib/use-load";
import { daysBetween, today as todayIso } from "@/shared/lib/utils";
import { Choices, Empty, ErrorBox, Greeting, LoadingBlock, PageHead, PriorityPill, Skeleton, StatusPill, usePaged } from "@/shared/ui";
import { tasksApi } from "../api";
import { fitsMine, MY_STATES, SHOW_NAMES, showChoices, type MyState } from "../board-filter";
import { MySummary, MySummarySkeleton, type ListPlace } from "../components/my-summary";
import { SortTools, useSortWords } from "../components/task-order";
import { TaskTimes } from "../components/task-times";
import { statusOf } from "../rules";
import { readSort, SORT_KEYS, sortTasks, type SortKey } from "../task-sort";
import type { Task } from "../types";

/** The groups, most urgent first. A task is in the first group it fits. */
const GROUPS = [
  { key: "late", ar: "متأخرة", en: "Late" },
  { key: "soon", ar: "خلال الأيام الثلاثة القادمة", en: "In the next 3 days" },
  { key: "later", ar: "لاحقاً", en: "Later" },
  { key: "none", ar: "بلا موعد تسليم", en: "No due date" },
  { key: "done", ar: "مكتملة", en: "Done" },
  { key: "cancelled", ar: "ملغاة", en: "Cancelled" },
] as const;
type GroupKey = (typeof GROUPS)[number]["key"];

/** Everything assigned to me, in every project, grouped by how urgent it is (the brief: "see the tasks assigned to me"). */
export function MyTasksPage() {
  const { tr } = useFmt();
  usePageTitle(tr("مهامي", "My tasks"));
  const user = useUser();
  const router = useRouter();
  // Nobody gives the CEO tasks (the page is not in their menu): an old link takes them to their dashboard.
  const ceo = isCeo(user);
  useEffect(() => {
    if (ceo) router.replace("/dashboard");
  }, [ceo, router]);
  const load = useLoad(() => (ceo ? new Promise<never>(() => {}) : Promise.all([tasksApi.myTasks(), projectsApi.projects()])), [ceo]);

  return (
    <div className="page-col flex flex-col gap-5">
      <Greeting user={user} tone="plain" size="md" />
      <PageHead title={tr("مهامي", "My tasks")} note={tr("كل ما أُسند إليك في كل المشاريع، الأقرب موعداً أولاً.", "Everything assigned to you in every project, the nearest due first.")} />
      {load.state.status === "loading" && (
        <LoadingBlock className="flex flex-col gap-6">
          {/* The summary's place first, then the rows of the list. */}
          <MySummarySkeleton />
          <div className="flex flex-col gap-2">
            {[0, 1, 2, 3].map((i) => (
              <Skeleton key={i} className="h-16 rounded-xl" />
            ))}
          </div>
        </LoadingBlock>
      )}
      {load.state.status === "error" && <ErrorBox error={load.state.error} onRetry={load.reload} />}
      {/* Completed projects don't show here (the client, 30 November 2026); they have their own page, /?show=done. */}
      {load.data && (
        <MyTasks
          tasks={load.data[0].filter((t) => load.data![1].find((p) => p.id === t.project_id)?.state !== "done")}
          projects={load.data[1].filter((p) => p.state !== "done")}
        />
      )}
    </div>
  );
}

function MyTasks({ tasks, projects }: { tasks: Task[]; projects: ProjectSummary[] }) {
  const { tr, num } = useFmt();
  // Which of them show, and the date that orders them (Ali, 29 December 2026), in the address: a task opened from the
  // list and then Back returns to the same choice.
  const [state, setState] = useQueryParam<MyState>("state", "open", MY_STATES);
  const [sort, setSort] = useQueryParam<SortKey>("sort", "", SORT_KEYS);
  const sortWords = useSortWords(sort);
  const day = todayIso();
  const projectOf = new Map(projects.map((p) => [p.id, p]));

  const groupOf = (t: Task): GroupKey => {
    const p = projectOf.get(t.project_id);
    if (p && isFinished(p, t)) return isCancelled(p, t) ? "cancelled" : "done";
    if (!t.due) return "none";
    if (p && lateDays(p, t, day) > 0) return "late";
    return daysBetween(day, t.due) <= 3 ? "soon" : "later";
  };
  const those = (s: MyState) => tasks.filter((t) => fitsMine(projectOf.get(t.project_id), t, s, day));
  const shown = those(state);
  const choices = [
    ...showChoices((s) => those(s).length, state === "all" ? "" : state).map(({ show, count }) => ({ key: show as MyState, label: tr(...SHOW_NAMES[show]), count: num(count), alert: show === "late" && count > 0 })),
    { key: "all" as MyState, label: tr("الكل", "All"), count: num(tasks.length) },
  ];
  const byDate = readSort(sort);
  // Each row says when it was made and moved, and its due day; the other dates are said when they order the list.
  const says = byDate && ["start", "done", "updated"].includes(byDate.by);
  // The usual order inside a group: the nearest due date first, then by code; finished work, the latest finished first.
  const usual = (key: GroupKey, list: Task[]) => sortTasks(list, key === "done" ? { by: "done", dir: "desc" } : key === "cancelled" ? { by: "moved", dir: "desc" } : { by: "due", dir: "asc" }, (t) => projectOf.get(t.project_id));

  const pickSort = (next: SortKey) => {
    setSort(next);
    // Open tasks have no completion date: this order is for the completed ones.
    if (readSort(next)?.by === "done" && state !== "all" && state !== "done") setState("done");
  };
  /** A summary tile was pressed: show those tasks and bring them into view. */
  const show = (place: ListPlace) => {
    setState(place === "late" || place === "review" || place === "done" ? place : "open");
    if (place === "soon") setSort("");
    // After they are drawn; a group with no tasks falls back to the top of the list.
    requestAnimationFrame(() => {
      const target = (place === "soon" && document.getElementById("group-soon")) || document.getElementById("my-list-top");
      target?.scrollIntoView({ behavior: "smooth", block: "start" });
    });
  };

  if (tasks.length === 0) {
    return <Empty title={tr("لا توجد مهام مسندة إليك", "No tasks assigned to you")} body={tr("حين يسند إليك مدير القسم مهمة، تظهر هنا.", "When a department manager gives you a task, it shows here.")} />;
  }

  const name = state === "all" ? tr("كل المهام", "All tasks") : state === "open" ? tr("مهام مفتوحة", "Open tasks") : tr(...SHOW_NAMES[state]);
  const list = { projectOf, day, resetOn: [state, sort] };
  return (
    <div className="flex flex-col gap-6">
      {/* The summary first: my numbers, my projects, my statuses and how much is done. The list is under it. */}
      <MySummary tasks={tasks} projects={projects} today={day} onShow={show} />

      <div id="my-list-top" className="flex scroll-mt-24 flex-col gap-3">
        <Choices label={tr("اعرض المهام حسب حالتها", "Show tasks by their state")} items={choices} value={state} onChange={setState} />
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p role="status" className="text-sm text-muted">{tr(`${name}: ${num(shown.length)}`, `${name}: ${shown.length}`)}</p>
          <SortTools value={sort} onChange={pickSort} />
        </div>
      </div>

      {shown.length === 0 && <p className="tl-empty">{tr("لا مهام لك في هذه الحالة الآن.", "None of your tasks are in this state now.")}</p>}

      {/* Sorted by a date, they are one list from first to last: groups by urgency would break the order. */}
      {byDate && sortWords
        ? shown.length > 0 && <TaskGroup {...list} id="sorted" title={sortWords.name} tasks={sortTasks(shown, byDate, (t) => projectOf.get(t.project_id))} dateOf={says ? sortWords.dateOf : undefined} />
        : GROUPS.map((g) => {
            const inGroup = shown.filter((t) => groupOf(t) === g.key);
            return inGroup.length > 0 && <TaskGroup key={g.key} {...list} id={g.key} title={tr(g.ar, g.en)} tasks={usual(g.key, inGroup)} />;
          })}
    </div>
  );
}

/**
 * One urgency group (or the whole list, when it is sorted by a date), in pages of its own: paging the whole list and
 * then grouping would split "Late" across pages. Each group keeps its page in the address under its own name
 * (?later-page=2), so coming back from a task returns to the same page. The heading counts the whole group.
 */
function TaskGroup({
  id,
  title,
  tasks,
  projectOf,
  day,
  resetOn,
  dateOf,
}: {
  id: string;
  title: string;
  tasks: Task[];
  projectOf: Map<number, ProjectSummary>;
  day: string;
  /** Another choice starts at page 1. */
  resetOn: unknown;
  /** What to say of the date the list is sorted by, instead of the due day. */
  dateOf?: (project: ProjectSummary | undefined, task: Task) => string;
}) {
  const { tr, lang, due, day: dayText } = useFmt();
  const { items, pager, top } = usePaged(tasks, { label: tr(`صفحات ${title}`, `${title} pages`), param: `${id}-page`, resetOn });

  return (
    <section aria-labelledby={`group-${id}`} className="flex flex-col gap-2">
      <h2 ref={top} id={`group-${id}`} className={id === "late" ? "scroll-mt-24 font-semibold text-danger" : "scroll-mt-24 font-semibold"}>
        {title} <span className="num text-sm font-normal text-muted">({tasks.length})</span>
      </h2>
      <ul className="flex flex-col gap-2">
        {items.map((t) => {
          const p = projectOf.get(t.project_id);
          const status = p ? statusOf(p, t.status) : undefined;
          const late = !!p && lateDays(p, t, day) > 0;
          const finished = !!p && isFinished(p, t);
          const when = dateOf ? dateOf(p, t) : !t.due ? "" : finished ? (id === "sorted" ? tr(`التسليم ${dayText(t.due)}`, `Due ${dayText(t.due)}`) : "") : due(daysBetween(day, t.due));
          return (
            <li key={t.id}>
              {/* The whole row is one link to the task (click anywhere). */}
              <Link
                href={`/tasks/${t.id}`}
                className="flex flex-wrap items-center gap-x-4 gap-y-1.5 rounded-xl border border-line bg-card px-4 py-3 transition-colors hover:border-accent"
              >
                <span className="flex min-w-0 flex-1 basis-60 flex-col gap-0.5">
                  <span className="text-xs text-muted">
                    <span dir="ltr">{t.code}</span> · {p ? (lang === "en" && p.name_en ? p.name_en : p.name) : ""}
                  </span>
                  <span className="font-medium">{t.title}</span>
                  <TaskTimes task={t} className="mt-0.5" />
                </span>
                <span className="flex flex-wrap items-center gap-2">
                  {status && <StatusPill status={status} />}
                  <PriorityPill priority={t.priority} />
                  {when && <span className={late && !dateOf ? "text-[13px] font-medium text-danger" : "text-[13px] text-muted"}>{when}</span>}
                </span>
              </Link>
            </li>
          );
        })}
      </ul>
      {pager}
    </section>
  );
}
