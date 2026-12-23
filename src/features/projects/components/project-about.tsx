import { Settings2 } from "lucide-react";
import type { User } from "@/shared/api/types";
import { useFmt } from "@/shared/lib/i18n";
import { today } from "@/shared/lib/utils";
import { Avatar, ButtonLink, CopyText, PersonName, Pill, PriorityPill } from "@/shared/ui";
import { PROJECT_STATE } from "../project-state";
import { canManageProject } from "../rules";
import type { Project } from "../types";
import { ChangeLeaderButton } from "./change-leader-button";
import { EndProjectButton } from "./end-project-button";
import { OverwatchButton } from "./overwatch-button";
import { ProjectVideoMoon } from "./project-video";
import { RenameProjectButton } from "./rename-project-button";
import { ReopenProjectButton } from "./reopen-project-button";
import { TrialMark } from "./trial-mark";

/** Every save loads the open screens again by itself (shared/lib/use-load.ts). */
const nothing = () => {};

/**
 * What a project is, in one small window (the Nodes map): its state, what it is for, who runs it and by when, and the
 * buttons to follow it, end it, open it again and change its name or its leader, each only for who may.
 */
export function ProjectAbout({ project, user, users, done, total }: { project: Project; user: User; users: User[]; /** Its finished tasks, of how many. */ done: number; total: number }) {
  const { tr, day, num } = useFmt();
  const state = PROJECT_STATE[project.state];
  const leader = users.find((u) => u.id === project.pm_id);
  const over = !!project.end && project.state !== "done" && project.end < today();

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center gap-2">
        <CopyText value={project.code} dir="ltr" className="rtl:flex-row-reverse" />
        <Pill tone={state.tone}>{tr(state.ar, state.en)}</Pill>
        <PriorityPill priority={project.priority} />
        {project.trial && <TrialMark kind="project" />}
      </div>

      {project.description ? (
        <p dir="auto" className="leading-relaxed whitespace-pre-wrap">
          {project.description}
        </p>
      ) : (
        <p className="text-sm text-muted">{tr("لم يُكتب وصف لهذا المشروع بعد.", "Nobody has described this project yet.")}</p>
      )}

      <dl className="grid grid-cols-[auto_1fr] items-center gap-x-6 gap-y-3 border-t border-line pt-4 text-sm">
        <dt className="text-muted">{tr("المسؤول", "Leader")}</dt>
        <dd className="flex items-center gap-2">
          {leader ? (
            <>
              <Avatar user={leader} size="sm" />
              <PersonName person={leader} projects={[project]} />
            </>
          ) : (
            "-"
          )}
        </dd>
        <dt className="text-muted">{tr("البدء", "Start")}</dt>
        <dd>{day(project.start)}</dd>
        <dt className="text-muted">{tr("التسليم", "Due")}</dt>
        <dd className={over ? "font-medium text-danger" : undefined}>{project.end ? `${day(project.end)}${over ? tr(" (فات موعده)", " (overdue)") : ""}` : tr("بلا موعد", "No deadline")}</dd>
        {total > 0 && (
          <>
            <dt className="text-muted">{tr("المهام المكتملة", "Tasks done")}</dt>
            <dd>{tr(`${num(done)} من ${num(total)}`, `${num(done)} of ${num(total)}`)}</dd>
          </>
        )}
      </dl>

      <div className="flex flex-col gap-3 border-t border-line pt-4 empty:hidden">
        {user.role !== "admin" && project.state !== "done" && (
          <div className="flex items-center gap-3">
            <OverwatchButton project={project} user={user} onDone={nothing} full />
            <p className="text-xs leading-relaxed text-muted">{tr("إشعار بكل مهمة جديدة وكل مهمة تُنجز هنا.", "A notification for every new and finished task here.")}</p>
          </div>
        )}
        <div className="flex flex-wrap gap-2 empty:hidden">
          <ProjectVideoMoon key={project.video?.url ?? ""} project={project} plain />
          <RenameProjectButton project={project} user={user} onDone={nothing} full />
          <ChangeLeaderButton project={project} user={user} users={users} onDone={nothing} full />
          {canManageProject(user, project) && (
            <ButtonLink href={`/projects/${project.id}/settings?part=details`} variant="secondary" pill>
              <Settings2 size={15} aria-hidden="true" />
              {tr("عدّل البيانات", "Edit the details")}
            </ButtonLink>
          )}
          <EndProjectButton project={project} user={user} onDone={nothing} full />
          <ReopenProjectButton project={project} user={user} onDone={nothing} />
        </div>
      </div>
    </div>
  );
}
