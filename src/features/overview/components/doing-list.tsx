import Link from "next/link";
import type { User } from "@/shared/api/types";
import { useFmt } from "@/shared/lib/i18n";
import { daysBetween, today } from "@/shared/lib/utils";
import type { OverviewProject, OverviewTask } from "../types";
import { nameIn } from "../words";

/** The tasks that are being worked on now: each line opens its task. `by`: who is on it, else in which project it is. */
export function DoingList({ tasks, projects, people, by, empty }: { tasks: OverviewTask[]; projects: Map<number, OverviewProject>; people: Map<number, User>; by: "person" | "project"; empty: string }) {
  const f = useFmt();
  if (!tasks.length) return <p className="ov-none">{empty}</p>;
  return (
    <ul className="ov-log">
      {tasks.map((t) => {
        const project = projects.get(t.project_id);
        const who = [t.assignee_id, ...(t.helper_ids ?? [])].flatMap((id) => (id && people.get(id) ? [nameIn(people.get(id)!, f)] : []));
        const left = t.due ? daysBetween(today(), t.due) : null;
        return (
          <li key={t.id}>
            <Link href={`/tasks/${t.id}`} className="ov-row">
              <span className="ov-said">
                <b dir="auto">{t.title}</b>
                <bdi className="ov-in">{by === "person" ? who.join(f.tr("، ", ", ")) || f.tr("بلا مسؤول", "Nobody has it") : project ? nameIn(project, f) : ""}</bdi>
              </span>
              {left !== null && (
                <span className="ov-due" data-bad={left < 0 || undefined}>
                  {f.due(left)}
                </span>
              )}
            </Link>
          </li>
        );
      })}
    </ul>
  );
}
