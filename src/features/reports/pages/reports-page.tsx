import { Download } from "lucide-react";
import Link from "next/link";
import { useEffect } from "react";
import { authApi } from "@/features/auth";
import { PROJECT_STATE, projectsApi } from "@/features/projects";
import { personHref } from "@/shared/lib/access";
import { downloadCsv } from "@/shared/lib/csv";
import { useFmt } from "@/shared/lib/i18n";
import { usePageTitle } from "@/shared/lib/page-title";
import { useQueryParam } from "@/shared/lib/query-param";
import { useUser } from "@/shared/lib/session";
import { useLoad } from "@/shared/lib/use-load";
import { cn, today as todayIso } from "@/shared/lib/utils";
import { Button, Empty, ErrorBox, LoadingBlock, MaybeLink, Pill, PrintButton, ProgressBar, Select, Skeleton, usePaged } from "@/shared/ui";
import { reportsApi } from "../api";
import { canSeeReports } from "../rules";
import { ReportArchive } from "../components/report-archive";
import { boardHref } from "@/shared/lib/board-link";

type Tab = "projects" | "people" | "archive";
const TAB_KEYS = ["projects", "people", "archive"] as const;
const TABS: { key: Tab; ar: string; en: string }[] = [
  { key: "projects", ar: "حسب المشروع", en: "By project" },
  { key: "people", ar: "حسب الفريق والموظف", en: "By team and person" },
  // The PDFs people upload, each with its date (TSK-1178).
  { key: "archive", ar: "أرشيف التقارير", en: "Reports archive" },
];

const th = "px-3 py-2 text-start text-xs font-medium whitespace-nowrap text-muted";
const td = "px-3 py-2 whitespace-nowrap";

/**
 * The reports (the brief: per project, per team or employee). Each table downloads as a CSV file for Excel. Every
 * number is over the projects this person may see.
 */
