// A person's folders of projects (Yasser, 29 December 2026: "put folders here and in the dashboard, and I can put projects
// in them, and when creating a project they can choose a folder or create a new one"). A project may be in several
// folders (they made one for "all the projects", and it had emptied the others), or in none. The map, the projects page, the
// new project's form and the right-click menu all read them here.
// They belong to the account ("I need the folders and the highlights to transfer with my account everywhere I open it",
// 31 December 2026): the server keeps them (./kept-api.ts), and this browser has a copy for each person (shared/lib/kept.ts),
// so they are there at once and the right-click menu can ask for them. Before that day they were in the browser only: what
// is in it goes up to the account once (`join`).
import { ApiError } from "@/shared/api";
import { keptFor } from "@/shared/lib/kept";
import { getSessionUser } from "@/shared/lib/session";
import { projectsApi } from "./api";
import { keptApi, type FolderAnswer } from "./kept-api";
import { FOLDER_NAME } from "./kept-limits";

export interface ProjectFolder {
  id: number;
  name: string;
  /** The projects in it, by number. One that this person can no longer see stays, and is not counted. */
  projects: readonly number[];
}
type Folders = readonly ProjectFolder[];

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

const kept = keptFor("p3.project-folders.", parseFolders);

/** The signed-in person's folders, in the order they were made. */
export const useFolders = kept.use;
/** The same, outside React. */
export const foldersNow = kept.now;
/** The folders a project is in. */
export const foldersOf = (folders: Folders, project: number) => folders.filter((f) => f.projects.includes(project));

/* ── With the account. ── */

const read = (f: FolderAnswer): ProjectFolder => ({ id: f.id, name: f.name, projects: f.project_ids });
/** Goes up with every change made here: an answer that was asked for before it is old. */
let changes = 0;
const put = (folders: Folders) => {
  changes++;
  kept.save(folders);
};

const JOINED = "p3.folders-in-account.";
/** In a browser that refuses to store anything. */
const joined = new Set<number>();
function isJoined(user: number) {
  try {
    return joined.has(user) || localStorage.getItem(JOINED + user) !== null;
  } catch {
    return joined.has(user);
  }
}

/**
 * Once for each person and browser: the folders that were only in this browser go up to the account. One with a name that
 * the account has already gives it its projects. Answers the number each has there.
 */
async function join(user: number): Promise<Map<number, number>> {
  const here = kept.now(), moved = new Map<number, number>();
  let there = await keptApi.folders();
  if (here.length) {
    // The server refuses a folder with a project that this person can no longer see.
    const seen = new Set((await projectsApi.projects()).map((p) => p.id));
    for (const f of here) {
      const mine = f.projects.filter((id) => seen.has(id)), find = () => there.find((x) => x.name.trim().toLowerCase() === f.name.toLowerCase());
      let same = find();
      if (!same) {
        try {
          same = await keptApi.createFolder({ name: f.name, project_ids: mine });
          there = [...there, same];
        } catch (e) {
          // Another tab was quicker.
          there = await keptApi.folders();
          same = find();
          if (!same) throw e;
        }
      }
      const has = same.project_ids;
      if (mine.some((id) => !has.includes(id))) {
        const full = await keptApi.updateFolder(same.id, { project_ids: [...new Set([...has, ...mine])] });
        there = there.map((x) => (x.id === full.id ? full : x));
      }
      moved.set(f.id, same.id);
    }
  }
  // Signed out in the meantime: nothing of theirs is written down for someone else.
  if (getSessionUser()?.id !== user) return moved;
  put(there.map(read));
  try {
    localStorage.setItem(JOINED + user, "1");
  } catch {
    joined.add(user);
  }
  return moved;
}
let joining: Promise<Map<number, number>> | null = null;
const joinOnce = (user: number) => (joining ??= join(user).finally(() => (joining = null)));

/** Before a change: the folders are in the account, and these are the numbers they have there. */
async function inAccount(...ids: number[]) {
  const user = getSessionUser()?.id;
  if (user === undefined || isJoined(user)) return ids;
  const moved = await joinOnce(user);
  return ids.map((id) => moved.get(id) ?? id);
}

/** The account's folders, as they are now (./components/kept-with-account.tsx says when). */
export async function bringFolders() {
  const user = getSessionUser()?.id;
  if (user === undefined) return;
  if (!isJoined(user)) return void (await joinOnce(user));
  const before = changes, there = await keptApi.folders();
  if (before === changes && getSessionUser()?.id === user) kept.save(there.map(read));
}

/** In exactly these folders. It is there at once, and goes back when the server says no. */
export async function setFolders(project: number, into: readonly number[]) {
  const ids = await inAccount(...into), was = foldersOf(kept.now(), project).map((f) => f.id);
  put(withProject(kept.now(), project, ids));
  try {
    await keptApi.setFolders(project, ids);
  } catch (e) {
    put(withProject(kept.now(), project, was));
    throw e;
  }
}
/** In this folder too. */
export async function putInFolder(project: number, folder: number) {
  const [id] = await inAccount(folder);
  await setFolders(project, [...new Set([...foldersOf(kept.now(), project).map((f) => f.id), id!])]);
}
/** Makes one (no `id`) or changes one, with exactly these projects. Its number. */
export async function saveFolder({ id, name, projects }: { id?: number; name: string; projects: readonly number[] }) {
  const [own] = await inAccount(...(id ? [id] : [])), old = kept.now().find((f) => f.id === own);
  // Only the name: the ones in it that this person can't see now stay in it, on the server.
  const same = old && old.projects.length === projects.length && old.projects.every((p) => projects.includes(p));
  const inside = same ? {} : { project_ids: [...projects] };
  const made = read(own ? await keptApi.updateFolder(own, { name: name.trim(), ...inside }) : await keptApi.createFolder({ name: name.trim(), project_ids: [...projects] }));
  const now = kept.now();
  put(now.some((f) => f.id === made.id) ? now.map((f) => (f.id === made.id ? made : f)) : [...now, made]);
  return made.id;
}
/** Its projects stay, in no folder. */
export async function removeFolder(id: number) {
  const [own] = await inAccount(id);
  await keptApi.deleteFolder(own!).catch((e) => {
    // Deleted already, on another device.
    if (!(e instanceof ApiError && e.status === 404)) throw e;
  });
  put(kept.now().filter((f) => f.id !== own));
}

/** The address of an open folder, in both designs. */
export const folderHref = (id: number) => `/?folder=${id}`;
