import Link from "next/link";
import type { User } from "@/shared/api/types";
import { boardHref } from "@/shared/lib/board-link";
import { useFmt } from "@/shared/lib/i18n";
import { useMarkedProjects } from "@/shared/lib/marked-projects";
import { cn, daysBetween, today } from "@/shared/lib/utils";
import { Avatar, Pill, PersonName, PriorityPill, ProgressBar } from "@/shared/ui";
import { PROJECT_STATE } from "../project-state";
import type { ProjectSummary } from "../types";
import { DRAGGED } from "./folder-tile";
import { MarkButton } from "./mark-button";
import { TrialMark } from "./trial-mark";

/**
 * One project in the list. The whole card opens the project (its name is the link, stretched over the card: click
 * anywhere); "2 late" and "1 blocked" open those tasks, and the manager's name opens their page, each above the cover. The star
 * makes it a priority of this person. With `drag` the card can be pulled onto a folder (folder-tile.tsx).
 */
export function ProjectCard({ project, pm, drag }: { project: ProjectSummary; pm?: User; drag?: boolean }) {
  const { tr, lang, pct, day, num } = useFmt();
  const ratio = project.tasks_total ? project.tasks_done / project.tasks_total : 0;
  const state = PROJECT_STATE[project.state];
  const daysLeft = project.end ? daysBetween(today(), project.end) : undefined;
  const name = lang === "en" && project.name_en ? project.name_en : project.name;
  const done = project.state === "done";
  const marked = useMarkedProjects().includes(project.id);

  return (
    <div
      data-marked={marked || undefined}
      data-project={project.id}
      draggable={drag}
      onDragStart={(e) => {
        e.dataTransfer.setData(DRAGGED, String(project.id));
        e.dataTransfer.effectAllowed = "move";
      }}
      className={cn(
        "pj-card group relative flex w-full flex-col gap-4 rounded-xl border border-line bg-card p-4 transition-colors focus-within:border-accent hover:border-accent",
        done && "border-(--st-done-ink)/35 bg-(--st-done)/25",
      )}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="flex min-w-0 flex-col gap-1">
          <span className="text-xs text-muted" dir="ltr">
            {project.code}
          </span>
          <h2 className="flex flex-wrap items-center gap-x-2 gap-y-1 text-base leading-snug font-semibold group-hover:text-accent-ink">
            <Link
              href={`/projects/${project.id}`}
              // Its card is what is pulled, not the link alone.
              draggable={drag ? false : undefined}
              className="after:absolute after:inset-0 after:rounded-xl focus-visible:outline-none"
            >
              {/* Screen readers hear the code with the name, as the card shows them. */}
              <span className="sr-only">{project.code} </span>
              <span className="pj-name">{name}</span>
            </Link>
            {project.trial && <TrialMark kind="project" />}
          </h2>
        </div>
        <span className="flex shrink-0 items-center gap-1.5">
          <Pill tone={state.tone}>{tr(state.ar, state.en)}</Pill>
          <MarkButton project={project} small />
        </span>
      </div>

      <div className="flex flex-col gap-2">
        <div className="flex justify-between text-[13px]">
          <span className="text-muted">{tr("الإنجاز", "Progress")}</span>
          <span className="num font-semibold">{pct(ratio)}</span>
        </div>
        <ProgressBar value={ratio} label={tr(`إنجاز ${name}`, `${name} progress`)} barClassName={done ? "bg-(--st-done-ink)" : undefined} />
        <span className="text-xs text-muted">
          {tr(`المهام المكتملة: ${num(project.tasks_done)} من أصل ${num(project.tasks_total)}`, `${project.tasks_done} of ${project.tasks_total} tasks done`)}
        </span>
      </div>

      {(project.tasks_late > 0 || project.tasks_blocked > 0) && (
        <div className="flex flex-wrap gap-2">
          {project.tasks_late > 0 && (
            <Link href={boardHref(project.id, { show: "late" })} className="relative z-10 rounded-[5px] hover:ring-2 hover:ring-danger/30">
              <Pill tone="blocked">{tr(`${project.tasks_late} متأخرة`, `${project.tasks_late} late`)}</Pill>
            </Link>
          )}
          {project.tasks_blocked > 0 && (
            <Link href={boardHref(project.id, { show: "blocked" })} className="relative z-10 rounded-[5px] hover:ring-2 hover:ring-danger/30">
              <Pill tone="blocked">{tr(`${project.tasks_blocked} متوقفة`, `${project.tasks_blocked} blocked`)}</Pill>
            </Link>
          )}
        </div>
      )}

      <div className="mt-auto flex items-center justify-between gap-3 border-t border-line pt-3 text-[13px]">
        <span className="flex min-w-0 items-center gap-2 text-muted">
          {pm && <Avatar user={pm} size="sm" />}
          {pm ? <PersonName person={pm} className="relative z-10 truncate hover:text-text" /> : <span>-</span>}
        </span>
        <span className="flex items-center gap-2">
          <PriorityPill priority={project.priority} />
          <span className={daysLeft !== undefined && daysLeft < 0 && !done ? "text-danger" : "text-muted"} title={tr("التاريخ المتوقع للإنجاز", "Expected end")}>
            {project.end ? day(project.end) : tr("بلا موعد نهائي", "No deadline")}
          </span>
        </span>
      </div>
    </div>
  );
}
