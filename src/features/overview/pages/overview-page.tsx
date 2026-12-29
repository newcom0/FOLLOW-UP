import { useMemo } from "react";
import { saysToday } from "@/features/presence";
import { PROJECT_STATE } from "@/features/projects";
import type { User } from "@/shared/api/types";
import { useFmt } from "@/shared/lib/i18n";
import { usePageTitle } from "@/shared/lib/page-title";
import { usePresence } from "@/shared/lib/presence";
import { useQueryParam } from "@/shared/lib/query-param";
import { useUser } from "@/shared/lib/session";
import { useRoleName } from "@/shared/lib/site";
import { Avatar, AvatarStack, Choices, Dialog, Empty, ErrorBox, LoadingBlock, PageHead, PresenceLine, Skeleton, usePaged } from "@/shared/ui";
import { PersonDay } from "../components/person-day";
import { ProjectDay } from "../components/project-day";
import { byPerson, canSeeOverview, countsOf, inProject, PERIODS, presentFirst, within, type OverviewPeriod } from "../rules";
import type { Happening, OverviewProject } from "../types";
import { useOverview, type OverviewData } from "../use-overview";
import { jobIn, nameIn, periodName, saidOf, updates } from "../words";

type Who = "all" | "here" | "unsaid";

/**
 * /overview: everyone and every project on one page, for the CEO, the monitor and the system admin. A person's line says
 * whether they are here, what they work on today and the last thing they did; a project's says who is on it and its last
 * update. Pressing a line opens the whole day of that person, or of that project. On the Nodes map the same is the second
 * main circle.
 */
export function OverviewPage() {
  const f = useFmt();
  const { tr } = f;
  usePageTitle(tr("نظرة عامة", "Overview"));
  const may = canSeeOverview(useUser());
  const load = useOverview(may);
  if (!may) return <Empty title={tr("هذه الصفحة ليست من صلاحياتك", "This page is not one of yours")} body={tr("يراها المدير التنفيذي والمتابعة ومسؤول النظام.", "The CEO, monitoring and the system admin see it.")} />;
  if (load.state.status === "error") return <ErrorBox error={load.state.error} onRetry={load.reload} />;
  if (!load.data)
    return (
      <LoadingBlock className="page-col flex flex-col gap-4">
        <Skeleton className="h-10 w-48" />
        <Skeleton className="h-72" />
        <Skeleton className="h-56" />
      </LoadingBlock>
    );
  return <View data={load.data} />;
}

function View({ data }: { data: OverviewData }) {
  const f = useFmt();
  const { tr, num } = f;
  const presence = usePresence();
  const [period, setPeriod] = useQueryParam<OverviewPeriod>("when", "today", PERIODS);
  const [who, setWho] = useQueryParam<Who>("who", "all", ["all", "here", "unsaid"]);
  const [person, setPerson] = useQueryParam<string>("person", "");
  const [project, setProject] = useQueryParam<string>("project", "");
  const people = useMemo(() => new Map(data.users.map((u) => [u.id, u])), [data]);
  const projects = useMemo(() => new Map(data.projects.map((p) => [p.id, p])), [data]);
  const of = useMemo(() => new Map(presence?.people.map((p) => [p.user_id, p])), [presence]);
  const list = within(data.happenings, period);
  const counts = countsOf(data.happenings, presence);

  const everyone = presentFirst(data.users, presence);
  const here = everyone.filter((u) => (of.get(u.id)?.status ?? "offline") !== "offline");
  const unsaid = everyone.filter((u) => saysToday(u) && !of.get(u.id)?.projects.length);
  const shown = who === "here" ? here : who === "unsaid" ? unsaid : everyone;
  const { items: rows, pager: morePeople, top: peopleTop } = usePaged(shown, { label: tr("صفحات الأشخاص", "People pages"), param: "people-page", size: 10, resetOn: who });
  // The ones something happened in come first, the newest on top.
  const last = new Map<number, Happening>();
  for (const h of list) if (!last.has(h.project_id)) last.set(h.project_id, h);
  const byUpdate = [...data.projects].sort((a, b) => (last.get(b.id)?.at ?? "").localeCompare(last.get(a.id)?.at ?? "") || a.id - b.id);
  const { items: works, pager: moreProjects, top: projectsTop } = usePaged(byUpdate, { label: tr("صفحات المشاريع", "Project pages"), param: "projects-page", size: 10 });
  const openPerson = people.get(Number(person));
  const openProject = projects.get(Number(project));

  return (
    <div className="page-col flex flex-col gap-6">
      <PageHead title={tr("نظرة عامة", "Overview")} note={tr("من متصل الآن، ومن يعمل على ماذا، وما الذي تغيّر في كل مشروع.", "Who is online, who works on what, and what changed in every project.")}>
        <Choices label={tr("الفترة", "Period")} items={PERIODS.map((p) => ({ key: p, label: periodName(p, f) }))} value={period} onChange={setPeriod} />
      </PageHead>

      <section aria-labelledby="ov-people" className="flex flex-col gap-3">
        <div className="ov-head">
          <h2 id="ov-people">{tr("الأشخاص", "People")}</h2>
          <Choices
            label={tr("من يظهر", "Who shows")}
            items={[
              { key: "all", label: tr("الكل", "All"), count: num(everyone.length) },
              { key: "here", label: tr("متصلون الآن", "Online now"), count: num(counts.online ?? 0) },
              { key: "unsaid", label: tr("لم يحددوا مشاريعهم", "No projects chosen"), count: num(unsaid.length) },
            ]}
            value={who}
            onChange={setWho}
          />
        </div>
        {shown.length === 0 ? (
          <Empty title={who === "here" ? tr("لا أحد متصل الآن", "Nobody is online now") : tr("كلهم حددوا مشاريع اليوم", "Everyone chose today's projects")} />
        ) : (
          <>
            <ul ref={peopleTop} className="ov-table" data-kind="people">
              <li aria-hidden="true" className="ov-cols">
                <span>{tr("الشخص", "Person")}</span>
                <span>{tr("الحالة", "Status")}</span>
                <span>{tr("يعمل اليوم على", "Working on today")}</span>
                <span>{tr("ما فعله", "What they did")}</span>
              </li>
              {rows.map((u) => (
                <PersonRow key={u.id} person={u} on={of.get(u.id)?.projects ?? []} did={byPerson(list, u.id)} projects={projects} people={people} onOpen={() => setPerson(String(u.id))} />
              ))}
            </ul>
            {morePeople}
          </>
        )}
      </section>

      <section aria-labelledby="ov-projects" className="flex flex-col gap-3">
        <div className="ov-head">
          <h2 id="ov-projects">{tr("المشاريع", "Projects")}</h2>
        </div>
        <ul ref={projectsTop} className="ov-table" data-kind="projects">
          <li aria-hidden="true" className="ov-cols">
            <span>{tr("المشروع", "Project")}</span>
            <span>{tr("يعمل عليه اليوم", "On it today")}</span>
            <span>{tr("التحديثات", "Updates")}</span>
            <span>{tr("آخر تحديث", "Last update")}</span>
          </li>
          {works.map((p) => (
            <ProjectRow key={p.id} project={p} on={everyone.filter((u) => of.get(u.id)?.projects.some((x) => x.id === p.id))} got={inProject(list, p.id)} projects={projects} people={people} onOpen={() => setProject(String(p.id))} />
          ))}
        </ul>
        {moreProjects}
      </section>

      <Dialog open={!!openPerson} onClose={() => setPerson("")} title={openPerson ? nameIn(openPerson, f) : ""}>
        {openPerson && <PersonDay key={openPerson.id} person={openPerson} data={data} />}
      </Dialog>
      <Dialog open={!openPerson && !!openProject} onClose={() => setProject("")} title={openProject ? nameIn(openProject, f) : ""}>
        {openProject && <ProjectDay key={openProject.id} project={openProject} data={data} />}
      </Dialog>
    </div>
  );
}

