import Link from "next/link";
import { useState } from "react";
import { arN, enN, W } from "@/shared/lib/count-words";
import { useFmt } from "@/shared/lib/i18n";
import { cn } from "@/shared/lib/utils";
import { errorText, useToast } from "@/shared/ui";
import { folderHref, putInFolder, type ProjectFolder } from "../folders";
import type { ProjectSummary } from "../types";

/** What a card that is pulled carries: its project's number. */
export const DRAGGED = "application/x-p3-project";
const RINGS = 6;

/**
 * A folder on the projects page: its name, how many projects it has, and each one as a small ring filled as far as its
 * work is done. A press opens it; a project's card let go on it goes in.
 */
export function FolderTile({ folder, projects }: { folder: ProjectFolder; /** The ones in it that the page shows. */ projects: ProjectSummary[] }) {
  const { tr } = useFmt();
  const toast = useToast();
  const [over, setOver] = useState(false);
  const late = projects.filter((p) => p.tasks_late + p.tasks_blocked > 0).length;
  const n = projects.length;
  const rest = n > RINGS ? n - RINGS + 1 : 0;

  return (
    <Link
      href={folderHref(folder.id)}
      className={cn("fd-tile", over && "is-over")}
      draggable={false}
      onDragOver={(e) => {
        if (!e.dataTransfer.types.includes(DRAGGED)) return;
        e.preventDefault();
        e.dataTransfer.dropEffect = "move";
        setOver(true);
      }}
      onDragLeave={() => setOver(false)}
      onDrop={(e) => {
        const id = Number(e.dataTransfer.getData(DRAGGED));
        setOver(false);
        if (!id) return;
        e.preventDefault();
        putInFolder(id, folder.id).then(
          () => toast(tr(`صار المشروع في مجلد «${folder.name}».`, `The project is in the folder “${folder.name}” now.`)),
          (e) => toast(errorText(e, tr), "danger"),
        );
      }}
    >
      <span className="fd-name">
        <bdi>{folder.name}</bdi>
      </span>
      <span className="fd-count">
        {n ? tr(arN(n, W.project), enN(n, W.project)) : tr("فارغ", "Empty")}
        {late > 0 && <span className="fd-late">{tr(`يحتاج إلى قرار: ${late}`, `Need a decision: ${late}`)}</span>}
      </span>
      <span aria-hidden="true" className="fd-rings">
        {projects.slice(0, rest ? RINGS - 1 : RINGS).map((p) => (
          <Ring key={p.id} ratio={p.tasks_total ? p.tasks_done / p.tasks_total : 0} late={p.tasks_late + p.tasks_blocked > 0} />
        ))}
        {rest > 0 && <span className="fd-rest">+{rest}</span>}
      </span>
    </Link>
  );
}

function Ring({ ratio, late }: { ratio: number; late: boolean }) {
  return (
    <svg viewBox="0 0 24 24" className="fd-ring" data-late={late || undefined}>
      <circle cx="12" cy="12" r="9.5" />
      <circle cx="12" cy="12" r="9.5" pathLength="1" strokeDasharray={`${ratio} 1`} />
    </svg>
  );
}
