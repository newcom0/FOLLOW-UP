import { useState } from "react";
import Link from "next/link";
import { authApi } from "@/features/auth";
import { GithubSettingsTab } from "@/features/github";
import { ApiError } from "@/shared/api";
import type { User } from "@/shared/api/types";
import { useFmt } from "@/shared/lib/i18n";
import { usePageTitle } from "@/shared/lib/page-title";
import { useUser } from "@/shared/lib/session";
import { useLoad } from "@/shared/lib/use-load";
import { cn } from "@/shared/lib/utils";
import { useRouteParam } from "@/shared/lib/route-param";
import { ErrorBox, LoadingBlock, Skeleton } from "@/shared/ui";
import { projectsApi } from "../api";
import { DetailsTab } from "../components/settings/details-tab";
import { MembersTab } from "../components/settings/members-tab";
import { PhasesTab } from "../components/settings/phases-tab";
import { ProjectHistory } from "../components/settings/project-history";
import { StatusesTab } from "../components/settings/statuses-tab";
import { canManageProject } from "../rules";
import type { Project, ProjectEvent } from "../types";

const TABS = [
  { key: "details", ar: "البيانات", en: "Details" },
  { key: "members", ar: "الأعضاء", en: "Members" },
  { key: "statuses", ar: "الحالات", en: "Statuses" },
  { key: "phases", ar: "المراحل", en: "Phases" },
  { key: "github", ar: "GitHub", en: "GitHub" },
  { key: "history", ar: "سجل المشروع", en: "History" },
] as const;
type Tab = (typeof TABS)[number]["key"];

interface Loaded {
  project: Project;
  people: User[];
  history: ProjectEvent[];
}

/** A project's setup: details, members, statuses, phases and its history. For its PM and the CEO. */
export function ProjectSettingsPage() {
  const id = Number(useRouteParam("projects"));
  const load = useLoad<Loaded>(async () => {
    const [project, people, history] = await Promise.all([
      projectsApi.project(id),
      authApi.users(),
      projectsApi.history(id),
    ]);
    return { project, people, history };
  }, [id]);

  if (load.state.status === "loading") {
    return (
      <LoadingBlock className="page-col flex flex-col gap-4">
        <Skeleton className="h-6 w-60" />
        <Skeleton className="h-10 w-full max-w-md" />
        <Skeleton className="h-96" />
      </LoadingBlock>
    );
  }
  if (load.state.status === "error") return <ErrorBox error={load.state.error} onRetry={load.reload} />;
  return <Settings {...load.state.data} />;
}

function Settings({ project, people, history }: Loaded) {
  const { tr, lang } = useFmt();
  const user = useUser();
  const [tab, setTab] = useState<Tab>("details");
  const name = lang === "en" && project.name_en ? project.name_en : project.name;
  usePageTitle(tr(`إعدادات ${name}`, `${name} settings`));

  if (!canManageProject(user, project)) {
    return (
      <div className="mx-auto w-full max-w-xl">
        <ErrorBox
          error={new ApiError(403, tr("إعدادات المشروع لمدير القسم والمدير التنفيذي فقط.", "Project settings are for its department manager and the CEO."))}
          backHref={`/projects/${project.id}`}
        />
      </div>
    );
  }

  const peopleById = new Map(people.map((u) => [u.id, u]));
  // Each tab starts from the saved data again when that data changes (after a save here, or in another tab).
  const keyOf = (part: unknown) => JSON.stringify(part);

  return (
    <div className="page-col flex flex-col gap-5">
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
          <span>{tr("الإعدادات", "Settings")}</span>
        </nav>
        <h1 className="text-2xl font-semibold">{tr("إعدادات المشروع", "Project settings")}</h1>
      </div>

      <div role="tablist" aria-label={tr("أقسام الإعدادات", "Settings sections")} className="-mx-1 flex gap-1 overflow-x-auto border-b border-line px-1 [scrollbar-width:none]">
        {TABS.map((t) => (
          <button
            key={t.key}
            type="button"
            role="tab"
            id={`tab-${t.key}`}
            aria-controls={`panel-${t.key}`}
            aria-selected={tab === t.key}
            onClick={() => setTab(t.key)}
            className={cn(
              "-mb-px border-b-2 px-3 py-3 text-sm whitespace-nowrap",
              tab === t.key ? "border-accent font-semibold text-text" : "border-transparent text-muted hover:text-text",
            )}
          >
            {tr(t.ar, t.en)}
          </button>
        ))}
      </div>

      <div role="tabpanel" id={`panel-${tab}`} aria-labelledby={`tab-${tab}`}>
        {tab === "details" && <DetailsTab key={keyOf(project)} project={project} user={user} people={people} />}
        {tab === "members" && <MembersTab key={keyOf(project.member_ids)} project={project} people={people} />}
        {tab === "statuses" && <StatusesTab key={keyOf(project.statuses)} project={project} />}
        {tab === "phases" && <PhasesTab key={keyOf(project.phases)} project={project} />}
        {tab === "github" && <GithubSettingsTab projectId={project.id} canEdit={canManageProject(user, project)} />}
        {tab === "history" && <ProjectHistory events={history} people={peopleById} />}
      </div>
    </div>
  );
}
