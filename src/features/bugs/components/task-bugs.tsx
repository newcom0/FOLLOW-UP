import { Plus } from "lucide-react";
import { useState } from "react";
import { authApi } from "@/features/auth";
import type { Project } from "@/features/projects";
import type { Task } from "@/features/tasks";
import { useFmt } from "@/shared/lib/i18n";
import { useUser } from "@/shared/lib/session";
import { useMay } from "@/shared/lib/site";
import { useLoad } from "@/shared/lib/use-load";
import { Button, ErrorBox, Skeleton } from "@/shared/ui";
import { bugsApi } from "../api";
import { useBugsOn } from "../hooks/use-bugs-on";
import { canReportBug, isOpen } from "../rules";
import { BugRows } from "./bug-rows";
import { ReportBugDialog } from "./report-bug-dialog";

/**
 * The bugs about one task, on the task's page (Yasser, 14 December 2026): the short list, and reporting a new bug
 * already tied to this task and its project. Nothing shows for someone who doesn't see bugs.
 */
export function TaskBugs({ task, project }: { task: Task; project: Project }) {
  const user = useUser();
  if (!useBugsOn(user)) return null;
  return <TaskBugsSection task={task} project={project} />;
}

function TaskBugsSection({ task, project }: { task: Task; project: Project }) {
  const { tr, num } = useFmt();
  const user = useUser();
  const may = useMay();
  const [reporting, setReporting] = useState(false);
  const load = useLoad(() => Promise.all([bugsApi.bugs({ task_id: task.id }), authApi.users()]), [task.id]);
  const mayReport = project.state !== "done" && may(user, "report_bugs") && canReportBug(user, project);
  const bugs = load.data?.[0] ?? [];
  const open = bugs.filter(isOpen).length;

  return (
    <section aria-labelledby="task-bugs-title" className="rounded-xl border border-line bg-card p-4">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <h2 id="task-bugs-title" className="text-sm font-semibold text-muted">
          {tr("الأخطاء البرمجية", "Bugs")}
          {load.data && bugs.length > 0 && <span className="num ms-1.5 font-normal">({tr(`${num(open)} مفتوحة من ${num(bugs.length)}`, `${open} open of ${bugs.length}`)})</span>}
        </h2>
        {mayReport && (
          <Button variant="secondary" size="sm" pill onClick={() => setReporting(true)}>
            <Plus size={15} aria-hidden="true" />
            {tr("سجّل مشكلة", "Report a bug")}
          </Button>
        )}
      </div>
      {load.state.status === "loading" && <Skeleton className="h-14" />}
      {load.state.status === "error" && <ErrorBox error={load.state.error} onRetry={load.reload} />}
      {load.data &&
        (bugs.length === 0 ? (
          <p className="text-sm text-faint">{tr("لا توجد مشكلات مسجّلة على هذه المهمة.", "No bugs reported on this task.")}</p>
        ) : (
          // Its own address key: the task page has other lists in pages.
          <BugRows bugs={bugs} people={load.data[1]} param="bugs-page" />
        ))}
      {mayReport && <ReportBugDialog open={reporting} onClose={() => setReporting(false)} project={project} task={task} user={user} people={load.data?.[1] ?? []} />}
    </section>
  );
}
