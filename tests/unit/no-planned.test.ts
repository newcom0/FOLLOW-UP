import { afterEach, describe, expect, it, vi } from "vitest";
import { overviewHttp } from "@/features/overview/api";
import { projectsHttp } from "@/features/projects/api";
import { fromServer } from "@/features/projects/from-server";
import { PROJECT_STATE } from "@/features/projects/project-state";
import { reportsHttp } from "@/features/reports/api";
import { http } from "@/shared/api";

const planned = { id: 1, state: "planned" }, active = { id: 2, state: "active" };
const answer = (data: unknown) => ({ data }) as never;
afterEach(() => vi.restoreAllMocks());

describe("no project is «planned»", () => {
  it("is not one of the states, and the server's old ones are read as active", () => {
    expect(Object.keys(PROJECT_STATE)).toEqual(["active", "paused", "done"]);
    expect(fromServer(planned as never)).toEqual({ id: 1, state: "active", still_planned: true });
    expect(fromServer({ id: 3, state: "paused" as const })).toEqual({ id: 3, state: "paused" });
  });

  it("in every call that brings projects", async () => {
    const get = vi.spyOn(http, "get");
    get.mockResolvedValueOnce(answer([planned, active]));
    expect((await projectsHttp.projects()).map((p) => p.state)).toEqual(["active", "active"]);
    get.mockResolvedValueOnce(answer(planned));
    expect((await projectsHttp.project(1)).state).toBe("active");
    get.mockResolvedValueOnce(answer({ projects: [planned] }));
    expect((await reportsHttp.overview()).projects[0].state).toBe("active");
    get.mockResolvedValueOnce(answer({ happenings: [], projects: [planned] }));
    expect((await overviewHttp.since("2026-12-29")).projects[0].state).toBe("active");
  });

  it("makes a new one active on the server when it was made «planned», and keeps it if that is refused", async () => {
    vi.spyOn(http, "post").mockResolvedValue(answer(planned));
    const patch = vi.spyOn(http, "patch").mockResolvedValueOnce(answer({ id: 1, state: "active" }));
    expect(await projectsHttp.createProject({} as never)).toEqual({ id: 1, state: "active" });
    expect(patch).toHaveBeenCalledWith("/projects/1", { state: "active" });
    patch.mockRejectedValueOnce(new Error("403"));
    expect((await projectsHttp.createProject({} as never)).state).toBe("active");
  });
});
