import { useEffect } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { personHref } from "@/shared/lib/access";
import { authApi } from "@/features/auth";
import { projectsApi, type ProjectSummary } from "@/features/projects";
import type { User } from "@/shared/api/types";
import { useFmt } from "@/shared/lib/i18n";
import { usePageTitle } from "@/shared/lib/page-title";
import { useQueryParam } from "@/shared/lib/query-param";
import { useUser } from "@/shared/lib/session";
import { useLoad } from "@/shared/lib/use-load";
import { cn, today as todayIso } from "@/shared/lib/utils";
import { Empty, ErrorBox, LoadingBlock, MaybeLink, PAGE_SIZE, Skeleton, Stat, usePaged } from "@/shared/ui";
import { bugsApi } from "../api";
import { BUG_SHOWS, bugLateDays, isOpen, showsBug, type BugShow } from "../rules";
import type { Bug } from "../types";

/**
 * The bugs across projects: the brief's reports (open, late, closed; by project and by developer) that the CEO's and
 * the monitoring officer's dashboards open. Since 14 December 2026 (Yasser) it is not in the side rail and has no list,
 * filters or report button: each project's bugs are inside the project, each task's on its page, and every row here
 * opens a project's own list. An old link with a project (/bugs?project=2) goes straight to that project's bugs.
 */
export function BugsPage() {
  const { tr } = useFmt();
  usePageTitle(tr("الأخطاء البرمجية", "Bugs"));
  const params = useSearchParams();
  const projectId = Number(params.get("project")) || 0;
  return <div className="mx-auto flex w-full max-w-5xl flex-col gap-5">{projectId ? <ToProject projectId={projectId} show={params.get("show")} /> : <Loaded />}</div>;
}

const Loading = () => (
  <LoadingBlock className="flex flex-col gap-3">
    <Skeleton className="h-10 w-60" />
    <Skeleton className="h-24" />
    <Skeleton className="h-64" />
  </LoadingBlock>
);

/** An old link to one project's bugs: quietly on to the project's own list. */
function ToProject({ projectId, show }: { projectId: number; show: string | null }) {
  const router = useRouter();
  useEffect(() => {
    router.replace(`/projects/${projectId}/bugs${show ? `?show=${encodeURIComponent(show)}` : ""}`);
  }, [projectId, show, router]);
  return <Loading />;
}

function Loaded() {
  const load = useLoad(() => Promise.all([bugsApi.bugs(), projectsApi.projects(), authApi.users()]));
  if (load.state.status === "loading") return <Loading />;
  if (load.state.status === "error") return <ErrorBox error={load.state.error} onRetry={load.reload} />;
  return <Overview bugs={load.state.data[0]} projects={load.state.data[1]} people={load.state.data[2]} />;
}

