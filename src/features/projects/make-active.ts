import { ApiError } from "@/shared/api";
import { errorText } from "@/shared/ui";
import { projectsApi } from "./api";

/** Makes a project active that the server still keeps as "planned" (canMakeActive in ./rules.ts says who may). */
export const makeActive = (id: number) => projectsApi.updateProject(id, { state: "active" });

/** Why it could not be made active. The server may not know the system admin's right to this yet (docs/backend.md section 5). */
export const notActiveText = (e: unknown, tr: (ar: string, en: string) => string) =>
  e instanceof ApiError && e.status === 403
    ? tr("الخادم لا يسمح لك بتفعيل المشروع بعد. يفعّله الآن مسؤوله أو المدير التنفيذي من إعداداته.", "The server doesn't let you make it active yet. For now its leader or the CEO can, in its settings.")
    : errorText(e, tr);