interface Known {
  projects: Map<number, OverviewProject>;
  people: Map<number, User>;
}

function PersonRow({ person, on, did, projects, people, onOpen }: Known & { person: User; on: { id: number; name: string; name_en?: string }[]; did: Happening[]; onOpen: () => void }) {
  const f = useFmt();
  const { tr } = f;
  const roleName = useRoleName();
  const last = did[0];
  return (
    <li>
      <span className="ov-one">
        <Avatar user={person} presence />
        <span className="flex min-w-0 flex-col">
          <button type="button" onClick={onOpen} className="ov-open" dir="auto">
            {nameIn(person, f)}
          </button>
          <bdi className="truncate text-xs text-muted">{jobIn(person, roleName(person), f)}</bdi>
        </span>
      </span>
      <PresenceLine id={person.id} className="ov-status" />
      <span className="ov-cell" data-none={(!on.length && !saysToday(person)) || undefined}>
        {on.length ? <bdi>{on.map((p) => nameIn(p, f)).join(tr("، ", ", "))}</bdi> : <span className="text-muted">{saysToday(person) ? tr("لم يحدد بعد", "Not chosen yet") : "-"}</span>}
      </span>
      <LastOne h={last} many={did.length} projects={projects} people={people} />
    </li>
  );
}

function ProjectRow({ project, on, got, projects, people, onOpen }: Known & { project: OverviewProject; on: User[]; got: Happening[]; onOpen: () => void }) {
  const f = useFmt();
  const { tr, num } = f;
  const state = PROJECT_STATE[project.state];
  return (
    <li>
      <span className="flex min-w-0 flex-col">
        <button type="button" onClick={onOpen} className="ov-open" dir="auto">
          {nameIn(project, f)}
        </button>
        <span className="text-xs text-muted">
          {tr(state.ar, state.en)}
          {tr("، ", ", ")}
          {tr(`أُنجز ${num(project.done)} من ${num(project.total)}`, `${num(project.done)} of ${num(project.total)} done`)}
        </span>
      </span>
      <span className="ov-cell">{on.length ? <AvatarStack users={on} /> : <span className="text-muted">{tr("لا أحد اليوم", "Nobody today")}</span>}</span>
      <span className="ov-cell num">{num(got.length)}</span>
      <LastOne h={got[0]} projects={projects} people={people} by />
    </li>
  );
}

/** The last thing that happened, in one line, and how long ago. `many`: how many there were. `by`: say who did it. */
function LastOne({ h, many, by, projects, people }: Known & { h?: Happening; many?: number; by?: boolean }) {
  const f = useFmt();
  const { tr } = f;
  if (!h) return <span className="ov-cell text-muted">{tr("لا تحديثات", "No updates")}</span>;
  const who = by ? people.get(h.actor_id) : undefined;
  return (
    <span className="ov-cell ov-last">
      <span className="truncate" dir="auto">
        {who && <b>{nameIn(who, f)} </b>}
        {saidOf(h, projects, people, f)}
      </span>
      <span className="text-xs text-muted">
        {many !== undefined && many > 1 ? tr(`${updates(many, f)}، آخرها ${f.ago(h.at)}`, `${updates(many, f)}, the last ${f.ago(h.at)}`) : f.ago(h.at)}
      </span>
    </span>
  );
}
