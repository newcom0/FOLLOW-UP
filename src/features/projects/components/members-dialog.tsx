import type { User } from "@/shared/api/types";
import { useFmt } from "@/shared/lib/i18n";
import { Dialog } from "@/shared/ui";
import type { Project } from "../types";
import { MembersTab } from "./settings/members-tab";

/** Who works on the project, in a small window: the same list to tick as in its settings. Closes once saved. */
export function MembersDialog({ project, people, onClose }: { project: Project; people: User[]; onClose: () => void }) {
  const { tr } = useFmt();
  return (
    <Dialog open onClose={onClose} title={tr("من يعمل في المشروع؟", "Who works on the project?")} className="max-w-md">
      <MembersTab key={JSON.stringify(project.member_ids)} project={project} people={people} onSaved={onClose} />
    </Dialog>
  );
}
