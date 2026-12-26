"use client";

import { Archive, BarChart3, Download, FolderKanban, Repeat2, Search, Trash2, UsersRound } from "lucide-react";
import { useMemo, useState } from "react";
import { authApi } from "@/features/auth";
import { useBugsOn } from "@/features/bugs";
import { projectsApi } from "@/features/projects";
import { AddReport, ArchivedReportView, archiveTable, canAddArchivedReport, canSeeReports, PeopleReport, ProjectsReport, reportsApi, SprintsReport } from "@/features/reports";
import { canSeeTeam, personHref } from "@/shared/lib/access";
import { useFmt } from "@/shared/lib/i18n";
import { useUser } from "@/shared/lib/session";
import { useLoad } from "@/shared/lib/use-load";
import { Dialog, ExportChoices, MapWindow, NearNode, PageIcon, TablePdfWindow, type MapLevel, type MapNode, type TablePdf } from "@/shared/ui";
import { FindDialog, FIND_FROM } from "../find-dialog";
import { orFailed } from "../failed";
import { useAsked, useLevels, useMap, type BranchProps } from "../map-context";
import { MY_TASKS } from "../my-tasks";
import { Missing } from "../missing";
import { NotMine } from "../not-mine";
import { withQuery } from "../place";
import { archivedNode, deletedNode, newestFirst, REPORTS, reportTab, sprintProjectNode, sprintProjects, teamNodes, yearOf, years, YEARS_FROM } from "../reports";
import { howMany, notLoaded } from "../words";

type Tab = "projects" | "people" | "sprints" | "archive";

/** The reports: each is a node, and its window shows it. For management; an employee has their own tasks. */
export function ReportsBranch({ node }: BranchProps) {
  const { here } = useMap();
  const { tr } = useFmt();
  const user = useUser();
  const tab = (["projects", "people", "sprints", "archive"] as const).find((t) => t === here.query.get("tab"));
  const named = useMemo<MapNode>(() => ({ ...node, label: node.label || tr("التقارير", "Reports"), face: node.face ?? <BarChart3 />, href: REPORTS }), [node, tr]);
  const tasks = useMemo<MapNode>(() => ({ key: "my-tasks", label: tr("مهامي", "My tasks"), href: MY_TASKS, weight: 0.5, face: <PageIcon k="my-tasks" /> }), [tr]);
  const parts = useMemo<Record<Tab, MapNode>>(
    () => ({
      projects: { key: "projects", label: tr("تقرير المشاريع", "Projects"), href: reportTab("projects"), note: tr("الإنجاز والخطة", "Done and planned"), weight: 0.9, face: <FolderKanban /> },
      people: { key: "people", label: tr("تقرير الموظفين", "People"), href: reportTab("people"), note: tr("كل شخص وفريق", "Each person and team"), weight: 0.75, face: <UsersRound /> },
      sprints: { key: "sprints", label: tr("تقرير الدورات", "Sprints"), href: reportTab("sprints"), note: tr("سرعة العمل", "How fast the work is"), weight: 0.6, face: <Repeat2 /> },
      archive: { key: "archive", label: tr("أرشيف التقارير", "Reports archive"), href: reportTab("archive"), note: tr("ملفات محفوظة", "Saved files"), weight: 0.6, face: <Archive /> },
    }),
    [tr],
  );
  if (!canSeeReports(user))
    return (
      <NotMine node={named} to={user.role === "admin" ? undefined : tasks}>
        {tr("التقارير للإدارة. عملك أنت تجده في «مهامي».", "The reports are for management. Your own work is in “My tasks”.")}
      </NotMine>
    );
  return (
    <>
      <Hub node={named} parts={parts} />
      {tab === "archive" && <ArchivePart node={parts.archive} />}
      {tab && tab !== "archive" && <Counted key={tab} tab={tab} node={parts[tab]} />}
    </>
  );
}

/** The reports, and the bugs of every project (their own place on the map) for who sees them. */
function Hub({ node, parts }: BranchProps & { parts: Record<Tab, MapNode> }) {
  const { tr } = useFmt();
  const bugsOn = useBugsOn(useUser());
  const levels = useMemo<MapLevel[]>(() => {
    const bugs: MapNode = { key: "bugs", label: tr("الأخطاء البرمجية", "Bugs"), href: "/bugs", note: tr("في كل المشاريع", "In every project"), weight: 0.5, face: <PageIcon k="bugs" />, keep: true };
    return [{ node, nodes: [...Object.values(parts), ...(bugsOn ? [bugs] : [])], state: "ready" }];
  }, [node, parts, bugsOn, tr]);
  useLevels(1, levels);
  return null;
}

