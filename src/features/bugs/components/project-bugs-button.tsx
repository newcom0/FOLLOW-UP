import { Bug as BugIcon } from "lucide-react";
import type { Project } from "@/features/projects";
import { useFmt } from "@/shared/lib/i18n";
import { useUser } from "@/shared/lib/session";
import { useLoad } from "@/shared/lib/use-load";
import { ButtonLink } from "@/shared/ui";
import { bugsApi } from "../api";
import { useBugsOn } from "../hooks/use-bugs-on";
import { isOpen } from "../rules";

/**
 * The "Bugs" button on a project's board, next to Files: opens the project's bugs, with how many are still open
 * (Yasser, 14 December 2026: bugs live inside their project, not in the side rail).
 */
export function ProjectBugsButton({ project }: { project: Pick<Project, "id"> }) {
  const user = useUser();
  if (!useBugsOn(user)) return null;
  return <BugsButton projectId={project.id} />;
}

function BugsButton({ projectId }: { projectId: number }) {
  const { tr, num } = useFmt();
  const load = useLoad(() => bugsApi.bugs({ project_id: projectId }), [projectId]);
  const open = load.data?.filter(isOpen).length ?? 0;
  return (
    <ButtonLink href={`/projects/${projectId}/bugs`} variant="secondary" pill aria-label={open > 0 ? tr(`الأخطاء البرمجية: ${num(open)} مفتوحة`, `Bugs: ${open} open`) : undefined}>
      <BugIcon size={15} aria-hidden="true" />
      {/* On a phone only the icon (and the count) shows; screen readers still hear the name. */}
      <span className="sr-only sm:not-sr-only">{tr("الأخطاء", "Bugs")}</span>
      {open > 0 && <span className="num rounded-full bg-danger-soft px-1.5 text-xs font-semibold text-danger">{num(open)}</span>}
    </ButtonLink>
  );
}
