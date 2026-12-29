import Link from "next/link";
import { useMemo, useState } from "react";
import { PrioritySign } from "@/features/projects";
import { useFmt } from "@/shared/lib/i18n";
import { markedFirst, useMarkedProjects } from "@/shared/lib/marked-projects";
import { Input, Pill, ProgressBar, Select } from "@/shared/ui";
import { followUp, type FollowUpFilter } from "../compute";
import type { Overview } from "../types";

const FILTERS: { key: FollowUpFilter; ar: string; en: string }[] = [
  { key: "all", ar: "كل المشاريع", en: "All projects" },
  { key: "behind", ar: "متأخرة عن الخطة", en: "Behind the plan" },
  { key: "overdue", ar: "تجاوزت موعدها", en: "Past their end" },
  { key: "on-plan", ar: "على الخطة", en: "On plan" },
];

/**
 * Monitoring and evaluation's own part of the dashboard (under the shared header): "following the projects", every
 * project against its plan, with a filter and a search. Every row opens its project.
 */
export function MonitorSummary({ o }: { o: Overview }) {
  const { tr, lang, num, pct, day } = useFmt();
  const [filter, setFilter] = useState<FollowUpFilter>("all");
  const [query, setQuery] = useState("");
  const marks = useMarkedProjects();
  const rows = useMemo(() => markedFirst(followUp(o.projects, filter, query), marks), [o.projects, filter, query, marks]);
  const projectName = (p: { name: string; name_en?: string }) => (lang === "en" && p.name_en ? p.name_en : p.name);

  return (
    <>
      <section aria-labelledby="follow-title" className="gx-section">
        <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
          <h2 id="follow-title" className="text-lg font-semibold">
            {tr("متابعة المشاريع", "Following the projects")}
          </h2>
          <span className="text-sm text-muted">{tr(`آخر تحديث للبيانات: ${day(o.today)}`, `Data last updated: ${day(o.today)}`)}</span>
        </div>
        <div className="mb-3 flex flex-col gap-2 sm:flex-row">
          <Select aria-label={tr("اعرض المشاريع", "Show projects")} value={filter} onChange={(e) => setFilter(e.target.value as FollowUpFilter)} className="sm:w-56">
            {FILTERS.map((f) => (
              <option key={f.key} value={f.key}>
                {tr(f.ar, f.en)}
              </option>
            ))}
          </Select>
          <Input type="search" aria-label={tr("ابحث باسم المشروع", "Search by project name")} placeholder={tr("ابحث باسم المشروع أو رمزه…", "Search by project name or code…")} value={query} onChange={(e) => setQuery(e.target.value)} className="flex-1" />
        </div>
        {rows.length === 0 ? (
          <p className="py-4 text-center text-sm text-muted">{tr("لا مشاريع بهذا البحث.", "No projects match.")}</p>
        ) : (
          <ul className="gx-rows flex flex-col">
            {rows.map((p) => (
              <li key={p.id}>
                {/* The whole row opens the project's board (click anywhere). */}
                <Link href={`/projects/${p.id}`} className="gx-row flex flex-col gap-2 px-2 py-3 sm:flex-row sm:items-center">
                  <span className="flex min-w-0 flex-1 flex-wrap items-center gap-2">
                    <span dir="ltr" className="num text-xs text-faint">
                      {p.code}
                    </span>
                    <PrioritySign id={p.id} />
                    <span dir="auto" className="font-medium">
                      {projectName(p)}
                    </span>
                    {p.overdue && <Pill tone="blocked">{tr(`تجاوز موعده ${day(p.end)}`, `Past its end, ${day(p.end)}`)}</Pill>}
                    {p.behind && <Pill tone="review">{tr("متأخر عن الخطة", "Behind the plan")}</Pill>}
                    {!p.overdue && !p.behind && <Pill tone="done">{tr("على الخطة", "On plan")}</Pill>}
                    {p.late > 0 && <span className="text-xs text-danger">{tr(`مهام متأخرة: ${num(p.late)}`, `Late tasks: ${p.late}`)}</span>}
                  </span>
                  <span className="flex w-full items-center gap-2 text-xs text-muted sm:w-72">
                    <ProgressBar value={p.ratio} planned={p.planned_ratio} label={tr(`إنجاز ${projectName(p)}`, `${projectName(p)} progress`)} className="flex-1" />
                    <span dir="ltr" className="num shrink-0">
                      {pct(p.ratio)} / {pct(p.planned_ratio)}
                    </span>
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>
    </>
  );
}