/** The three reports counted now, from the projects this person sees. People go by their team too, sprints by project. */
function Counted({ tab, node }: BranchProps & { tab: Exclude<Tab, "archive"> }) {
  const { here, go } = useMap();
  const f = useFmt();
  const { tr } = f;
  const user = useUser();
  const load = useLoad(async () => {
    const [overview, users, projects] = await Promise.all([reportsApi.overview(), authApi.users(), user.role === "pm" ? projectsApi.projects() : []]);
    return { overview, projects, people: new Map(users.map((u) => [u.id, u])) };
  }, [user.role]);
  const data = load.data;
  const [shut, setShut] = useState(false);
  const team = tab === "people" ? (here.query.get("team") ?? undefined) : undefined;
  const withSprints = useMemo(() => (tab === "sprints" && data ? sprintProjects(data.overview) : []), [tab, data]);
  const asked = Number(here.query.get("project")) || null;
  // One project with sprints is the report itself: there is nothing to choose.
  const project = withSprints.length === 1 ? withSprints[0] : withSprints.find((p) => p.id === asked);
  const deeper = team ?? (tab === "sprints" && withSprints.length > 1 && project ? String(project.id) : undefined);

  const levels = useMemo<MapLevel[]>(() => {
    const show = () => setShut(false);
    const state = load.state.status;
    const o = data?.overview;
    const nodes = !o ? [] : tab === "people" ? teamNodes(o, f) : tab === "sprints" && withSprints.length > 1 ? withSprints.map((p) => sprintProjectNode(p, o, f)) : [];
    const path: MapLevel[] = [{ node, nodes, state, retry: load.reload, again: tab === "sprints" && withSprints.length > 1 ? undefined : show, empty: tab === "sprints" && !withSprints.length ? tr("لا يعمل أي من مشاريعك بالدورات بعد.", "None of your projects works in sprints yet.") : tr("اضغط الدائرة لترى التقرير.", "Press the circle to see the report.") }];
    if (deeper) {
      const about = Number(deeper) || 0;
      const inside: MapNode[] = tab === "people" && about && canSeeTeam(user, { id: about }) ? [{ key: "about-team", label: tr("عن الفريق", "The team"), href: `/teams/${about}`, note: tr("الأعضاء والتقييمات", "People and ratings"), weight: 0.35, face: <UsersRound /> }] : [];
      const key = tab === "people" ? `team${deeper}` : `sprints${deeper}`;
      path.push({ node: nodes.find((n) => n.key === key) ?? { key, label: tr("فريق", "Team"), weight: 0.5, face: <UsersRound />, href: reportTab("people", `&team=${deeper}`) }, nodes: inside, state, retry: load.reload, again: show });
    }
    return path;
  }, [node, tab, data, withSprints, deeper, user, load.state.status, load.reload, f, tr]);
  useLevels(2, levels);

  if (!data || shut) return null;
  const close = deeper ? () => go(reportTab(tab)) : levels[0].nodes.length ? () => setShut(true) : () => go(REPORTS);
  const { overview, people } = data;
  const title = deeper ? levels[levels.length - 1].node.label : node.label;
  if (tab === "sprints" && !project) return null;
  return (
    <MapWindow key={deeper ?? tab} title={title} onClose={close}>
      {tab === "projects" && <ProjectsReport overview={overview} />}
      {tab === "people" && <PeopleReport overview={overview} people={people} team={team} hrefOf={(u) => personHref(user, u, data.projects)} />}
      {tab === "sprints" && project && <SprintsReport overview={overview} project={project} />}
    </MapWindow>
  );
}

/**
 * The files people keep here (PDF, Excel, Word): each is a node, by year when they are many, with the deleted ones behind
 * a node of their own. "Export" saves the list: all of it, or the open year's.
 */
