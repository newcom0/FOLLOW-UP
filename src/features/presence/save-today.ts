import type { Project } from "@/features/projects";
import { ApiError } from "@/shared/api/errors";

type Chosen = Pick<Project, "id" | "state" | "still_planned">;
/** Active for the server too (it may still keep one as "planned"). */
const isActive = (p: Chosen) => p.state === "active" && !p.still_planned;

/**
 * Saves what a person works on today. The server may take only projects that it keeps as "active" and then refuses the
 * whole list for one that is not ("Choose only open projects you belong to": Yasser, 29 December 2026). Then the active
 * ones are saved, and `refused` says which were not, so the window can name them. Nothing is saved when none of them is
 * active: an empty list would say "none of my projects".
 */
export async function saveToday<P extends Chosen, Now>(chosen: P[], send: (ids: number[]) => Promise<Now>): Promise<{ now?: Now; refused: P[] }> {
  const ids = (list: P[]) => list.map((p) => p.id);
  try {
    return { now: await send(ids(chosen)), refused: [] };
  } catch (e) {
    const refused = chosen.filter((p) => !isActive(p)), rest = chosen.filter(isActive);
    if (!(e instanceof ApiError) || e.status !== 422 || !refused.length) throw e;
    return rest.length ? { now: await send(ids(rest)), refused } : { refused };
  }
}
