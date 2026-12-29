import { CircleCheck, Folder, FolderPen, FolderPlus, Plus } from "lucide-react";
import { useState } from "react";
import { authApi } from "@/features/auth";
import { useFmt } from "@/shared/lib/i18n";
import { markedFirst, useMarkedProjects } from "@/shared/lib/marked-projects";
import { usePageTitle } from "@/shared/lib/page-title";
import { useUser } from "@/shared/lib/session";
import { useMay } from "@/shared/lib/site";
import { useLoad } from "@/shared/lib/use-load";
import { Button, Empty, ErrorBox, LoadingBlock, Skeleton, Choices, PageHead, type Choice, usePaged } from "@/shared/ui";
import { projectsApi } from "../api";
import { FolderTile } from "../components/folder-tile";
import { FolderWindow } from "../components/folder-windows";
import { NewProjectDialog } from "../components/new-project-dialog";
import { ProjectCard } from "../components/project-card";
import { foldersOf, useFolders } from "../folders";
import { canCreateProject } from "../rules";
import { useQueryParam } from "@/shared/lib/query-param";
import { PROJECT_STATE } from "../project-state";
import { fits, PROJECT_SHOWS, type ProjectShow as Show } from "../shows";
import type { ProjectSummary } from "../types";

/**
 * The projects this person may see (the server decides which), as cards. Above them, a choice by state and "needs a
 * decision" (late or blocked tasks), kept in the address so the dashboard's numbers open the list already chosen.
 * Under "All" the person's folders stand first, then the projects that are in none; an open folder (?folder=) is the same
 * page with only its projects.
 */
