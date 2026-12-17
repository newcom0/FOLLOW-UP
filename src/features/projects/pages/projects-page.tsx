import { ArrowRight, CircleCheck, Copy, Plus } from "lucide-react";
import { useState } from "react";
import { authApi } from "@/features/auth";
import { useFmt } from "@/shared/lib/i18n";
import { usePageTitle } from "@/shared/lib/page-title";
import { useUser } from "@/shared/lib/session";
import { useMay } from "@/shared/lib/site";
import { useLoad } from "@/shared/lib/use-load";
import { Button, ButtonLink, Empty, ErrorBox, LoadingBlock, Skeleton, useGalaxyMoons } from "@/shared/ui";
import { projectsApi } from "../api";
import { NewProjectDialog } from "../components/new-project-dialog";
import { ProjectCard } from "../components/project-card";
import { canCreateProject } from "../rules";
import { useQueryParam } from "@/shared/lib/query-param";
import { cn } from "@/shared/lib/utils";
import { PROJECT_STATE } from "../project-state";
import type { ProjectState, ProjectSummary } from "../types";

/**
 * Which projects the list shows (?show=): the ones still running, active or paused ones, the ones with late or blocked
 * tasks, or the completed ones. Planned projects have no button of their own (Yasser, 8 December 2026); they show
 * under "All". Completed projects are never in the main list (the client, 30 November 2026: "any completed project,
 * we don't want it to show anywhere, but make a place for them"): they have their own page, ?show=done.
 */
type Show = "" | ProjectState | "attention";
const SHOWS: Show[] = ["", "active", "paused", "done", "attention"];
const fits = (p: ProjectSummary, show: Show) =>
  show === "done" ? p.state === "done" : p.state !== "done" && (!show || (show === "attention" ? p.tasks_late + p.tasks_blocked > 0 : p.state === show));

/**
 * The projects this person may see (the server decides which), as cards. Above them, a choice by state and "needs a
 * decision" (late or blocked tasks), kept in the address so the dashboard's numbers open the list already chosen.
 */
export function ProjectsPage() {
  const { tr, lang } = useFmt();
  const [show, setShow] = useQueryParam<Show>("show", "", SHOWS);
  const completedView = show === "done";
  usePageTitle(completedView ? tr("المشاريع المكتملة", "Completed projects") : tr("المشاريع", "Projects"));
  const user = useUser();
  // A custom role (advanced settings) may have "create a project" switched off.
  const may = useMay();
  const projects = useLoad(() => Promise.all([projectsApi.projects(), authApi.users()]));
  const [creating, setCreating] = useState(false);
  const all = projects.data?.[0] ?? [];
  const completed = all.filter((p) => p.state === "done").length;
  const shown = all.filter((p) => fits(p, show));
  // The projects shown are small planets round the Projects planet (the galaxy design), coloured by their state.
  const STATES = Object.keys(PROJECT_STATE);
  useGalaxyMoons(
    projects.data
      ? {
          label: tr("المشاريع", "Projects"),
          quiet: true,
          moons: shown.map((p) => ({ key: String(p.id), label: lang === "en" && p.name_en ? p.name_en : p.name, href: `/projects/${p.id}`, tone: Math.max(0, STATES.indexOf(p.state)) })),
        }
      : null,
  );
  const CHOICES: { key: Show; label: string }[] = [
    { key: "", label: tr("الكل", "All") },
    ...(["active", "paused"] as const).map((k) => ({ key: k as Show, label: tr(PROJECT_STATE[k].ar, PROJECT_STATE[k].en) })),
    { key: "attention", label: tr("تحتاج إلى قرار", "Need a decision") },
  ];

  return (
    <div className="mx-auto flex w-full max-w-[1400px] flex-col gap-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="flex flex-col gap-1">
          {completedView && (
            <button type="button" onClick={() => setShow("")} className="inline-flex items-center gap-1 self-start text-[13px] text-muted hover:text-text hover:underline">
              <ArrowRight size={14} aria-hidden="true" className="ltr:rotate-180" />
              {tr("المشاريع", "Projects")}
            </button>
          )}
          <h1 className="flex items-center gap-2 text-2xl font-semibold">
            {completedView && <CircleCheck size={24} aria-hidden="true" className="text-(--st-done-ink)" />}
            {completedView ? tr("المشاريع المكتملة", "Completed projects") : tr("المشاريع", "Projects")}
          </h1>
          {projects.data && (
            <p className="text-sm text-muted">
              {completedView
                ? tr(`عددها: ${completed}. لا تظهر في القوائم الأخرى، وتبقى هنا بملفاتها وملاحظاتها.`, `${completed} in all. They don't show in the other lists; they stay here with their files and notes.`)
                : tr(`عدد المشاريع: ${all.length - completed}`, `Projects: ${all.length - completed}`)}
            </p>
          )}
        </div>
        {!completedView && canCreateProject(user) && may(user, "create_project") && projects.data && (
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
          {!completedView && (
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
            {/* The completed projects' own place, apart from the running ones. */}
            {completed > 0 && (
              <button
                type="button"
                onClick={() => setShow("done")}
                className="ms-auto inline-flex h-8 items-center gap-1.5 rounded-full border border-(--st-done-ink)/40 bg-(--st-done) px-3 text-[13px] font-medium text-(--st-done-ink) transition-colors hover:border-(--st-done-ink)"
              >
                <CircleCheck size={14} aria-hidden="true" />
                {tr("المشاريع المكتملة", "Completed projects")}
                <span className="num text-xs">{completed}</span>
              </button>
            )}
          </div>
          )}
          {shown.length === 0 &&
            (completedView ? (
              <Empty title={tr("لا مشاريع مكتملة بعد", "No completed projects yet")} body={tr("حين يُنهى مشروع ينتقل إلى هنا.", "When a project is ended, it moves here.")} />
            ) : (
              <Empty title={tr("لا مشاريع هنا", "No projects here")} body={tr("اختر «الكل» لترى كل المشاريع.", "Choose \"All\" to see every project.")} />
            ))}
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
