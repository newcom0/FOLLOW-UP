import { Settings2 } from "lucide-react";
import type { User } from "@/shared/api/types";
import { useFmt } from "@/shared/lib/i18n";
import { useWorkingOn } from "@/shared/lib/presence";
import { today } from "@/shared/lib/utils";
import { Avatar, ButtonLink, CopyText, LinkedText, PeopleRow, PersonName, Pill, PriorityPill, Facts, WindowActions, WindowFoot, WindowLead } from "@/shared/ui";
import { PROJECT_STATE } from "../project-state";
import { canManageProject } from "../rules";
import type { Project } from "../types";
import { ChangeLeaderButton } from "./change-leader-button";
import { EndProjectButton } from "./end-project-button";
import { MarkButton } from "./mark-button";
import { MembersButton } from "./members-button";
import { OverwatchButton } from "./overwatch-button";
import { ProjectVideoButton } from "./project-video";
import { RenameProjectButton } from "./rename-project-button";
import { ReopenProjectButton } from "./reopen-project-button";
import { TrialMark } from "./trial-mark";

/** Every save loads the open screens again by itself (shared/lib/use-load.ts). */
const nothing = () => {};

/**
 * What a project is, in one small window (the Nodes map): its state, what it is for, who runs it and by when, and the
 * buttons to follow it, end it, open it again and change its people, its name or its leader, each only for who may.
 */
export function ProjectAbout({ project, user, users, done, total }: { project: Project; user: User; users: User[]; /** Its finished tasks, of how many. */ done: number; total: number }) {
  const { tr, day, num } = useFmt();
  const state = PROJECT_STATE[project.state];
  const leader = users.find((u) => u.id === project.pm_id);
  const here = useWorkingOn(project.id);
  const working = users.filter((u) => here.has(u.id));
  const over = !!project.end && project.state !== "done" && project.end < today();

  return (
    <div className="win-stack">
      <WindowLead>
        <CopyText value={project.code} dir="ltr" className="rtl:flex-row-reverse" />
        <Pill tone={state.tone}>{tr(state.ar, state.en)}</Pill>
        <PriorityPill priority={project.priority} />
        {project.trial && <TrialMark kind="project" />}
      </WindowLead>

      {project.description ? (
        <p dir="auto" className="leading-relaxed whitespace-pre-wrap">
          <LinkedText text={project.description} />
        </p>
      ) : (
        <p className="text-sm text-muted">{tr("لم يُكتب وصف لهذا المشروع بعد.", "Nobody has described this project yet.")}</p>
      )}

      <Facts
        items={[
          {
            label: tr("المسؤول", "Leader"),
            value: leader ? (
              <>
                <Avatar user={leader} size="sm" />
                <PersonName person={leader} />
              </>
            ) : (
              "-"
            ),
          },
          working.length > 0 && { label: tr("يعمل عليه اليوم", "Working on it today"), value: <PeopleRow people={working} />, wide: true },
          total > 0 && { label: tr("المهام المكتملة", "Tasks done"), value: tr(`${num(done)} من ${num(total)}`, `${num(done)} of ${num(total)}`) },
          { label: tr("البدء", "Start"), value: day(project.start) },
          { label: tr("التسليم", "Due"), value: project.end ? `${day(project.end)}${over ? tr(" (فات موعده)", " (overdue)") : ""}` : tr("بلا موعد", "No deadline"), bad: over },
        ]}
      />

      {user.role !== "admin" && project.state !== "done" && (
        <div className="flex items-center gap-3">
          <OverwatchButton project={project} user={user} onDone={nothing} full />
          <p className="text-xs leading-relaxed text-muted">{tr("إشعار بكل مهمة جديدة وكل مهمة تُنجز هنا.", "A notification for every new and finished task here.")}</p>
        </div>
      )}
      <div className="flex items-center gap-3">
        <MarkButton project={project} />
        <p className="text-xs leading-relaxed text-muted">{tr("يظهر لك أولاً وبشكل بارز. لا يراه غيرك.", "It stands out and comes first, for you only.")}</p>
      </div>
      <WindowActions>
        <ProjectVideoButton key={project.video?.url ?? ""} project={project} />
        <MembersButton project={project} user={user} users={users} />
        <RenameProjectButton project={project} user={user} onDone={nothing} full />
        <ChangeLeaderButton project={project} user={user} users={users} onDone={nothing} full />
        <EndProjectButton project={project} user={user} onDone={nothing} full />
        <ReopenProjectButton project={project} user={user} onDone={nothing} />
      </WindowActions>
      {canManageProject(user, project) && (
        <WindowFoot>
          <ButtonLink href={`/projects/${project.id}/settings?part=details`} pill>
            <Settings2 size={15} aria-hidden="true" />
            {tr("عدّل البيانات", "Edit the details")}
          </ButtonLink>
        </WindowFoot>
      )}
    </div>
  );
}
