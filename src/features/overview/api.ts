// The overview: what happened on the site since a day, and what is being worked on. Pages call `overviewApi`; the .env
// switch decides if it is the real server or the demo backend (./mock.ts). Contract: docs/backend.md section 31.
import { projectFromServer } from "@/features/projects";
import { http, lazyApi } from "@/shared/api";
import type { Overview } from "./types";
import { hasWords } from "./words";

export interface OverviewApi {
  /** Since the start of this day ("2026-12-21"), the newest first. */
  since(day: string): Promise<Overview>;
}

export const overviewHttp: OverviewApi = {
  since: (day) => http.get<Overview>("/overview", { params: { from: day } }).then((r) => ({ ...r.data, happenings: r.data.happenings.filter(hasWords), projects: r.data.projects.map(projectFromServer) })),
};

// Written out in full on purpose (see shared/api/demo.ts): the real build drops the demo backend.
export const overviewApi: OverviewApi = process.env.NEXT_PUBLIC_USE_MOCK === "true" ? lazyApi(() => import("./mock").then((m) => m.overviewMock)) : overviewHttp;
