// A person's folders of projects (Yasser, 29 December 2026: "put folders here and in the dashboard, and I can put projects
// in them, and when creating a project they can choose a folder or create a new one"). A project may be in several
// folders (they made one for "all the projects", and it had emptied the others), or in none. The server has no folders yet (docs/backend.md section 33), so they are kept in this browser, for each person
// apart (shared/lib/kept.ts); the map, the projects page, the new project's form and the right-click menu all read them here.
import { keptFor } from "@/shared/lib/kept";

export interface ProjectFolder {
  id: number;
  name: string;
  /** The projects in it, by number. One that this person can no longer see stays, and is not counted. */
  projects: readonly number[];
}
type Folders = readonly ProjectFolder[];

export const FOLDER_NAME = 60;
/** In a choice: no folder. */
export const NO_FOLDER = 0;
const NONE: Folders = [];
const isId = (x: unknown): x is number => Number.isInteger(x) && (x as number) > 0;

/** What was saved, clean: every folder has a number and a name of its own, and a project once at most. */
export function parseFolders(raw: string | null): Folders {
  if (!raw) return NONE;
  try {
    const list: unknown = JSON.parse(raw);
    if (!Array.isArray(list)) return NONE;
    const ids = new Set<number>();
    const folders: ProjectFolder[] = [];
    for (const x of list as Partial<ProjectFolder>[]) {
      if (!x || !isId(x.id) || ids.has(x.id) || typeof x.name !== "string" || !x.name.trim()) continue;
      ids.add(x.id);
      folders.push({ id: x.id, name: x.name.trim().slice(0, FOLDER_NAME), projects: [...new Set(Array.isArray(x.projects) ? x.projects.filter(isId) : [])] });
    }
    return folders;
  } catch {
    return NONE;
  }
}

/** Another folder of theirs has this name already. */
export const nameTaken = (folders: Folders, name: string, but?: number) => folders.some((f) => f.id !== but && f.name.trim().toLowerCase() === name.trim().toLowerCase());

/** The project in exactly these folders. */
export const withProject = (folders: Folders, project: number, into: readonly number[]): Folders =>
  folders.map((f) => {
    const has = f.projects.includes(project), should = into.includes(f.id);
    if (has === should) return f;
    return { ...f, projects: should ? [...f.projects, project] : f.projects.filter((p) => p !== project) };
  });

/** A folder made new (no `id`) or changed, with exactly these projects. The other folders keep theirs. */
export function withFolder(folders: Folders, { id, name, projects }: { id?: number; name: string; projects: readonly number[] }): { folders: Folders; id: number } {
  const own: ProjectFolder = { id: id ?? Math.max(0, ...folders.map((f) => f.id)) + 1, name: name.trim(), projects };
  return { folders: id ? folders.map((f) => (f.id === id ? own : f)) : [...folders, own], id: own.id };
}

const kept = keptFor("p3.project-folders.", parseFolders);

/** The signed-in person's folders, in the order they were made. */
export const useFolders = kept.use;
/** The same, outside React. */
export const foldersNow = kept.now;
/** The folders a project is in. */
export const foldersOf = (folders: Folders, project: number) => folders.filter((f) => f.projects.includes(project));

/** In exactly these folders. */
export const setFolders = (project: number, into: readonly number[]) => kept.save(withProject(kept.now(), project, into));
/** In this folder too. */
export const putInFolder = (project: number, folder: number) => setFolders(project, [...foldersOf(kept.now(), project).map((f) => f.id), folder]);
/** Its number. */
export function saveFolder(folder: { id?: number; name: string; projects: readonly number[] }) {
  const next = withFolder(kept.now(), folder);
  kept.save(next.folders);
  return next.id;
}
/** Its projects stay, in no folder. */
export const removeFolder = (id: number) => kept.save(kept.now().filter((f) => f.id !== id));

/** The address of an open folder, in both designs. */
export const folderHref = (id: number) => `/?folder=${id}`;