function Overview({ bugs, projects, people }: { bugs: Bug[]; projects: ProjectSummary[]; people: User[] }) {
  const { tr, lang, num } = useFmt();
  const user = useUser();
  const day = todayIso();
  // In the address, so the dashboards' links open it already on the late (or open) ones.
  const [show, setShow] = useQueryParam<BugShow>("show", "open", BUG_SHOWS);
  const personOf = new Map(people.map((u) => [u.id, u]));
  const nameOf = (u?: User) => (u ? (lang === "en" && u.name_en ? u.name_en : u.name) : tr("غير مُسندة", "Unassigned"));

  const late = (b: Bug) => bugLateDays(b, day) > 0;
  const counts = { open: bugs.filter(isOpen).length, late: bugs.filter(late).length, closed: bugs.filter((b) => !isOpen(b)).length };

  // The report by project, keeping the projects that have bugs in the chosen list. Each row opens the project's own list.
  const byProject = projects
    .map((p) => {
      const mine = bugs.filter((b) => b.project_id === p.id);
      return {
        id: p.id,
        name: lang === "en" && p.name_en ? p.name_en : p.name,
        shown: mine.filter((b) => showsBug(show, b, day)).length,
        open: mine.filter(isOpen).length,
        late: mine.filter(late).length,
        closed: mine.filter((b) => !isOpen(b)).length,
      };
    })
    .filter((r) => r.shown > 0);
  const byDeveloper = [...new Set(bugs.filter(isOpen).map((b) => b.assignee_id ?? 0))].map((id) => {
    const mine = bugs.filter((b) => isOpen(b) && (b.assignee_id ?? 0) === id);
    return { id, name: nameOf(personOf.get(id)), open: mine.length, late: mine.filter(late).length };
  });
  // Both tables grow with the company (a row a project, a row a developer): each in pages, with its own address key.
  // Taken apart at once: the React lint reads a kept hook result that holds a ref as a ref.
  const { items: projectItems, pager: projectPager, top: projectTop } = usePaged(byProject, { label: tr("صفحات المشاريع", "Project pages"), param: "projects-page" });
  const { items: developerItems, pager: developerPager, top: developerTop } = usePaged(byDeveloper, { label: tr("صفحات المطورين", "Developer pages"), param: "developers-page" });

  return (
    <>
      <div className="flex flex-col gap-1">
        <h1 className="text-2xl font-semibold">{tr("الأخطاء البرمجية في المشاريع", "Bugs across projects")}</h1>
        <p className="text-sm text-muted">
          {tr("أرقام كل المشاريع. مشكلات كل مشروع داخله (زر «الأخطاء»)، ومشكلات كل مهمة في صفحتها.", "Totals for every project. Each project's bugs are inside it (its Bugs button), and each task's on its page.")}
        </p>
      </div>

      <div className="grid grid-cols-3 gap-3">
        <Stat label={tr("مفتوحة", "Open")} value={num(counts.open)} note={tr("لم تُغلق بعد", "Not closed yet")} onClick={() => setShow("open")} pressed={show === "open"} />
        <Stat label={tr("متأخرة", "Late")} value={num(counts.late)} danger={counts.late > 0} note={tr("تجاوزت الموعد المتوقع", "Past the expected day")} onClick={() => setShow("late")} pressed={show === "late"} />
        <Stat label={tr("مغلقة", "Closed")} value={num(counts.closed)} note={tr("أُصلحت وتأكدنا منها", "Fixed and checked")} onClick={() => setShow("closed")} pressed={show === "closed"} />
      </div>

      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        <section ref={projectTop} aria-labelledby="by-project" className="rounded-xl border border-line bg-card p-4">
          <h2 id="by-project" className="mb-2 font-semibold">
            {tr("حسب المشروع", "By project")}
          </h2>
          {byProject.length === 0 ? (
            <Empty title={tr("لا توجد مشكلات هنا", "No bugs here")} />
          ) : (
            <table className="w-full text-sm">
              <thead className="text-xs text-muted">
                <tr>
                  <th className="py-1.5 text-start font-medium">{tr("المشروع", "Project")}</th>
                  <th className="py-1.5 font-medium">{tr("مفتوحة", "Open")}</th>
                  <th className="py-1.5 font-medium">{tr("متأخرة", "Late")}</th>
                  <th className="py-1.5 font-medium">{tr("مغلقة", "Closed")}</th>
                </tr>
              </thead>
              <tbody>
                {projectItems.map((r) => (
                  // The whole row opens that project's bugs, on the same list (open, late or closed).
                  <tr key={r.id} className="relative border-t border-line hover:bg-card-2">
                    <td className="py-2">
                      <MaybeLink href={`/projects/${r.id}/bugs${show === "open" ? "" : `?show=${show}`}`} cover className="[overflow-wrap:anywhere]">
                        {r.name}
                      </MaybeLink>
                    </td>
                    <td className="num py-2 text-center">{num(r.open)}</td>
                    <td className={cn("num py-2 text-center", r.late > 0 && "font-semibold text-danger")}>{num(r.late)}</td>
                    <td className="num py-2 text-center">{num(r.closed)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
          {byProject.length > PAGE_SIZE && <div className="mt-3">{projectPager}</div>}
        </section>
        <section ref={developerTop} aria-labelledby="by-developer" className="rounded-xl border border-line bg-card p-4">
          <h2 id="by-developer" className="mb-2 font-semibold">
            {tr("المفتوحة حسب المطور", "Open, by developer")}
          </h2>
          <table className="w-full text-sm">
            <thead className="text-xs text-muted">
              <tr>
                <th className="py-1.5 text-start font-medium">{tr("المطور", "Developer")}</th>
                <th className="py-1.5 font-medium">{tr("مفتوحة", "Open")}</th>
                <th className="py-1.5 font-medium">{tr("متأخرة", "Late")}</th>
              </tr>
            </thead>
            <tbody>
              {developerItems.map((r) => (
                // The whole row opens the developer's performance (when this viewer may open it).
                <tr key={r.id} className="relative border-t border-line hover:bg-card-2">
                  <td className="py-2">
                    <MaybeLink href={r.id ? personHref(user, personOf.get(r.id) ?? { id: r.id }, projects) : undefined} cover className="[overflow-wrap:anywhere]">
                      {r.name}
                    </MaybeLink>
                  </td>
                  <td className="num py-2 text-center">{num(r.open)}</td>
                  <td className={cn("num py-2 text-center", r.late > 0 && "font-semibold text-danger")}>{num(r.late)}</td>
                </tr>
              ))}
            </tbody>
          </table>
          {byDeveloper.length > PAGE_SIZE && <div className="mt-3">{developerPager}</div>}
        </section>
      </div>
    </>
  );
}