export function ProjectsPage() {
  const { tr, num } = useFmt();
  const [show, setShow] = useQueryParam<Show>("show", "", PROJECT_SHOWS);
  const completedView = show === "done";
  const folders = useFolders();
  const [folderId, setFolderId] = useQueryParam("folder", "", folders.map((f) => String(f.id)));
  const folder = show ? undefined : folders.find((f) => String(f.id) === folderId);
  const title = completedView ? tr("المشاريع المكتملة", "Completed projects") : (folder?.name ?? tr("المشاريع", "Projects"));
  usePageTitle(title);
  const user = useUser();
  // A custom role (advanced settings) may have "create a project" switched off.
  const may = useMay();
  const projects = useLoad(() => Promise.all([projectsApi.projects(), authApi.users()]));
  const [creating, setCreating] = useState(false);
  const [filing, setFiling] = useState<"new" | "edit" | null>(null);
  const marks = useMarkedProjects();
  const all = markedFirst(projects.data?.[0] ?? [], marks);
  const fitting = all.filter((p) => fits(p, show));
  const inFolder = (id: number) => fitting.filter((p) => folders.find((f) => f.id === id)?.projects.includes(p.id));
  // A choice ("paused") looks in every folder; "All" is the folders and what is in none.
  const shelved = !show && !folder && folders.length > 0;
  // The priorities stay on top, above the folders, also when they are in one.
  const above = shelved ? fitting.filter((p) => marks.includes(p.id)) : [];
  const shown = folder ? inFolder(folder.id) : shelved ? fitting.filter((p) => !marks.includes(p.id) && !foldersOf(folders, p.id).length) : fitting;
  const { items: shelf, pager: shelfPager, top: shelfTop } = usePaged(shelved ? folders : [], { label: tr("صفحات المجلدات", "Folder pages"), size: 8, param: "folders-page" });
  // Big cards: 12 a page (four rows of three on a wide screen). The counts above stay the whole list's.
  const { items, pager, top } = usePaged(shown, { label: tr("صفحات المشاريع", "Project pages"), size: 12, resetOn: show || folderId });
  const card = (p: ProjectSummary) => (
    <li key={p.id} className="flex">
      <ProjectCard project={p} pm={projects.data?.[1].find((u) => u.id === p.pm_id)} drag={shelved} />
    </li>
  );
  const choices: Choice<Show>[] = [
    { key: "" as Show, label: tr("الكل", "All") },
    ...(["active", "paused"] as const).map((k) => ({ key: k as Show, label: tr(PROJECT_STATE[k].ar, PROJECT_STATE[k].en) })),
    { key: "attention" as Show, label: tr("تحتاج إلى قرار", "Need a decision"), alert: true },
    // The completed projects' own place, apart from the running ones.
    { key: "done" as Show, label: tr("المشاريع المكتملة", "Completed projects"), icon: <CircleCheck size={14} aria-hidden="true" /> },
  ]
    .map((c) => ({ ...c, n: all.filter((p) => fits(p, c.key)).length }))
    .filter((c) => !c.key || c.n > 0 || show === c.key)
    .map(({ n, ...c }) => ({ ...c, count: num(n) }));

  return (
    <div className="page-col flex flex-col gap-5">
      <PageHead
        title={title}
        icon={completedView ? <CircleCheck size={24} aria-hidden="true" className="text-(--st-done-ink)" /> : folder && <Folder size={24} aria-hidden="true" />}
        back={completedView ? { label: tr("المشاريع", "Projects"), onClick: () => setShow("") } : folder ? { label: tr("المشاريع", "Projects"), onClick: () => setFolderId("") } : undefined}
        note={
          completedView
            ? tr("لا تظهر في القوائم الأخرى، وتبقى هنا بملفاتها وملاحظاتها.", "They don't show in the other lists; they stay here with their files and notes.")
            : folder
              ? tr("المشاريع التي وضعتها في هذا المجلد.", "The projects you put in this folder.")
              : tr("اضغط على أي مشروع لترى مهامه وتقدّمه.", "Press a project to see its tasks and its progress.")
        }
      >
        {!completedView && projects.data && (
          <Button pill variant="secondary" onClick={() => setFiling(folder ? "edit" : "new")}>
            {folder ? <FolderPen size={16} aria-hidden="true" /> : <FolderPlus size={16} aria-hidden="true" />}
            {folder ? tr("عدّل المجلد", "Edit the folder") : tr("مجلد جديد", "New folder")}
          </Button>
        )}
        {!completedView && canCreateProject(user) && may(user, "create_project") && projects.data && (
          <Button pill onClick={() => setCreating(true)}>
            <Plus size={16} aria-hidden="true" />
            {tr("مشروع جديد", "New project")}
          </Button>
        )}
      </PageHead>

      {projects.state.status === "loading" && (
        <LoadingBlock className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
          {[0, 1, 2].map((i) => (
            <Skeleton key={i} className="h-60 rounded-xl" />
          ))}
        </LoadingBlock>
      )}

      {projects.state.status === "error" && <ErrorBox error={projects.state.error} onRetry={projects.reload} />}

      {projects.data &&
        (projects.data[0].length === 0 ? (
          <Empty
            title={tr("لا توجد مشاريع بعد", "No projects yet")}
            body={tr("حين يضيفك مدير قسم إلى مشروع، يظهر هنا.", "When a department manager adds you to a project, it shows here.")}
          />
        ) : (
          <>
          {!folder && <Choices label={tr("عرض المشاريع", "Show projects")} items={choices} value={show} onChange={setShow} />}
          {above.length > 0 && <ul className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">{above.map(card)}</ul>}
          {shelf.length > 0 && (
            <ul ref={shelfTop as React.Ref<HTMLUListElement>} aria-label={tr("المجلدات", "Folders")} className="fd-list scroll-mt-24">
              {shelf.map((f, i) => (
                <li key={f.id} data-tone={i % 6} className="flex flex-col">
                  <FolderTile folder={f} projects={inFolder(f.id)} />
                </li>
              ))}
            </ul>
          )}
          {shelfPager}
          {shown.length === 0 &&
            (folder ? (
              <Empty title={tr("المجلد فارغ", "The folder is empty")} body={tr("اضغط «عدّل المجلد» واختر المشاريع التي فيه.", "Press “Edit the folder” and choose the projects in it.")} />
            ) : !show && folders.length ? null : completedView ? (
              <Empty title={tr("لا مشاريع مكتملة بعد", "No completed projects yet")} body={tr("حين يُنهى مشروع ينتقل إلى هنا.", "When a project is ended, it moves here.")} />
            ) : (
              <Empty title={tr("لا مشاريع هنا", "No projects here")} body={tr("اختر «الكل» لترى كل المشاريع.", "Choose \"All\" to see every project.")} />
            ))}
          <ul ref={top} className="grid scroll-mt-24 grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
            {items.map(card)}
          </ul>
          {pager}
          </>
        ))}
      {projects.data && <NewProjectDialog open={creating} onClose={() => setCreating(false)} user={user} people={projects.data[1]} folder={folder?.id} />}
      {filing && <FolderWindow folder={filing === "edit" ? folder : undefined} onClose={() => setFiling(null)} onRemoved={() => setFolderId("")} />}
    </div>
  );
}
