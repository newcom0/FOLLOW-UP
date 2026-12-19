import Link from "next/link";
import type { Task } from "@/features/tasks";
import type { User } from "@/shared/api/types";
import { useFmt } from "@/shared/lib/i18n";
import { today as todayIso } from "@/shared/lib/utils";
import { Pill, usePaged } from "@/shared/ui";
import { BUG_STATUS, SEVERITY } from "../labels";
import { bugLateDays, SEVERITY_ORDER } from "../rules";
import type { Bug } from "../types";

/** The most severe first, then the nearest fix day. */
export const bySeverity = (a: Bug, b: Bug) => SEVERITY_ORDER.indexOf(a.severity) - SEVERITY_ORDER.indexOf(b.severity) || (a.due ?? "9999").localeCompare(b.due ?? "9999");

/**
 * The simple bug list of a project or a task: the code, the title, who fixes it, how bad it is, where it is, and how
 * late. Each whole row opens the bug (click anywhere). With `tasks`, a bug about a task says which one.
 * In pages of 20, cut after sorting (so the worst stay on page 1); `param` is the page's address key (see usePaged).
 */
export function BugRows({ bugs, people, tasks, param = "page" }: { bugs: Bug[]; people: User[]; tasks?: Task[]; param?: string | null }) {
  const { tr, lang, due } = useFmt();
  const day = todayIso();
  const personOf = new Map(people.map((u) => [u.id, u]));
  const taskOf = new Map((tasks ?? []).map((t) => [t.id, t]));
  const nameOf = (id?: number) => {
    const u = id ? personOf.get(id) : undefined;
    return u ? (lang === "en" && u.name_en ? u.name_en : u.name) : tr("غير مُسندة", "Unassigned");
  };
  const { items, pager, top } = usePaged([...bugs].sort(bySeverity), { label: tr("صفحات الأخطاء البرمجية", "Bug pages"), param });

  return (
    <div ref={top} className="flex flex-col gap-3">
      <ul className="flex flex-col gap-2">
        {items.map((b) => {
          const lateBy = bugLateDays(b, day);
          const task = b.task_id ? taskOf.get(b.task_id) : undefined;
          return (
            <li key={b.id}>
              <Link href={`/bugs/${b.id}`} className="flex flex-wrap items-center gap-x-4 gap-y-1.5 rounded-xl border border-line bg-card px-4 py-3 transition-colors hover:border-accent">
                <span className="flex min-w-0 flex-1 basis-56 flex-col gap-0.5">
                  <span className="text-xs text-muted">
                    <span dir="ltr">{b.code}</span>
                    {task && (
                      <>
                        {" · "}
                        <span dir="ltr">{task.code}</span>
                      </>
                    )}
                    {" · "}
                    {nameOf(b.assignee_id)}
                  </span>
                  <span dir="auto" className="font-medium [overflow-wrap:anywhere]">
                    {b.title}
                  </span>
                </span>
                <span className="flex flex-wrap items-center gap-2">
                  <Pill tone={SEVERITY[b.severity].tone}>{tr(SEVERITY[b.severity].ar, SEVERITY[b.severity].en)}</Pill>
                  <Pill tone={BUG_STATUS[b.status].tone}>{tr(BUG_STATUS[b.status].ar, BUG_STATUS[b.status].en)}</Pill>
                  {lateBy > 0 && <span className="text-[13px] font-medium text-danger">{due(-lateBy)}</span>}
                </span>
              </Link>
            </li>
          );
        })}
      </ul>
      {pager}
    </div>
  );
}
