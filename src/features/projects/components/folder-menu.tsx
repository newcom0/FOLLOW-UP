import { FolderInput, FolderPen } from "lucide-react";
import { useEffect, useState } from "react";
import { useFmt } from "@/shared/lib/i18n";
import { addMenuItems, type MenuItem } from "@/shared/lib/menu-items";
import { folderOf, foldersNow, type ProjectFolder } from "../folders";
import { seenProject } from "../seen";
import { FolderWindow, ProjectFolderWindow } from "./folder-windows";

type Open = { what: "folder"; folder: ProjectFolder } | { what: "project"; project: NonNullable<ReturnType<typeof seenProject>> };

/** What the site's right-click menu does with a project (put it in a folder) and with a folder (its name and its projects). Mounted once, with the menu. */
export function FolderMenu() {
  const { tr } = useFmt();
  const [open, setOpen] = useState<Open | null>(null);

  useEffect(
    () =>
      addMenuItems(({ at, project: id }) => {
        const items: MenuItem[] = [];
        const project = id ? seenProject(id) : undefined;
        // A completed one has its own place.
        if (project && project.state !== "done")
          items.push({ key: "project-folder", label: folderOf(foldersNow(), project.id) ? tr("غيّر مجلد المشروع", "Change the project's folder") : tr("ضع المشروع في مجلد", "Put the project in a folder"), icon: FolderInput, run: () => setOpen({ what: "project", project }) });
        const asked = !project && at?.pathname === "/" ? Number(at.searchParams.get("folder")) : 0;
        const folder = asked ? foldersNow().find((f) => f.id === asked) : undefined;
        if (folder) items.push({ key: "folder", label: tr("عدّل المجلد", "Edit the folder"), icon: FolderPen, run: () => setOpen({ what: "folder", folder }) });
        return items;
      }),
    [tr],
  );

  if (!open) return null;
  const close = () => setOpen(null);
  return open.what === "folder" ? <FolderWindow folder={open.folder} onClose={close} /> : <ProjectFolderWindow project={open.project} onClose={close} />;
}
