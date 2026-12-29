import { Flag } from "lucide-react";
import { useState } from "react";
import type { User } from "@/shared/api/types";
import { useFmt } from "@/shared/lib/i18n";
import { Button } from "@/shared/ui";
import { canEndProject } from "../rules";
import type { Project } from "../types";
import { EndProjectDialog } from "./end-project-dialog";

/**
 * "End the project": its state becomes "done", with an optional reason that goes in its history. For the CEO, the
 * monitoring officer (the client, 29 November 2026: "she can end the projects when she wants") and whoever runs it.
 * Shown only while the project hasn't ended. Asks first: the same people can open it again from its page (ReopenProjectButton).
 */
export function EndProjectButton({ project, user, onDone, full }: { project: Project; user: User; onDone: () => void; /** Its words always show, also where there is little room (a window of the Nodes map). */ full?: boolean }) {
  const { tr } = useFmt();
  const [open, setOpen] = useState(false);
  if (project.state === "done" || !canEndProject(user, project)) return null;
  return (
    <>
      <Button variant="secondary" pill onClick={() => setOpen(true)}>
        <Flag size={15} aria-hidden="true" />
        {/* On a phone only the icon shows; screen readers still hear the name. */}
        <span className={full ? undefined : "sr-only sm:not-sr-only"}>{tr("إنهاء المشروع", "End the project")}</span>
      </Button>
      <EndProjectDialog
        project={project}
        open={open}
        onClose={() => setOpen(false)}
        onDone={() => {
          setOpen(false);
          onDone();
        }}
      />
    </>
  );
}
