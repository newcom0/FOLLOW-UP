import { Copy, Plus } from "lucide-react";
import { useState } from "react";
import { authApi } from "@/features/auth";
import { useFmt } from "@/shared/lib/i18n";
import { usePageTitle } from "@/shared/lib/page-title";
import { useUser } from "@/shared/lib/session";
import { useMay } from "@/shared/lib/site";
import { useLoad } from "@/shared/lib/use-load";
import { Button, ButtonLink, Empty, ErrorBox, LoadingBlock, Skeleton } from "@/shared/ui";
import { projectsApi } from "../api";
import { NewProjectDialog } from "../components/new-project-dialog";
import { ProjectCard } from "../components/project-card";
import { canCreateProject } from "../rules";
import { useQueryParam } from "@/shared/lib/query-param";
import { cn } from "@/shared/lib/utils";
import { PROJECT_STATE } from "../project-state";
import type { ProjectState, ProjectSummary } from "../types";

/** Which projects the list shows (?show=): all, one state, or the ones with late or blocked tasks. */
type Show = "" | ProjectState | "attention";
const SHOWS: Show[] = ["", "active", "planned", "paused", "done", "attention"];
const fits = (p: ProjectSummary, show: Show) => !show || (show === "attention" ? p.tasks_late + p.tasks_blocked > 0 : p.state === show);

/**
 * The projects this person may see (the server decides which), as cards. Above them, a choice by state and "needs a
 * decision" (late or blocked tasks), kept in the address so the dashboard's numbers open the list already chosen.
 */
export function ProjectsPage() {
  const { tr } = useFmt();
  usePageTitle(tr("المشاريع", "Projects"));
  const user = useUser();
  // A custom role (advanced settings) may have "create a project" switched off.
  const may = useMay();
  const projects = useLoad(() => Promise.all([projectsApi.projects(), authApi.users()]));
  const [creating, setCreating] = useState(false);
  const [show, setShow] = useQueryParam<Show>("show", "", SHOWS);
  const all = projects.data?.[0] ?? [];
  const shown = all.filter((p) => fits(p, show));
  const CHOICES: { key: Show; label: string }[] = [
    { key: "", label: tr("الكل", "All") },
    ...(["active", "planned", "paused", "done"] as const).map((k) => ({ key: k as Show, label: tr(PROJECT_STATE[k].ar, PROJECT_STATE[k].en) })),
    { key: "attention", label: tr("تحتاج إلى قرار", "Need a decision") },
  ];

  return (
    <div className="mx-auto flex w-full max-w-[1400px] flex-col gap-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="flex flex-col gap-1">
          <h1 className="text-2xl font-semibold">{tr("المشاريع", "Projects")}</h1>
          {projects.data && (
            <p className="text-sm text-muted">{tr(`عدد المشاريع: ${projects.data[0].length}`, `Projects: ${projects.data[0].length}`)}</p>
          )}
        </div>
        {canCreateProject(user) && may(user, "create_project") && projects.data && (
          <div className="flex flex-wrap items-center gap-2">
            <ButtonLink href="/templates" variant="secondary" pill>
              <Copy size={15} aria-hidden="true" />
              {tr("القوالب", "Templates")}
            </ButtonLink>
            <Button pill onClick={() => setCreating(true)}>
              <Plus size={16} aria-hidden="true" />
              {tr("مشروع جديد", "New project")}
            </Button>
          </div>
        )}
      </div>

      {projects.state.status === "loading" && (
        <LoadingBlock className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
          {[0, 1, 2].map((i) => (
            <Skeleton key={i} className="h-60 rounded-xl" />
          ))}
        </LoadingBlock>
      )}

      {projects.state.status === "error" && <ErrorBox error={projects.state.error} onRetry={projects.reload} />}

      {projects.data &&
        (projects.data[0].length === 0 ? (
          <Empty
            title={tr("لا توجد مشاريع بعد", "No projects yet")}
            body={tr("حين يضيفك مدير قسم إلى مشروع، يظهر هنا.", "When a department manager adds you to a project, it shows here.")}
          />
        ) : (
          <>
          <div role="group" aria-label={tr("عرض المشاريع", "Show projects")} className="flex flex-wrap gap-2">
            {CHOICES.map((c) => {
              const n = all.filter((p) => fits(p, c.key)).length;
              if (c.key && !n && show !== c.key) return null;
              return (
                <button
                  key={c.key || "all"}
                  type="button"
                  aria-pressed={show === c.key}
                  onClick={() => setShow(c.key)}
                  className={cn(
                    "inline-flex h-8 items-center gap-1.5 rounded-full border px-3 text-[13px] transition-colors",
                    show === c.key ? "border-accent bg-accent-soft font-semibold text-accent-ink" : "border-line text-muted hover:border-accent hover:text-text",
                    c.key === "attention" && show !== c.key && "text-danger",
                  )}
                >
                  {c.label}
                  <span className="num text-xs opacity-80">{n}</span>
                </button>
              );
            })}
          </div>
          {shown.length === 0 && <Empty title={tr("لا مشاريع هنا", "No projects here")} body={tr("اختر «الكل» لترى كل المشاريع.", "Choose \"All\" to see every project.")} />}
          <ul className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
            {shown.map((p) => (
              <li key={p.id} className="flex">
                <ProjectCard project={p} pm={projects.data?.[1].find((u) => u.id === p.pm_id)} />
              </li>
            ))}
          </ul>
          </>
        ))}
      {projects.data && <NewProjectDialog open={creating} onClose={() => setCreating(false)} user={user} people={projects.data[1]} />}
    </div>
  );
}
