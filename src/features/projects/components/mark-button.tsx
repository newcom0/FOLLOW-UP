import { Star } from "lucide-react";
import { useFmt } from "@/shared/lib/i18n";
import { flipMark, useMarkedProjects } from "@/shared/lib/marked-projects";
import { cn } from "@/shared/lib/utils";
import type { Project } from "../types";

/**
 * Makes a project a priority for the person who presses it, and only for them (shared/lib/marked-projects.ts): the star on
 * a project's card and beside its name (`small`: the word comes once it is one), or a button with its word. The star of
 * the map's circles is the map's own.
 */
export function MarkButton({ project, small }: { project: Pick<Project, "id" | "name" | "name_en">; /** Only the star, until it is a priority. */ small?: boolean }) {
  const { tr, lang } = useFmt();
  const on = useMarkedProjects().includes(project.id);
  const name = lang === "en" && project.name_en ? project.name_en : project.name;
  return (
    <button
      type="button"
      onClick={() => flipMark(project.id)}
      aria-pressed={on}
      aria-label={tr(`أولوية: ${name}`, `Priority: ${name}`)}
      title={on ? tr("أزل الأولوية", "Remove the priority") : tr("اجعله أولوية", "Make it a priority")}
      className={cn("mark-star", small ? "is-small" : "h-9 shrink-0 gap-2 rounded-full px-3.5 text-[13px] font-medium")}
    >
      <Star size={small ? (on ? 12 : 16) : 15} aria-hidden="true" />
      {(!small || on) && tr("أولوية", "Priority")}
    </button>
  );
}

/** The star before a project's name in a list, when it is a priority of the person who looks. */
export function PrioritySign({ id }: { id: number }) {
  const { tr } = useFmt();
  if (!useMarkedProjects().includes(id)) return null;
  return (
    <span className="pr-sign" title={tr("أولوية", "Priority")}>
      <Star size={11} aria-hidden="true" />
      <span className="sr-only">{tr("أولوية: ", "Priority: ")}</span>
    </span>
  );
}
