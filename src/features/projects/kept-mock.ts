// The demo backend for a person's folders and priorities: the same calls as ./kept-api.ts, with the server's rules
// (docs/backend.md section 33). Only the demo build loads it.
import { commit, getDb } from "@/mock/db";
import { currentUser, fail, invalid, projectFor, wait } from "@/mock/helpers";
import type { User } from "@/shared/api/types";
import { canSeeProject } from "@/shared/lib/access";
import { FOLDER_NAME, PRIORITIES } from "./kept-limits";
import type { FolderAnswer, KeptApi } from "./kept-api";

const sees = (user: User, id: number) => getDb().projects.some((p) => p.id === id && canSeeProject(user, p));
const mine = (user: User) => (getDb().project_folders ??= []).filter((f) => f.user_id === user.id);
const answer = (user: User, f: FolderAnswer): FolderAnswer => ({ id: f.id, name: f.name, project_ids: f.project_ids.filter((id) => sees(user, id)) });
const own = (user: User, id: number) => mine(user).find((f) => f.id === id) ?? fail(404, "NOT_FOUND", "المجلد غير موجود.", "The folder doesn't exist.");

function named(user: User, raw: unknown, but?: number) {
  const name = typeof raw === "string" ? raw.trim() : "";
  if (!name) invalid("name", "اكتب اسم المجلد.", "Enter the folder's name.");
  if (name.length > FOLDER_NAME) invalid("name", "الاسم أطول من المسموح.", "The name is too long.");
  if (mine(user).some((f) => f.id !== but && f.name.toLowerCase() === name.toLowerCase())) invalid("name", "لديك مجلد بهذا الاسم.", "You have a folder with this name.");
  return name;
}
function visible(user: User, ids: number[]) {
  if (ids.some((id) => !sees(user, id))) invalid("project_ids", "أحد المشاريع غير موجود.", "A project doesn't exist.");
  return [...new Set(ids)];
}

// All of it is the person's own bookkeeping: allowed in read-only mode and for the view-only employee.
export const keptMock: KeptApi = {
  async folders() {
    const user = currentUser();
    return wait(mine(user).map((f) => answer(user, f)));
  },
  async createFolder(input) {
    const user = currentUser(), name = named(user, input.name), project_ids = visible(user, input.project_ids), all = (getDb().project_folders ??= []);
    const made = { id: Math.max(0, ...all.map((f) => f.id)) + 1, user_id: user.id, name, project_ids };
    all.push(made);
    commit({ own: true });
    return wait(answer(user, made));
  },
  async updateFolder(id, patch) {
    const user = currentUser(), folder = own(user, id);
    const name = patch.name === undefined ? folder.name : named(user, patch.name, id);
    if (patch.project_ids) folder.project_ids = visible(user, patch.project_ids);
    folder.name = name;
    commit({ own: true });
    return wait(answer(user, folder));
  },
  async deleteFolder(id) {
    const db = getDb();
    own(currentUser(), id);
    db.project_folders = db.project_folders!.filter((f) => f.id !== id);
    commit({ own: true });
    return wait(undefined);
  },
  async setFolders(projectId, folderIds) {
    const user = currentUser(), folders = mine(user);
    projectFor(user, projectId);
    if (folderIds.some((id) => !folders.some((f) => f.id === id))) invalid("folder_ids", "المجلد غير موجود.", "The folder doesn't exist.");
    for (const f of folders) {
      const has = f.project_ids.includes(projectId), should = folderIds.includes(f.id);
      if (has !== should) f.project_ids = should ? [...f.project_ids, projectId] : f.project_ids.filter((id) => id !== projectId);
    }
    commit({ own: true });
    return wait(undefined);
  },

  async priorities() {
    const user = currentUser();
    return wait((getDb().priority_projects?.[user.id] ?? []).filter((id) => sees(user, id)));
  },
  async savePriorities(ids) {
    const user = currentUser();
    if (ids.length > PRIORITIES) invalid("project_ids", `الحد الأعلى ${PRIORITIES} مشروع.`, `At most ${PRIORITIES} projects.`);
    (getDb().priority_projects ??= {})[user.id] = [...new Set(ids)].filter((id) => sees(user, id));
    commit({ own: true });
    return wait(undefined);
  },
};
