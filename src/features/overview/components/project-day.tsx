import { useMemo, useState } from "react";
import { PROJECT_STATE } from "@/features/projects";
import { useFmt } from "@/shared/lib/i18n";
import { useWorkingOn } from "@/shared/lib/presence";
import { ButtonLink, PeopleRow, Pill, tabPanel, WindowFoot, WindowLead, WindowPart, WindowTabs } from "@/shared/ui";
import { inProject, PERIODS, within, type OverviewPeriod } from "../rules";
import type { OverviewProject } from "../types";
import type { OverviewData } from "../use-overview";
import { periodName } from "../words";
import { DoingList } from "./doing-list";
import { Happenings } from "./happenings";

/** One project now, inside a window: who is on it today, what is in progress, and every update it got. */
export function ProjectDay({ project, data }: { project: OverviewProject; data: OverviewData }) {
  const f = useFmt();
  const { tr, num } = f;
  const [period, setPeriod] = useState<OverviewPeriod>("today");
  const projects = useMemo(() => new Map(data.projects.map((p) => [p.id, p])), [data]);
  const people = useMemo(() => new Map(data.users.map((u) => [u.id, u])), [data]);
  const own = useMemo(() => inProject(data.happenings, project.id), [data, project.id]);
  const onIt = useWorkingOn(project.id);
  const state = PROJECT_STATE[project.state];
  return (
    <>
      <WindowLead>
        <Pill tone={state.tone}>{tr(state.ar, state.en)}</Pill>
        <span className="text-[13px] text-muted">{tr(`أُنجز ${num(project.done)} من ${num(project.total)}`, `${num(project.done)} of ${num(project.total)} done`)}</span>
        {project.late > 0 && <span className="text-[13px] font-medium text-danger">{tr(`${num(project.late)} متأخرة`, `${num(project.late)} late`)}</span>}
      </WindowLead>
      <WindowTabs id="ov-project" label={tr("الفترة", "Period")} tabs={PERIODS.map((p) => ({ key: p, label: periodName(p, f), count: within(own, p).length }))} value={period} onChange={setPeriod} />
      <div {...tabPanel("ov-project", period)} className="win-stack">
        {period === "today" && project.state !== "done" && (
          <WindowPart title={tr("يعمل عليه اليوم", "Working on it today")}>
            {onIt.size ? <PeopleRow people={data.users.filter((u) => onIt.has(u.id))} /> : <p className="ov-none">{tr("لم يختره أحد اليوم.", "Nobody chose it today.")}</p>}
            <DoingList tasks={data.doing.filter((t) => t.project_id === project.id)} projects={projects} people={people} by="person" empty={tr("لا مهمة قيد التنفيذ الآن.", "No task in progress now.")} />
          </WindowPart>
        )}
        <WindowPart title={tr("ما حدث فيه", "What happened")}>
          <Happenings list={within(own, period)} projects={projects} people={people} of="project" resetOn={period} empty={period === "today" ? tr("لا تحديث عليه اليوم.", "No update today.") : tr("لا تحديث عليه.", "No update.")} />
        </WindowPart>
      </div>
      <WindowFoot>
        <ButtonLink href={`/projects/${project.id}`} variant="secondary">
          {tr("افتح المشروع", "Open the project")}
        </ButtonLink>
      </WindowFoot>
    </>
  );
}
