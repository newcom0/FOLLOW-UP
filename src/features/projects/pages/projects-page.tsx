import { ArrowRight, CircleCheck, Copy, Plus } from "lucide-react";
import { useState } from "react";
import { authApi } from "@/features/auth";
import { useFmt } from "@/shared/lib/i18n";
import { usePageTitle } from "@/shared/lib/page-title";
import { useUser } from "@/shared/lib/session";
import { useMay } from "@/shared/lib/site";
import { useLoad } from "@/shared/lib/use-load";
import { Button, ButtonLink, Empty, ErrorBox, LoadingBlock, Skeleton, useGalaxyMoons, useMoonPick, type MoonSpot, usePaged, useMoonsHomeless } from "@/shared/ui";
import { projectsApi } from "../api";
import { NewProjectDialog } from "../components/new-project-dialog";
import { ProjectCard } from "../components/project-card";
import { canCreateProject } from "../rules";
import { useQueryParam } from "@/shared/lib/query-param";
import { cn, today as todayIso } from "@/shared/lib/utils";
import { projectMoons } from "../project-moons";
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
export function ProjectsPage({
  open,
}: {
  /**
   * A project pressed (its moon, or its card on a phone) opens here instead of going to its page (Yasser, 19 December
   * 2026: "don't open it up, make it like I pressed on a planet, but open this orb and tasks"): the tasks feature's
   * orbit, given through app/. `from` is where the moon was on the screen, for the zoom.
   */
  open?: (id: number, from: MoonSpot | undefined, close: () => void) => React.ReactNode;
} = {}) {
  const { tr, lang, pct, day } = useFmt();
  const [show, setShow] = useQueryParam<Show>("show", "", SHOWS);
  const completedView = show === "done";
  usePageTitle(completedView ? tr("المشاريع المكتملة", "Completed projects") : tr("المشاريع", "Projects"));
  const user = useUser();
  // A custom role (advanced settings) may have "create a project" switched off.
  const may = useMay();
  const projects = useLoad(() => Promise.all([projectsApi.projects(), authApi.users()]));
  const [creating, setCreating] = useState(false);
  // The project open on the page (?project=3), so Back closes it and a link or a refresh opens it again.
  const [openParam, setOpenParam] = useQueryParam<string>("project", "");
  const openId = open ? Number(openParam) || 0 : 0;
  const [from, setFrom] = useState<MoonSpot>();
  const pick = (id: number, at?: MoonSpot) => {
    setFrom(at);
    setOpenParam(String(id));
  };
  // Closing a project leaves its track too (?track= belongs to the open project), in one history step.
  const close = () => {
    const url = new URL(window.location.href);
    url.searchParams.delete("project");
    url.searchParams.delete("track");
    if (url.href !== window.location.href) window.history.pushState(null, "", url);
  };
  useMoonPick(open ? (key, at) => pick(Number(key), at) : null);
  const all = projects.data?.[0] ?? [];
  const completed = all.filter((p) => p.state === "done").length;
  const shown = all.filter((p) => fits(p, show));
  // Big cards: 12 a page (four rows of three on a wide screen). The counts above stay the whole list's.
  const { items, pager, top } = usePaged(shown, { label: tr("صفحات المشاريع", "Project pages"), size: 12, resetOn: show });
  // The projects shown are the small planets round the Projects planet, and on a wide screen they are the page itself
  // (Yasser: "those should go away, the smaller planets are the projects"): the cards are for the phone, where the
  const homeless = useMoonsHomeless();
  // galaxy is small; the choices and the buttons ride in a bar at the bottom.
  const sky = all.length > 0 && !homeless;
  useGalaxyMoons(
    projects.data
      ? { label: completedView ? tr("المشاريع المكتملة", "Completed projects") : tr("المشاريع", "Projects"), fill: sky, pick: !!open, moons: projectMoons(items, projects.data[1], { tr, lang, pct, day }, todayIso()) }
      : null,
  );
  const CHOICES: { key: Show; label: string }[] = [
    { key: "", label: tr("الكل", "All") },
    ...(["active", "paused"] as const).map((k) => ({ key: k as Show, label: tr(PROJECT_STATE[k].ar, PROJECT_STATE[k].en) })),
    { key: "attention", label: tr("تحتاج إلى قرار", "Need a decision") },
  ];

  // A project is open: its orbit is the page (the galaxy behind it has zoomed into its moon).
  if (open && openId)
    return (
      <div className="mx-auto flex w-full max-w-[1600px] flex-col">
        {open(openId, from, close)}
      </div>
    );

  return (
    <div className={cn("mx-auto flex w-full max-w-[1400px] flex-col gap-5", sky && "sky-page")}>
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className={cn("flex flex-col gap-1", sky && "md:sr-only")}>
          {completedView && (
            <button type="button" onClick={() => setShow("")} className={cn("inline-flex items-center gap-1 self-start text-[13px] text-muted hover:text-text hover:underline", sky && "md:hidden")}>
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
          <div className={cn("flex flex-wrap items-center gap-2", sky && "md:hidden")}>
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
          <div className="sky-dock flex flex-wrap items-center gap-2">
          {completedView && (
            <button type="button" onClick={() => setShow("")} className="hidden h-8 items-center gap-1.5 rounded-full border border-line px-3 text-[13px] text-muted transition-colors hover:border-accent hover:text-text md:inline-flex">
              <ArrowRight size={14} aria-hidden="true" className="ltr:rotate-180" />
              {tr("المشاريع", "Projects")}
            </button>
          )}
          {!completedView && (
          <div role="group" aria-label={tr("عرض المشاريع", "Show projects")} className="flex flex-wrap gap-2 md:contents">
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
                className="ms-auto inline-flex h-8 items-center gap-1.5 rounded-full border border-(--st-done-ink)/40 md:ms-0 bg-(--st-done) px-3 text-[13px] font-medium text-(--st-done-ink) transition-colors hover:border-(--st-done-ink)"
              >
                <CircleCheck size={14} aria-hidden="true" />
                {tr("المشاريع المكتملة", "Completed projects")}
                <span className="num text-xs">{completed}</span>
              </button>
            )}
          </div>
          )}
          {/* On a wide screen the page's own buttons ride in the bar too. */}
          {!completedView && canCreateProject(user) && may(user, "create_project") && (
            <span className="hidden items-center gap-2 md:flex">
              <span className="sky-dock-rule" aria-hidden="true" />
              <ButtonLink href="/templates" variant="secondary" pill size="sm">
                <Copy size={14} aria-hidden="true" />
                {tr("القوالب", "Templates")}
              </ButtonLink>
              <Button pill size="sm" onClick={() => setCreating(true)}>
                <Plus size={15} aria-hidden="true" />
                {tr("مشروع جديد", "New project")}
              </Button>
            </span>
          )}
          </div>
          {shown.length === 0 && (
            <div className="sky-note">
              {completedView ? (
                <Empty title={tr("لا مشاريع مكتملة بعد", "No completed projects yet")} body={tr("حين يُنهى مشروع ينتقل إلى هنا.", "When a project is ended, it moves here.")} />
              ) : (
                <Empty title={tr("لا مشاريع هنا", "No projects here")} body={tr("اختر «الكل» لترى كل المشاريع.", "Choose \"All\" to see every project.")} />
              )}
            </div>
          )}
          <ul ref={top} className="sky-only-phone grid scroll-mt-24 grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
            {items.map((p) => (
              <li key={p.id} className="flex">
                <ProjectCard project={p} pm={projects.data?.[1].find((u) => u.id === p.pm_id)} onOpen={open ? (at) => pick(p.id, at) : undefined} />
              </li>
            ))}
          </ul>
          <div className="sky-pager">{pager}</div>
          </>
        ))}
      {projects.data && <NewProjectDialog open={creating} onClose={() => setCreating(false)} user={user} people={projects.data[1]} />}
    </div>
  );
}
