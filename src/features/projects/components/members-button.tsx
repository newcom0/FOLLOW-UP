import { UserPlus } from "lucide-react";
import { useState } from "react";
import type { User } from "@/shared/api/types";
import { useFmt } from "@/shared/lib/i18n";
import { Button } from "@/shared/ui";
import { canChangeMembers, canManageProject } from "../rules";
import type { Project } from "../types";
import { MembersDialog } from "./members-dialog";

/**
 * "Add people": who works on the project, for the monitoring officer on any project (Yasser, 31 December 2026: "make the
 * monitor see a button to add people to a project even if the monitor wasn't its leader"). The same list to tick as in
 * the settings; sends only { member_ids }. Its leader and the CEO have it in the project's settings, so they don't see this.
 */
export function MembersButton({ project, user, users }: { project: Project; user: User; users: User[] }) {
  const { tr } = useFmt();
  const [open, setOpen] = useState(false);
  if (project.state === "done" || !canChangeMembers(user, project) || canManageProject(user, project)) return null;

  return (
    <>
      <Button variant="secondary" pill onClick={() => setOpen(true)}>
        <UserPlus size={15} aria-hidden="true" />
        {tr("أضف أشخاصاً", "Add people")}
      </Button>
      {open && <MembersDialog project={project} people={users} onClose={() => setOpen(false)} />}
    </>
  );
}
