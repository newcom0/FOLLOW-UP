import { Plus } from "lucide-react";
import { useState } from "react";
import Link from "next/link";
import { authApi } from "@/features/auth";
import { projectsApi, type Project } from "@/features/projects";
import { tasksApi, type Task } from "@/features/tasks";
import type { User } from "@/shared/api/types";
import { useFmt } from "@/shared/lib/i18n";
import { usePageTitle } from "@/shared/lib/page-title";
import { useQueryParam } from "@/shared/lib/query-param";
import { useRouteParam } from "@/shared/lib/route-param";
import { useUser } from "@/shared/lib/session";
import { useMay } from "@/shared/lib/site";
import { useLoad } from "@/shared/lib/use-load";
import { cn, today as todayIso } from "@/shared/lib/utils";
import { Button, Empty, ErrorBox, LoadingBlock, Skeleton } from "@/shared/ui";
import { bugsApi } from "../api";
import { BugRows } from "../components/bug-rows";
import { ReportBugDialog } from "../components/report-bug-dialog";
import { BUG_SHOWS, canReportBug, showsBug, type BugShow } from "../rules";
import type { Bug } from "../types";

/**
 * One project's bugs (Yasser, 14 December 2026: bugs live inside their project and task, not in the side rail). Kept
 * simple: one choice of open, late, closed or all, the list, and reporting a new bug already tied to this project.
 */
export function ProjectBugsPage() {
  const id = Number(useRouteParam("projects"));
  const { tr, lang } = useFmt();
  const load = useLoad(() => Promise.all([projectsApi.project(id), bugsApi.bugs({ project_id: id }), authApi.users(), tasksApi.tasks(id)]), [id]);
  const project = load.data?.[0];
  const name = project ? (lang === "en" && project.name_en ? project.name_en : project.name) : "";
  usePageTitle(project ? tr(`الأخطاء البرمجية: ${name}`, `${name} bugs`) : undefined);

  if (load.state.status === "loading") {
    return (
      <LoadingBlock className="mx-auto flex w-full max-w-4xl flex-col gap-4">
        <Skeleton className="h-6 w-60" />
        <Skeleton className="h-10 w-72" />
        <Skeleton className="h-64" />
      </LoadingBlock>
    );
  }
  if (load.state.status === "error" || !load.data) return <ErrorBox error={load.state.status === "error" ? load.state.error : null} backHref={`/projects/${id}`} onRetry={load.reload} />;
  const [p, bugs, people, tasks] = load.data;
  return <ProjectBugs project={p} name={name} bugs={bugs} people={people} tasks={tasks} />;
}

function ProjectBugs({ project, name, bugs, people, tasks }: { project: Project; name: string; bugs: Bug[]; people: User[]; tasks: Task[] }) {
  const { tr, num } = useFmt();
  const user = useUser();
  const may = useMay();
  const day = todayIso();
  // In the address, so the dashboard's "late bugs" can open a project's list already filtered.
  const [show, setShow] = useQueryParam<BugShow>("show", "open", BUG_SHOWS);
  const [reporting, setReporting] = useState(false);
  // Bugs are reported on projects still running, by the people who take part (a custom role may have it switched off).
  const mayReport = project.state !== "done" && may(user, "report_bugs") && canReportBug(user, project);
  const shown = bugs.filter((b) => showsBug(show, b, day));

  const SHOWS: { key: BugShow; ar: string; en: string }[] = [
    { key: "open", ar: "المفتوحة", en: "Open" },
    { key: "late", ar: "المتأخرة", en: "Late" },
    { key: "closed", ar: "المغلقة", en: "Closed" },
    { key: "all", ar: "الكل", en: "All" },
  ];

  return (
    <div className="mx-auto flex w-full max-w-4xl flex-col gap-5">
      <div className="flex flex-col gap-1.5">
        <nav aria-label={tr("مسار الصفحة", "Breadcrumb")} className="text-[13px] text-muted">
          <Link href="/" className="hover:text-text hover:underline">
            {tr("المشاريع", "Projects")}
          </Link>
          <span aria-hidden="true"> / </span>
          <Link href={`/projects/${project.id}`} className="hover:text-text hover:underline">
            {name}
          </Link>
          <span aria-hidden="true"> / </span>
          <span>{tr("الأخطاء البرمجية", "Bugs")}</span>
        </nav>
        <div className="flex flex-wrap items-end justify-between gap-3">
          <h1 className="text-2xl font-semibold">{tr("الأخطاء البرمجية", "Bugs")}</h1>
          {mayReport && (
            <Button pill onClick={() => setReporting(true)}>
              <Plus size={16} aria-hidden="true" />
              {tr("سجّل مشكلة", "Report a bug")}
            </Button>
          )}
        </div>
        <p className="text-sm text-muted">{tr("مشكلات هذا المشروع. مشكلات كل مهمة تظهر أيضاً في صفحتها.", "This project's bugs. Each task's bugs also show on its page.")}</p>
      </div>

      <div role="group" aria-label={tr("عرض", "Show")} className="flex w-fit flex-wrap gap-1 rounded-full bg-chip p-1">
        {SHOWS.map((s) => (
          <button
            key={s.key}
            type="button"
            aria-pressed={show === s.key}
            onClick={() => setShow(s.key)}
            className={cn("rounded-full px-3 py-1.5 text-sm", show === s.key ? "bg-card font-semibold shadow-card" : "text-muted hover:text-text")}
          >
            {tr(s.ar, s.en)} <span className="num text-muted">({num(bugs.filter((b) => showsBug(s.key, b, day)).length)})</span>
          </button>
        ))}
      </div>

      {shown.length === 0 ? (
        <Empty
          title={tr("لا توجد مشكلات هنا", "No bugs here")}
          body={bugs.length === 0 ? tr("لم تُسجّل أي مشكلة في هذا المشروع بعد.", "No bug has been reported in this project yet.") : tr("جرّب عرضاً آخر.", "Try another view.")}
        />
      ) : (
        <BugRows bugs={shown} people={people} tasks={tasks} />
      )}

      {mayReport && <ReportBugDialog open={reporting} onClose={() => setReporting(false)} project={project} user={user} people={people} />}
    </div>
  );
}