export function ReportsPage() {
  const { tr, lang, num, pct, day } = useFmt();
  usePageTitle(tr("التقارير", "Reports"));
  const user = useUser();
  const allowed = canSeeReports(user);
  const load = useLoad(() => (allowed ? Promise.all([reportsApi.overview(), authApi.users(), user.role === "pm" ? projectsApi.projects() : Promise.resolve([])]) : Promise.resolve(null)), [allowed]);
  // In the address, so a link can open a tab already set: /reports?tab=people&team=1.
  const [tab, setTab] = useQueryParam<Tab>("tab", "projects", TAB_KEYS);
  const [team, setTeam] = useQueryParam<string>("team", "");
  // On a phone the tabs are wider than the screen: the chosen one is always in view, also when a link opened it.
  useEffect(() => {
    document.getElementById(`report-${tab}`)?.scrollIntoView({ block: "nearest", inline: "nearest" });
  }, [tab]);

  const o = load.data?.[0];
  const people = new Map((load.data?.[1] ?? []).map((u) => [u.id, u]));
  const nameOf = (id: number) => {
    const u = people.get(id);
    return u ? (lang === "en" && u.name_en ? u.name_en : u.name) : "-";
  };
  const projectName = (p: { name: string; name_en?: string }) => (lang === "en" && p.name_en ? p.name_en : p.name);
  const teamName = (id?: number) => {
    const t = o?.teams.find((x) => x.team_id === id);
    return t ? (lang === "en" && t.name_en ? t.name_en : t.name) : tr("بلا فريق", "No team");
  };

  const peopleRows = o ? o.people.filter((r) => !team || String(r.team_id ?? "none") === team) : [];
  // Completed projects don't show in the table (the client, 30 November 2026); they have their own page, /?show=done.
  const projectRows = o ? o.projects.filter((p) => p.state !== "done") : [];
  // Each tab's list in pages, each with its own address key (the tab is in the address too). The CSV keeps every row.
  // Called before the "not allowed" return below, so the hooks run on every render.
  const { items: projectItems, pager: projectPager, top: projectTop } = usePaged(projectRows, { label: tr("صفحات تقرير المشاريع", "Projects report pages"), param: "projects-page", size: 25 });
  const { items: peopleItems, pager: peoplePager, top: peopleTop } = usePaged(peopleRows, { label: tr("صفحات تقرير الموظفين", "People report pages"), param: "people-page", size: 25 });

  if (!allowed) return <Empty title={tr("التقارير للإدارة", "Reports are for management")} body={tr("افتح «مهامي» لترى مهامك.", 'Open "My tasks" to see your tasks.')} />;

  const csv = () => {
    if (!o) return;
    if (tab === "projects") {
      downloadCsv("projects-report.csv", [
        [tr("الرمز", "Code"), tr("المشروع", "Project"), tr("الحالة", "State"), tr("المهام", "Tasks"), tr("المنجز", "Done"), tr("متأخرة", "Late"), tr("متوقفة", "Blocked"), tr("الإنجاز %", "Done %"), tr("المخطط %", "Planned %"), tr("الموعد", "End")],
        ...o.projects.map((p) => [p.code, projectName(p), tr(PROJECT_STATE[p.state].ar, PROJECT_STATE[p.state].en), p.total, p.done, p.late, p.blocked, Math.round(p.ratio * 100), Math.round(p.planned_ratio * 100), p.end ?? ""]),
      ]);
    } else {
      downloadCsv("people-report.csv", [
        [tr("الموظف", "Person"), tr("الفريق", "Team"), tr("مفتوحة", "Open"), tr("منجزة", "Done"), tr("متأخرة", "Late"), tr("متوقفة", "Blocked"), tr("قيد المراجعة", "In review")],
        ...peopleRows.map((r) => [nameOf(r.user_id), teamName(r.team_id), r.open, r.done, r.late, r.blocked, r.in_review]),
      ]);
    }
  };

  return (
    <div className="page-col flex flex-col gap-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="flex flex-col gap-1">
          <h1 className="text-2xl font-semibold">{tr("التقارير", "Reports")}</h1>
          {/* The whole line is there from the start (today's date until the server's comes), so nothing under it moves. */}
          <p className="text-sm text-muted">{tr(`حتى ${day(o?.today ?? todayIso())}، للمشاريع التي تراها.`, `Up to ${day(o?.today ?? todayIso())}, for the projects you can see.`)}</p>
        </div>
        {/* The archive is files, not a table: nothing to print or download as CSV there. */}
        <div className={cn("flex flex-wrap items-center gap-2", tab === "archive" && "hidden")}>
          <PrintButton target={() => null} />
          <Button variant="secondary" pill onClick={csv} disabled={!o}>
            <Download size={15} aria-hidden="true" />
            {tr("نزّل الجدول (CSV)", "Download the table (CSV)")}
          </Button>
        </div>
      </div>

      <div role="tablist" aria-label={tr("نوع التقرير", "Report")} className="-mx-1 flex gap-1 overflow-x-auto border-b border-line px-1 [scrollbar-width:none]">
        {TABS.map((t) => (
          <button
            key={t.key}
            type="button"
            role="tab"
            id={`report-${t.key}`}
            aria-controls="report-panel"
            aria-selected={tab === t.key}
            onClick={() => setTab(t.key)}
            className={cn("-mb-px border-b-2 px-3 py-3 text-sm whitespace-nowrap", tab === t.key ? "border-accent font-semibold text-text" : "border-transparent text-muted hover:text-text")}
          >
            {tr(t.ar, t.en)}
          </button>
        ))}
      </div>

      <div id="report-panel" role="tabpanel" aria-labelledby={`report-${tab}`}>
        {tab === "archive" && <ReportArchive people={people} />}
        {tab !== "archive" && load.state.status === "loading" && (
          <LoadingBlock>
            <Skeleton className="h-72" />
          </LoadingBlock>
        )}
        {tab !== "archive" && load.state.status === "error" && <ErrorBox error={load.state.error} onRetry={load.reload} />}

        {o && tab === "projects" && (
          <div className="flex flex-col gap-3">
            <div ref={projectTop} className="overflow-x-auto rounded-xl border border-line bg-card">
              <table className="w-full text-sm">
                <caption className="sr-only">{tr("تقرير المشاريع", "Projects report")}</caption>
                <thead className="border-b border-line">
                  <tr>
                    <th className={th}>{tr("المشروع", "Project")}</th>
                    <th className={th}>{tr("الحالة", "State")}</th>
                    <th className={th}>{tr("المنجز", "Done")}</th>
                    <th className={th}>{tr("متأخرة", "Late")}</th>
                    <th className={th}>{tr("متوقفة", "Blocked")}</th>
                    <th className={th}>{tr("الإنجاز مقابل الخطة", "Done vs plan")}</th>
                    <th className={th}>{tr("الموعد", "End")}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {projectItems.map((p) => (
                    // The whole row opens the project (its name is the link, stretched over the row).
                    <tr key={p.id} className="relative hover:bg-card-2">
                      <td className={td}>
                        <Link href={`/projects/${p.id}`} className="font-medium after:absolute after:inset-0 hover:underline">
                          <span dir="auto">{projectName(p)}</span>
                        </Link>
                        <span dir="ltr" className="mx-2 text-xs text-faint">
                          {p.code}
                        </span>
                      </td>
                      <td className={td}>
                        <Pill tone={PROJECT_STATE[p.state].tone}>{tr(PROJECT_STATE[p.state].ar, PROJECT_STATE[p.state].en)}</Pill>
                      </td>
                      <td className={cn(td, "num")}>
                        {num(p.done)}/{num(p.total)}
                      </td>
                      <td className={cn(td, "num", p.late > 0 && "font-semibold text-danger")}>
                        {p.late > 0 ? (
                          <Link href={boardHref(p.id, { show: "late" })} className="relative z-10 underline decoration-danger/40 underline-offset-2 hover:decoration-danger" aria-label={tr(`المتأخرة في ${projectName(p)}: ${num(p.late)}`, `Late in ${projectName(p)}: ${p.late}`)}>
                            {num(p.late)}
                          </Link>
                        ) : (
                          num(p.late)
                        )}
                      </td>
                      <td className={cn(td, "num")}>
                        {p.blocked > 0 ? (
                          <Link href={boardHref(p.id, { show: "blocked" })} className="relative z-10 underline decoration-line-strong underline-offset-2 hover:decoration-text" aria-label={tr(`المتوقفة في ${projectName(p)}: ${num(p.blocked)}`, `Blocked in ${projectName(p)}: ${p.blocked}`)}>
                            {num(p.blocked)}
                          </Link>
                        ) : (
                          num(p.blocked)
                        )}
                      </td>
                      <td className={td}>
                        <span className="flex min-w-48 items-center gap-2">
                          <ProgressBar value={p.ratio} planned={p.planned_ratio} label={tr(`إنجاز ${projectName(p)}`, `${projectName(p)} progress`)} className="flex-1" />
                          <span className="num text-xs text-muted">
                            {pct(p.ratio)} / {pct(p.planned_ratio)}
                          </span>
                        </span>
                      </td>
                      <td className={cn(td, p.overdue && "text-danger")}>{day(p.end)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {projectPager}
          </div>
        )}

        {o && tab === "people" && (
          <div className="flex flex-col gap-3">
            <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
            <Select aria-label={tr("اختر الفريق", "Choose the team")} value={team} onChange={(e) => setTeam(e.target.value)} className="h-9 w-auto">
              <option value="">{tr("كل الفرق", "All teams")}</option>
              {o.teams.map((t) => (
                <option key={t.team_id} value={t.team_id}>
                  {lang === "en" && t.name_en ? t.name_en : t.name}
                </option>
              ))}
              <option value="none">{tr("بلا فريق", "No team")}</option>
            </Select>
            {/* A chosen team: the way to its own page (its people and quick ratings). */}
            {team && team !== "none" && (
              <Link href={`/teams/${team}`} className="text-sm font-medium text-accent underline-offset-4 hover:underline">
                {tr("صفحة الفريق وتقييماته", "The team's page and ratings")}
              </Link>
            )}
            </div>
            <div ref={peopleTop} className="overflow-x-auto rounded-xl border border-line bg-card">
              <table className="w-full text-sm">
                <caption className="sr-only">{tr("تقرير الموظفين", "People report")}</caption>
                <thead className="border-b border-line">
                  <tr>
                    <th className={th}>{tr("الموظف", "Person")}</th>
                    <th className={th}>{tr("الفريق", "Team")}</th>
                    <th className={th}>{tr("مفتوحة", "Open")}</th>
                    <th className={th}>{tr("منجزة", "Done")}</th>
                    <th className={th}>{tr("متأخرة", "Late")}</th>
                    <th className={th}>{tr("متوقفة", "Blocked")}</th>
                    <th className={th}>{tr("قيد المراجعة", "In review")}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {peopleItems.map((r) => (
                    // The whole row opens the person's performance, when this viewer may open it.
                    <tr key={r.user_id} className="relative hover:bg-card-2">
                      <td className={cn(td, "font-medium")}>
                        <MaybeLink href={people.get(r.user_id) && personHref(user, people.get(r.user_id)!, load.data?.[2])} cover>
                          {nameOf(r.user_id)}
                        </MaybeLink>
                      </td>
                      <td className={td}>
                        {r.team_id ? (
                          <Link href={`/teams/${r.team_id}`} className="relative z-10 hover:underline">
                            {teamName(r.team_id)}
                          </Link>
                        ) : (
                          teamName(r.team_id)
                        )}
                      </td>
                      <td className={cn(td, "num")}>{num(r.open)}</td>
                      <td className={cn(td, "num")}>{num(r.done)}</td>
                      <td className={cn(td, "num", r.late > 0 && "font-semibold text-danger")}>{num(r.late)}</td>
                      <td className={cn(td, "num")}>{num(r.blocked)}</td>
                      <td className={cn(td, "num")}>{num(r.in_review)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
              {peopleRows.length === 0 && <p className="p-6 text-center text-sm text-muted">{tr("لا أحد هنا.", "Nobody here.")}</p>}
            </div>
            {peoplePager}
            <p className="text-xs text-faint">{tr("تُحسب مهام كل شخص في المشاريع التي تراها فقط. تقييم الأداء في صفحة «الأداء»، ولا يعتمد على عدد المهام وحده.", "Each person's tasks count only in the projects you can see. Performance reviews are on the Performance page and don't rest on task counts alone.")}</p>
          </div>
        )}
      </div>
    </div>
  );
}
