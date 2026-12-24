// The reports as nodes of the map. Plain functions (tests/unit/nodes-map-reports.test.ts).
import { FileSpreadsheet, FileText, Repeat2, UsersRound } from "lucide-react";
import { daysLeft, formatLabel, reportFormat, type ArchivedReport, type Overview, type ProjectRow } from "@/features/reports";
import { arN, enN, G } from "@/shared/lib/count-words";
import type { Fmt } from "@/shared/lib/format";
import type { MapNode } from "@/shared/ui";
import { nameOf } from "./faces";
import { lateNote, openNote } from "./words";

export const REPORTS = "/reports";
export const reportTab = (tab: "projects" | "people" | "sprints" | "archive", more = "") => `${REPORTS}?tab=${tab}${more}`;
/** What the address calls the people in no team. */
export const NO_TEAM = "none";
/** From how many files the archive goes by year. */
export const YEARS_FROM = 12;

/** The teams that have someone in the report, the ones with late tasks first, and those in no team last. */
export function teamNodes(o: Overview, f: Fmt): MapNode[] {
  const { tr } = f;
  const node = (key: string, label: string): MapNode => {
    const rows = o.people.filter((r) => String(r.team_id ?? NO_TEAM) === key);
    const [open, done, late] = [rows.reduce((s, r) => s + r.open, 0), rows.reduce((s, r) => s + r.done, 0), rows.reduce((s, r) => s + r.late, 0)];
    const ratio = open + done ? done / (open + done) : 0;
    return { key: `team${key}`, label, href: reportTab("people", `&team=${key}`), note: late ? lateNote(late, f) : openNote(open, f), weight: key === NO_TEAM ? 0.35 : 0.6, face: open + done ? f.pct(ratio) : <UsersRound />, ring: open + done ? ratio : undefined, alert: late > 0, hint: open + done ? tr(`أُنجز ${f.pct(ratio)}`, `${f.pct(ratio)} done`) : undefined };
  };
  const teams = o.teams.filter((t) => o.people.some((r) => r.team_id === t.team_id)).map((t) => node(String(t.team_id), nameOf(t, f.lang)));
  teams.sort((a, b) => Number(!!b.alert) - Number(!!a.alert));
  return o.people.some((r) => !r.team_id) ? [...teams, node(NO_TEAM, tr("بلا فريق", "No team"))] : teams;
}

/** The projects that work in sprints. */
export const sprintProjects = (o: Overview) => o.projects.filter((p) => o.sprints.some((s) => s.project_id === p.id));

export function sprintProjectNode(p: ProjectRow, o: Overview, f: Fmt): MapNode {
  const n = o.sprints.filter((s) => s.project_id === p.id).length;
  return { key: `sprints${p.id}`, label: nameOf(p, f.lang), href: reportTab("sprints", `&project=${p.id}`), note: f.tr(`الدورات: ${n}`, `Sprints: ${n}`), weight: 0.5, face: <Repeat2 /> };
}

// ---------- the archive ----------

export const yearOf = (r: ArchivedReport) => r.report_date.slice(0, 4);
export const years = (list: ArchivedReport[]) => [...new Set(list.map(yearOf))].sort().reverse();
export const newestFirst = (list: ArchivedReport[]) => [...list].sort((a, b) => b.report_date.localeCompare(a.report_date) || b.id - a.id);

/** Its file's picture: a sheet for Excel, a page for PDF and Word (which one is said beside it). */
const fileFace = (r: ArchivedReport) => (reportFormat(r.file) === "excel" ? <FileSpreadsheet /> : <FileText />);

export const archivedNode = (r: ArchivedReport, href: string, f: Fmt): MapNode => ({
  key: `r${r.id}`,
  label: r.title,
  href,
  note: f.day(r.report_date),
  weight: 0.5,
  face: fileFace(r),
  more: [{ label: f.tr("الملف", "File"), value: formatLabel(r.file) }],
  hint: formatLabel(r.file),
});

/** One among the deleted: how long it can still be brought back; red in its last week. */
export function deletedNode(r: ArchivedReport, href: string, f: Fmt, now = new Date()): MapNode {
  const left = daysLeft(r.deleted_at!, now);
  return { key: `r${r.id}`, label: r.title, href, note: f.tr(`باقٍ ${arN(left, G.day)}`, `${enN(left, G.day)} left`), weight: left <= 7 ? 0.6 : 0.4, face: fileFace(r), alert: left <= 7 };
}
