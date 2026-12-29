import { useMemo, useState } from "react";
import { saysToday } from "@/features/presence";
import { WriteTo } from "@/features/profile";
import type { User } from "@/shared/api/types";
import { personHref } from "@/shared/lib/access";
import { useFmt } from "@/shared/lib/i18n";
import { profileHref } from "@/shared/lib/people";
import { usePresenceOf } from "@/shared/lib/presence";
import { useUser } from "@/shared/lib/session";
import { useRoleName } from "@/shared/lib/site";
import { ButtonLink, PresenceLine, tabPanel, TodayLine, WindowFoot, WindowLead, WindowPart, WindowTabs } from "@/shared/ui";
import { byPerson, doingNow, PERIODS, within, type OverviewPeriod } from "../rules";
import type { OverviewData } from "../use-overview";
import { jobIn, periodName } from "../words";
import { DoingList } from "./doing-list";
import { Happenings } from "./happenings";

/** One person's day, inside a window: are they here, what they work on, and what they did today, yesterday or this week. */
export function PersonDay({ person, data }: { person: User; data: OverviewData }) {
  const f = useFmt();
  const { tr } = f;
  const me = useUser();
  const roleName = useRoleName();
  const presence = usePresenceOf(person.id);
  const [period, setPeriod] = useState<OverviewPeriod>("today");
  const projects = useMemo(() => new Map(data.projects.map((p) => [p.id, p])), [data]);
  const people = useMemo(() => new Map(data.users.map((u) => [u.id, u])), [data]);
  const own = useMemo(() => byPerson(data.happenings, person.id), [data, person.id]);
  const list = within(own, period);
  const works = saysToday(person);
  const performance = personHref(me, person);
  return (
    <>
      <WindowLead>
        <PresenceLine id={person.id} />
        <span className="text-[13px] text-muted">{jobIn(person, roleName(person), f)}</span>
        <WriteTo person={person} className="basis-full pt-1" />
      </WindowLead>
      <WindowTabs id="ov-person" label={tr("الفترة", "Period")} tabs={PERIODS.map((p) => ({ key: p, label: periodName(p, f), count: within(own, p).length }))} value={period} onChange={setPeriod} />
      <div {...tabPanel("ov-person", period)} className="win-stack">
        {period === "today" && works && (
          <WindowPart title={tr("عمله الآن", "Work now")}>
            {presence?.projects.length ? <TodayLine id={person.id} /> : <p className="ov-none">{tr("لم يحدد مشاريعه اليوم بعد.", "Has not said which projects today yet.")}</p>}
            <DoingList tasks={doingNow(data, person.id)} projects={projects} people={people} by="project" empty={tr("لا مهمة قيد التنفيذ عنده الآن.", "No task in progress now.")} />
          </WindowPart>
        )}
        <WindowPart title={period === "today" ? tr("ما فعله اليوم", "Done today") : period === "yesterday" ? tr("ما فعله أمس", "Done yesterday") : tr("ما فعله هذا الأسبوع", "Done this week")}>
          <Happenings list={list} projects={projects} people={people} of="person" resetOn={period} empty={period === "today" ? tr("لم يُسجَّل له شيء اليوم.", "Nothing from them today.") : tr("لم يُسجَّل له شيء.", "Nothing from them.")} />
        </WindowPart>
      </div>
      <WindowFoot>
        <ButtonLink href={profileHref(person.id)} variant="secondary">
          {tr("الملف الشخصي", "Profile")}
        </ButtonLink>
        {performance && (
          <ButtonLink href={performance} variant="secondary">
            {tr("الأداء بالتفصيل", "Full performance")}
          </ButtonLink>
        )}
      </WindowFoot>
    </>
  );
}
