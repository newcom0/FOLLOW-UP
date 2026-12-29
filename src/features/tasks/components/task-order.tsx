import { ArrowDownWideNarrow, ArrowUpNarrowWide } from "lucide-react";
import type { Project } from "@/features/projects";
import { BOARD_SHOWS, type BoardShow } from "@/shared/lib/board-link";
import { useFmt } from "@/shared/lib/i18n";
import { Select } from "@/shared/ui";
import { fitsShow, SHOW_NAMES, showChoices } from "../board-filter";
import { dateOf, firstWay, readSort, SORT_BY, turned, type SortBy, type SortKey, type TaskSort } from "../task-sort";
import type { Task } from "../types";

/** Each date: in the menu, beside a task, and what is said of a task that has none. */
const DATES: Record<SortBy, { menu: [string, string]; said: [string, string]; none: [string, string] }> = {
  created: { menu: ["حسب تاريخ الإنشاء", "By date created"], said: ["أُنشئت", "Created"], none: ["بلا تاريخ إنشاء", "No creation date"] },
  start: { menu: ["حسب تاريخ البدء", "By start date"], said: ["تبدأ", "Starts"], none: ["بلا تاريخ بدء", "No start date"] },
  due: { menu: ["حسب موعد التسليم", "By due date"], said: ["التسليم", "Due"], none: ["بلا موعد تسليم", "No due date"] },
  moved: { menu: ["حسب آخر نقل", "By last move"], said: ["نُقلت", "Moved"], none: ["لم تُنقل", "Not moved"] },
  done: { menu: ["حسب تاريخ الإكمال", "By date completed"], said: ["اكتملت", "Completed"], none: ["لم تكتمل بعد", "Not completed yet"] },
  updated: { menu: ["حسب آخر تحديث", "By last update"], said: ["حُدّثت", "Updated"], none: ["بلا تحديث", "No update"] },
};

function wayName({ by, dir }: TaskSort): [string, string] {
  if (by === "due") return dir === "asc" ? ["الأقرب أولاً", "Nearest first"] : ["الأبعد أولاً", "Farthest first"];
  return dir === "asc" ? ["الأقدم أولاً", "Oldest first"] : ["الأحدث أولاً", "Newest first"];
}

/** The chosen order in words ("By date created, newest first"), and a task's own date of it ("Created 29 Dec"), so the order can be seen. */
export function useSortWords(value: SortKey) {
  const { tr, day, dateTime } = useFmt();
  const sort = readSort(value);
  if (!sort) return null;
  const { menu, said, none } = DATES[sort.by];
  const [ar, en] = wayName(sort);
  return {
    name: tr(`${menu[0]}، ${ar}`, `${menu[1]}, ${en.toLowerCase()}`),
    dateOf: (project: Pick<Project, "statuses"> | undefined, task: Task) => {
      const at = dateOf(project, task, sort.by);
      if (!at) return tr(...none);
      // Start and due are days; the others happened at a time.
      return `${tr(...said)} ${sort.by === "start" || sort.by === "due" ? day(at) : dateTime(at)}`;
    },
  };
}

/** Which date orders the tasks, and which way: a menu, and beside it a button that turns the order round. */
export function SortTools({ value, onChange }: { value: SortKey; onChange: (value: SortKey) => void }) {
  const { tr } = useFmt();
  const sort = readSort(value);
  const Icon = sort?.dir === "asc" ? ArrowUpNarrowWide : ArrowDownWideNarrow;
  return (
    <span className="flex items-center gap-2">
      <Select aria-label={tr("رتّب المهام", "Sort the tasks")} value={sort?.by ?? ""} onChange={(e) => onChange(e.target.value ? firstWay(e.target.value as SortBy) : "")} className="h-10 w-auto max-w-52">
        <option value="">{tr("الترتيب المعتاد", "Usual order")}</option>
        {SORT_BY.map((by) => (
          <option key={by} value={by}>
            {tr(...DATES[by].menu)}
          </option>
        ))}
      </Select>
      {sort && (
        <button type="button" onClick={() => onChange(turned(sort))} title={sort.dir === "asc" ? tr("ترتيب تصاعدي، اضغط لعكسه", "Ascending, press to turn it round") : tr("ترتيب تنازلي، اضغط لعكسه", "Descending, press to turn it round")} className="bc-chip whitespace-nowrap">
          <Icon size={15} aria-hidden="true" />
          {tr(...wayName(sort))}
        </button>
      )}
    </span>
  );
}

/** Which of a project's tasks show: all, the open, the late, or those in one state, each with how many there are. */
export function ShowSelect({ project, tasks, today, value, onChange }: { project: Project; tasks: Task[]; today: string; value: BoardShow; onChange: (value: BoardShow) => void }) {
  const { tr, num } = useFmt();
  return (
    <Select aria-label={tr("اعرض حالة", "Show a state")} value={value} onChange={(e) => onChange(BOARD_SHOWS.find((s) => s === e.target.value) ?? "")} className="h-10 w-auto max-w-52">
      <option value="">{tr("كل الحالات", "All states")}</option>
      {showChoices((show) => tasks.filter((t) => fitsShow(project, t, show, today)).length, value).map(({ show, count }) => (
        <option key={show} value={show}>
          {`${tr(...SHOW_NAMES[show])} (${num(count)})`}
        </option>
      ))}
    </Select>
  );
}
