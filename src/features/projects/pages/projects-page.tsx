import { CircleCheck, Copy, Plus } from "lucide-react";
import { useState } from "react";
import { authApi } from "@/features/auth";
import { useFmt } from "@/shared/lib/i18n";
import { usePageTitle } from "@/shared/lib/page-title";
import { useUser } from "@/shared/lib/session";
import { useMay } from "@/shared/lib/site";
import { useLoad } from "@/shared/lib/use-load";
import { Button, ButtonLink, Empty, ErrorBox, LoadingBlock, Skeleton, Choices, PageHead, type Choice, usePaged } from "@/shared/ui";
import { projectsApi } from "../api";
import { NewProjectDialog } from "../components/new-project-dialog";
import { ProjectCard } from "../components/project-card";
import { canCreateProject } from "../rules";
import { useQueryParam } from "@/shared/lib/query-param";
import { PROJECT_STATE } from "../project-state";
import type { PressSpot, ProjectState, ProjectSummary } from "../types";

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
   * A project pressed opens here instead of going to its page (Yasser, 19 December
   * 2026: "don't open it up, make it like I pressed on a planet, but open this orb and tasks"): the tasks feature's
   * orbit, given through app/. `from` is where its card was on the screen, for the zoom.
   */
  open?: (id: number, from: PressSpot | undefined, close: () => void) => React.ReactNode;
} = {}) {
  const { tr, num } = useFmt();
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
  const [from, setFrom] = useState<PressSpot>();
  const pick = (id: number, at?: PressSpot) => {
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
  const all = projects.data?.[0] ?? [];
  const shown = all.filter((p) => fits(p, show));
  // Big cards: 12 a page (four rows of three on a wide screen). The counts above stay the whole list's.
  const { items, pager, top } = usePaged(shown, { label: tr("صفحات المشاريع", "Project pages"), size: 12, resetOn: show });
  const choices: Choice<Show>[] = [
    { key: "" as Show, label: tr("الكل", "All") },
    ...(["active", "paused"] as const).map((k) => ({ key: k as Show, label: tr(PROJECT_STATE[k].ar, PROJECT_STATE[k].en) })),
    { key: "attention" as Show, label: tr("تحتاج إلى قرار", "Need a decision"), alert: true },
    // The completed projects' own place, apart from the running ones.
    { key: "done" as Show, label: tr("المشاريع المكتملة", "Completed projects"), icon: <CircleCheck size={14} aria-hidden="true" /> },
  ]
    .map((c) => ({ ...c, n: all.filter((p) => fits(p, c.key)).length }))
    .filter((c) => !c.key || c.n > 0 || show === c.key)
    .map(({ n, ...c }) => ({ ...c, count: num(n) }));

  // A project is open: its orbit is the page (the galaxy behind it has zoomed into its moon).
  if (open && openId)
    return (
      <div className="page-col flex flex-col">
        {open(openId, from, close)}
      </div>
    );

  return (
    <div className="page-col flex flex-col gap-5">
      <PageHead
        title={completedView ? tr("المشاريع المكتملة", "Completed projects") : tr("المشاريع", "Projects")}
        icon={completedView && <CircleCheck size={24} aria-hidden="true" className="text-(--st-done-ink)" />}
        back={completedView ? { label: tr("المشاريع", "Projects"), onClick: () => setShow("") } : undefined}
        note={
          completedView
            ? tr("لا تظهر في القوائم الأخرى، وتبقى هنا بملفاتها وملاحظاتها.", "They don't show in the other lists; they stay here with their files and notes.")
            : tr("اضغط على أي مشروع لترى مهامه وتقدّمه.", "Press a project to see its tasks and its progress.")
        }
      >
        {!completedView && canCreateProject(user) && may(user, "create_project") && projects.data && (
          <>
            <ButtonLink href="/templates" variant="secondary" pill>
              <Copy size={15} aria-hidden="true" />
              {tr("القوالب", "Templates")}
            </ButtonLink>
            <Button pill onClick={() => setCreating(true)}>
              <Plus size={16} aria-hidden="true" />
              {tr("مشروع جديد", "New project")}
            </Button>
          </>
        )}
      </PageHead>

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
          <Choices label={tr("عرض المشاريع", "Show projects")} items={choices} value={show} onChange={setShow} />
          {shown.length === 0 &&
            (completedView ? (
              <Empty title={tr("لا مشاريع مكتملة بعد", "No completed projects yet")} body={tr("حين يُنهى مشروع ينتقل إلى هنا.", "When a project is ended, it moves here.")} />
            ) : (
              <Empty title={tr("لا مشاريع هنا", "No projects here")} body={tr("اختر «الكل» لترى كل المشاريع.", "Choose \"All\" to see every project.")} />
            ))}
          <ul ref={top} className="grid scroll-mt-24 grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
            {items.map((p) => (
              <li key={p.id} className="flex">
                <ProjectCard project={p} pm={projects.data?.[1].find((u) => u.id === p.pm_id)} onOpen={open ? (at) => pick(p.id, at) : undefined} />
              </li>
            ))}
          </ul>
          {pager}
          </>
        ))}
      {projects.data && <NewProjectDialog open={creating} onClose={() => setCreating(false)} user={user} people={projects.data[1]} />}
    </div>
  );
}