function ArchivePart({ node }: BranchProps) {
  const { here, go } = useMap();
  const f = useFmt();
  const { tr } = f;
  const user = useUser();
  const load = useLoad(async () => {
    const [list, deleted, users] = await Promise.all([reportsApi.archive(), orFailed(reportsApi.deletedReports(), []), authApi.users()]);
    return { list: newestFirst(list), deleted: deleted.data, noDeleted: deleted.failed, people: new Map(users.map((u) => [u.id, u])) };
  });
  const data = load.data;
  const [asked, setAsked] = useAsked<"add" | "find" | "export">();
  const [pdf, setPdf] = useState<TablePdf | null>(null);
  const inBin = here.query.get("archive-view") === "deleted";
  const id = Number(here.query.get("report")) || null;
  const open = id ? (inBin ? data?.deleted : data?.list)?.find((r) => r.id === id) : undefined;
  const many = (data?.list.length ?? 0) > YEARS_FROM;
  const year = inBin ? null : (here.query.get("year") ?? (many && open ? yearOf(open) : null));
  const back = withQuery({ path: REPORTS, query: new URLSearchParams("tab=archive") }, { "archive-view": inBin ? "deleted" : null, year });

  const levels = useMemo<MapLevel[]>(() => {
    const state = load.state.status;
    const list = data?.list ?? [];
    const file = (r: (typeof list)[number]) => archivedNode(r, `${back}&report=${r.id}`, f);
    const bin: MapNode = { key: "deleted", label: tr("المحذوفة", "Deleted"), href: reportTab("archive", "&archive-view=deleted"), note: data?.noDeleted ? notLoaded(f) : tr("تعود خلال 30 يوماً", "Kept for 30 days"), weight: 0.25, face: <Trash2 />, keep: true };
    const yearNode = (y: string): MapNode => {
      const n = list.filter((r) => yearOf(r) === y).length;
      return { key: `y${y}`, label: tr(`سنة ${y}`, y), href: reportTab("archive", `&year=${y}`), weight: 0.55, face: String(n), hint: howMany(n, f) };
    };
    const nodes: MapNode[] = many ? years(list).map(yearNode) : list.map(file);
    const save: MapNode = { key: "export", label: tr("صدّر القائمة", "Export the list"), note: "Excel, Word, PDF", weight: 0.2, face: <Download />, keep: true, press: () => setAsked("export") };
    const ofYear = year ? list.filter((r) => yearOf(r) === year) : [];
    if (data?.deleted.length || data?.noDeleted || inBin) nodes.push(bin);
    if (list.length >= FIND_FROM) nodes.push({ key: "find", label: tr("ابحث", "Search"), weight: 0.2, face: <Search />, keep: true, press: () => setAsked("find") });
    if (list.length && !year) nodes.push(save);
    if (canAddArchivedReport(user)) nodes.push({ key: "add-report", label: tr("أضف تقريراً", "Add a report"), note: "PDF, Excel, Word", weight: 0.35, look: "add", keep: true, press: () => setAsked("add") });
    const path: MapLevel[] = [{ node, nodes, state, retry: load.reload, empty: canAddArchivedReport(user) ? tr("الأرشيف فارغ. أضف أول تقرير.", "The archive is empty. Add the first report.") : tr("الأرشيف فارغ.", "The archive is empty.") }];
    if (inBin) path.push({ node: bin, nodes: (data?.deleted ?? []).map((r) => deletedNode(r, `${back}&report=${r.id}`, f)), state: data?.noDeleted ? "error" : state, retry: load.reload, empty: tr("لا تقارير محذوفة. ما تحذفه يبقى هنا 30 يوماً.", "No deleted reports. What you delete stays here for 30 days.") });
    if (year) path.push({ node: yearNode(year), nodes: [...ofYear.map(file), ...(ofYear.length ? [save] : [])], state, empty: tr("لا تقارير من هذه السنة.", "No reports of this year.") });
    if (open) path.push({ node: { ...(inBin ? deletedNode(open, "", f) : archivedNode(open, "", f)), href: `${back}&report=${open.id}` }, nodes: [], state: "ready" });
    return path;
  }, [node, data, user, many, inBin, year, open, back, load.state.status, load.reload, setAsked, f, tr]);
  useLevels(2, levels);

  return (
    <>
      {open && data && (
        <MapWindow key={open.id} title={open.title} onClose={() => go(back)}>
          <ArchivedReportView report={open} people={data.people} onMoved={() => go(back)} />
        </MapWindow>
      )}
      {id && data && !open && (
        <Missing depth={inBin || year ? 4 : 3} key={id} id={`r${id}`} label={tr("التقرير", "The report")} check={() => reportsApi.archive()}>
          {tr("لم نجد هذا التقرير هنا. ربما نُقل إلى المحذوفة.", "This report is not here. It may be among the deleted ones.")}
        </Missing>
      )}
      <NearNode node="add-report">
        <Dialog open={asked === "add"} onClose={() => setAsked(null)} title={tr("أضف تقريراً إلى الأرشيف", "Add a report to the archive")}>
          <AddReport
            inWindow
            onAdded={(r) => {
              setAsked(null);
              go(reportTab("archive", `&report=${r.id}`));
            }}
          />
        </Dialog>
      </NearNode>
      <NearNode node="export">
        {asked === "export" && data && (
          <Dialog open onClose={() => setAsked(null)} title={year ? tr(`صدّر تقارير سنة ${year}`, `Export the reports of ${year}`) : tr("صدّر القائمة", "Export the list")}>
            <div className="-mx-2.5 flex flex-col">
              <ExportChoices
                table={() => archiveTable(year ? data.list.filter((r) => yearOf(r) === year) : data.list, data.people, f)}
                onPick={(shown) => {
                  setAsked(null);
                  setPdf(shown);
                }}
              />
            </div>
          </Dialog>
        )}
      </NearNode>
      {pdf && <TablePdfWindow pdf={pdf} onClose={() => setPdf(null)} />}
      <NearNode node="find">
        {asked === "find" && data && (
          <FindDialog
            label={tr("ابحث في الأرشيف", "Search the archive")}
            placeholder={tr("عنوان التقرير", "The report's title")}
            list={data.list.map((r) => ({ node: archivedNode(r, reportTab("archive", `&report=${r.id}`), f), words: [r.file.name, r.report_date] }))}
            onClose={() => setAsked(null)}
          />
        )}
      </NearNode>
    </>
  );
}

