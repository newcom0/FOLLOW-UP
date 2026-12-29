import { Download } from "lucide-react";
import Link from "next/link";
import { useRef } from "react";
import { PrioritySign, PROJECT_STATE } from "@/features/projects";
import type { User } from "@/shared/api/types";
import { boardHref } from "@/shared/lib/board-link";
import { downloadCsv } from "@/shared/lib/csv";
import { useFmt } from "@/shared/lib/i18n";
import { cn } from "@/shared/lib/utils";
import { Avatar, Button, MaybeLink, PrintButton, ProgressBar, usePaged, WindowFoot } from "@/shared/ui";
import type { Overview, PersonRow, ProjectRow } from "../types";

// The two reports as they stand in a small window beside their node (the Nodes design): a line a project or a
// person instead of a wide table, with the same numbers, the same CSV file and printing. The whole line opens it.

const nameIn = (x: { name: string; name_en?: string }, lang: "ar" | "en") => (lang === "en" && x.name_en ? x.name_en : x.name);

/** What every report has: what it counts, the buttons to take it out, and its title on paper. */
function Report({ title, note, csv, children }: { title: string; note: string; csv: () => void; children: React.ReactNode }) {
  const { tr } = useFmt();
  const paper = useRef<HTMLDivElement>(null);
  return (
    <div ref={paper} className="flex flex-col gap-4">
      <h2 className="hidden text-xl font-semibold print:block">{title}</h2>
      <p className="text-sm text-muted">{note}</p>
      {children}
      <WindowFoot>
        <Button variant="secondary" size="sm" pill onClick={csv}>
          <Download size={15} aria-hidden="true" />
          {tr("نزّل الجدول (Excel)", "Download the table (Excel)")}
        </Button>
        <PrintButton target={() => paper.current} label={tr("اطبع أو PDF", "Print or PDF")} className="h-8 text-[13px] font-medium text-text" />
      </WindowFoot>
    </div>
  );
}

// The rule between two lines is a pseudo-element: a border would bend with the round corners of the line under the mouse.
const line = "relative -mx-2 flex flex-col gap-1.5 rounded-lg px-2 py-3 hover:bg-chip print:mx-0 print:px-0 not-first:before:absolute not-first:before:inset-x-2 not-first:before:top-0 not-first:before:h-px not-first:before:bg-line";
/** Stretched over its line, so a click anywhere on it opens it. */
const cover = "min-w-0 flex-1 truncate font-medium after:absolute after:inset-0 after:rounded-lg";

/** A number of what is late or stopped, a link to exactly those. */
function Trouble({ n, href, ar, en, label }: { n: number; href?: string; ar: string; en: string; label: string }) {
  const { tr, num } = useFmt();
  if (!n) return null;
  const text = tr(`${ar} ${num(n)}`, `${num(n)} ${en}`);
  if (!href) return <span className="font-medium text-danger">{text}</span>;
  return (
    <Link href={href} aria-label={`${label}: ${text}`} className="relative z-10 font-medium text-danger underline decoration-danger/40 underline-offset-2 hover:decoration-danger">
      {text}
    </Link>
  );
}

export function ProjectsReport({ overview: o }: { overview: Overview }) {
  const { tr, lang, num, pct, day } = useFmt();
  const title = tr("تقرير المشاريع", "Projects report");
  // The finished ones are only in the file, as on the reports page (the client, 30 November 2026).
  const rows = o.projects.filter((p) => p.state !== "done");
  const { items, pager, top } = usePaged(rows, { label: tr("صفحات تقرير المشاريع", "Projects report pages"), param: null, size: 12 });
  const csv = () =>
    downloadCsv("projects-report.csv", [
      [tr("الرمز", "Code"), tr("المشروع", "Project"), tr("الحالة", "State"), tr("المهام", "Tasks"), tr("المنجز", "Done"), tr("متأخرة", "Late"), tr("متوقفة", "Blocked"), tr("الإنجاز %", "Done %"), tr("المخطط %", "Planned %"), tr("الموعد", "End")],
      ...o.projects.map((p) => [p.code, nameIn(p, lang), tr(PROJECT_STATE[p.state].ar, PROJECT_STATE[p.state].en), p.total, p.done, p.late, p.blocked, Math.round(p.ratio * 100), Math.round(p.planned_ratio * 100), p.end ?? ""]),
    ]);
  const plan = (p: ProjectRow) => (p.overdue ? tr("تجاوز موعده", "Past its day") : p.behind ? tr("متأخر عن الخطة", "Behind plan") : undefined);
  return (
    <Report title={title} note={tr(`حتى ${day(o.today)}، للمشاريع التي تراها. الخط الصغير على الشريط هو ما تتوقعه الخطة اليوم.`, `Up to ${day(o.today)}, for the projects you can see. The small line on a bar is what the plan expects today.`)} csv={csv}>
      {rows.length === 0 && <p className="text-sm">{tr("لا مشاريع قيد العمل.", "No projects at work.")}</p>}
      <ul ref={top} aria-label={title} className="flex flex-col">
        {items.map((p) => {
          const name = nameIn(p, lang);
          return (
            <li key={p.id} className={line}>
              <span className="flex items-baseline gap-2 text-sm">
                <Link href={`/projects/${p.id}`} className={cover}>
                  <PrioritySign id={p.id} /> <span dir="auto">{name}</span>
                </Link>
                <span className="num shrink-0">
                  <b className="font-semibold">{pct(p.ratio)}</b> <span className="text-xs text-muted">{tr(`والخطة ${pct(p.planned_ratio)}`, `plan ${pct(p.planned_ratio)}`)}</span>
                </span>
              </span>
              <ProgressBar value={p.ratio} planned={p.planned_ratio} label={tr(`إنجاز ${name}`, `${name} progress`)} />
              <span className="flex flex-wrap items-baseline gap-x-3 gap-y-0.5 text-xs text-muted">
                <span>{tr(`المنجز ${num(p.done)} من ${num(p.total)}`, `${num(p.done)} of ${num(p.total)} done`)}</span>
                <Trouble n={p.late} href={boardHref(p.id, { show: "late" })} ar="المتأخرة" en="late" label={name} />
                <Trouble n={p.blocked} href={boardHref(p.id, { show: "blocked" })} ar="المتوقفة" en="blocked" label={name} />
                <span className={cn("ms-auto", plan(p) && "font-medium text-danger")}>{plan(p) ?? (p.state !== "active" ? tr(PROJECT_STATE[p.state].ar, PROJECT_STATE[p.state].en) : p.end ? tr(`التسليم ${day(p.end)}`, `Due ${day(p.end)}`) : "")}</span>
              </span>
            </li>
          );
        })}
      </ul>
      {pager}
    </Report>
  );
}

