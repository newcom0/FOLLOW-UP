import Link from "next/link";
import type { Project, Sprint } from "@/features/projects";
import type { User } from "@/shared/api/types";
import { boardHref } from "@/shared/lib/board-link";
import { useFmt } from "@/shared/lib/i18n";
import { Avatar, type Fact, PersonName } from "@/shared/ui";
import { hasMoved, movedAt } from "../rules";
import type { Epic, Task } from "../types";

const link = "hover:underline";

/**
 * What is known about a task, in groups: its people, its days, where it belongs, and what happened to it. The task's page
 * and its window show the same ones. `onLog` opens its log ("Last moved").
 */
export function useTaskFacts({ task, project, people, sprints, epics, late, onLog }: { task: Task; project: Project; people: Map<number, User>; sprints: Sprint[]; epics: Epic[] | null; late: boolean; onLog: () => void }) {
  const { tr, lang, day, dateTime, ago } = useFmt();
  const person = (u: User) => (
    <span className="inline-flex min-w-0 items-center gap-2">
      <Avatar user={u} size="sm" /> <PersonName person={u} projects={[project]} />
    </span>
  );
  const creator = task.created_by ? people.get(task.created_by) : undefined;
  const assignee = task.assignee_id ? people.get(task.assignee_id) : undefined;
  const helpers = (task.helper_ids ?? []).flatMap((id) => people.get(id) ?? []);
  const sprint = sprints.find((s) => s.id === task.sprint_id);
  const phase = project.phases.find((ph) => ph.id === task.phase_id);
  const epic = epics?.find((e) => e.id === task.epic_id);
  const timeline = { href: boardHref(project.id, { view: "timeline" }), className: link, title: tr("على الجدول الزمني", "On the timeline") };

  // Who made the task comes first, with their picture (Yasser, 21 December 2026).
  const who: Fact[] = [
    { label: tr("أنشأها", "Created by"), value: creator ? person(creator) : "-" },
    { label: tr("المسؤول", "Assignee"), value: assignee ? person(assignee) : <span className="text-faint">{tr("غير مُسندة", "Unassigned")}</span> },
    ...(helpers.length
      ? [
          {
            label: tr("المشاركون", "Participants"),
            wide: true,
            value: (
              <ul aria-label={tr("المشاركون في المهمة", "The task's participants")} className="flex flex-wrap gap-x-4 gap-y-2">
                {helpers.map((u) => (
                  <li key={u.id}>{person(u)}</li>
                ))}
              </ul>
            ),
          },
        ]
      : []),
  ];
  // The days open the project's timeline, to see this task among the others.
  const days: Fact[] = [
    { label: tr("البدء", "Start"), value: <Link {...timeline}>{day(task.start)}</Link> },
    { label: tr("التسليم", "Due"), value: <Link {...timeline}>{day(task.due)}</Link>, bad: late },
  ];
  const place: Fact[] = [
    {
      label: tr("المشروع", "Project"),
      value: (
        <Link href={`/projects/${project.id}`} className={link}>
          {lang === "en" && project.name_en ? project.name_en : project.name}
        </Link>
      ),
    },
    ...(epic ? [{ label: tr("المحور", "Track"), value: <bdi>{epic.title}</bdi> }] : []),
    ...(phase
      ? [
          {
            label: tr("المرحلة", "Phase"),
            value: (
              <Link href={boardHref(project.id, { phase: phase.id })} className={link}>
                {phase.name}
              </Link>
            ),
          },
        ]
      : []),
    ...(sprint
      ? [
          {
            label: tr("الدورة", "Sprint"),
            value: (
              <Link href={boardHref(project.id, { sprint: sprint.id })} className={link}>
                {sprint.name}
              </Link>
            ),
          },
        ]
      : []),
  ];
  // When it was made and when it last moved to another column, with the time (the client, 14 December 2026).
  const past: Fact[] = [
    { label: tr("أُنشئت", "Created"), value: <time dateTime={task.created_at}>{dateTime(task.created_at)}</time> },
    {
      label: tr("آخر نقل", "Last moved"),
      value: hasMoved(task) ? (
        <button type="button" onClick={onLog} className="text-start hover:underline">
          <time dateTime={movedAt(task)}>{dateTime(movedAt(task))}</time>
        </button>
      ) : (
        <span className="text-faint">{tr("لم تُنقل بعد", "Not moved yet")}</span>
      ),
    },
    { label: tr("آخر تحديث", "Updated"), value: ago(task.updated_at) },
  ];
  return { who, days, place, past };
}
