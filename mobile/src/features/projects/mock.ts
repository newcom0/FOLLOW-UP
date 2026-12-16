// The demo backend for projects (demo builds only, see ./api.ts). Who sees which project is the web's own rule
// (canSeeProject), the same one the real server follows.
import { canSeeProject } from "@/shared/lib/access";
import { currentUser, db, fail, wait } from "~/mock/helpers";
import type { ProjectsApi } from "./api";

export const projectsMock: ProjectsApi = {
  async projects() {
    const me = currentUser();
    return wait(db.projects.filter((p) => canSeeProject(me, p)));
  },
  async project(id) {
    const me = currentUser();
    const p = db.projects.find((x) => x.id === id);
    if (!p) return fail(404, "NOT_FOUND", "المشروع غير موجود.", "The project doesn't exist.");
    if (!canSeeProject(me, p)) return fail(403, "FORBIDDEN", "لا تملك صلاحية لهذا المشروع.", "You don't have access to this project.");
    return wait(p);
  },
  async users() {
    currentUser();
    return wait(db.users);
  },
};