/** Everyone, or one team's people (`team`: its number, or "none" for who has no team). `hrefOf`: where a person opens, for this viewer. */
export function PeopleReport({ overview: o, people, team, hrefOf }: { overview: Overview; people: Map<number, User>; team?: string; hrefOf: (person: User) => string | undefined }) {
  const { tr, lang, num, day } = useFmt();
  const rows = o.people.filter((r) => !team || String(r.team_id ?? "none") === team);
  const { items, pager, top } = usePaged(rows, { label: tr("صفحات تقرير الموظفين", "People report pages"), param: null, size: 15, resetOn: team });
  const nameOf = (r: PersonRow) => {
    const u = people.get(r.user_id);
    return u ? nameIn(u, lang) : "-";
  };
  const teamName = (id?: number) => {
    const t = o.teams.find((x) => x.team_id === id);
    return t ? nameIn(t, lang) : tr("بلا فريق", "No team");
  };
  const title = !team ? tr("تقرير الموظفين", "People report") : team === "none" ? tr("من لا فريق لهم", "People with no team") : tr(`تقرير ${teamName(Number(team))}`, `${teamName(Number(team))}: report`);
  const csv = () =>
    downloadCsv("people-report.csv", [
      [tr("الموظف", "Person"), tr("الفريق", "Team"), tr("مفتوحة", "Open"), tr("منجزة", "Done"), tr("متأخرة", "Late"), tr("متوقفة", "Blocked"), tr("قيد المراجعة", "In review")],
      ...rows.map((r) => [nameOf(r), teamName(r.team_id), r.open, r.done, r.late, r.blocked, r.in_review]),
    ]);
  return (
    <Report title={title} note={tr(`مهام كل شخص حتى ${day(o.today)}، في المشاريع التي تراها فقط.`, `Each person's tasks up to ${day(o.today)}, only in the projects you can see.`)} csv={csv}>
      {rows.length === 0 && <p className="text-sm">{tr("لا مهام لأحد هنا بعد.", "Nobody here has tasks yet.")}</p>}
      <ul ref={top} aria-label={title} className="flex flex-col">
        {items.map((r) => {
          const u = people.get(r.user_id);
          return (
            <li key={r.user_id} className={cn(line, "flex-row items-center gap-3")}>
              {u && <Avatar user={u} size="sm" />}
              <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                <span className="flex items-baseline gap-2 text-sm">
                  <span className="min-w-0 flex-1 truncate font-medium">
                    <MaybeLink href={u && hrefOf(u)} cover>
                      {nameOf(r)}
                    </MaybeLink>
                  </span>
                  {!team && <span className="shrink-0 text-xs text-muted">{teamName(r.team_id)}</span>}
                </span>
                <span className="flex flex-wrap gap-x-3 gap-y-0.5 text-xs text-muted">
                  <span>{tr(`المفتوحة ${num(r.open)}`, `${num(r.open)} open`)}</span>
                  <span>{tr(`المنجزة ${num(r.done)}`, `${num(r.done)} done`)}</span>
                  {r.in_review > 0 && <span>{tr(`قيد المراجعة ${num(r.in_review)}`, `${num(r.in_review)} in review`)}</span>}
                  <Trouble n={r.late} ar="المتأخرة" en="late" label={nameOf(r)} />
                  <Trouble n={r.blocked} ar="المتوقفة" en="blocked" label={nameOf(r)} />
                </span>
              </span>
            </li>
          );
        })}
      </ul>
      {pager}
    </Report>
  );
}
