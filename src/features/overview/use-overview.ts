import { authApi } from "@/features/auth";
import { usePoll } from "@/shared/lib/poll";
import { useLoad } from "@/shared/lib/use-load";
import { overviewApi } from "./api";
import { firstDay } from "./rules";

/** Asked again this often while it is open; what is saved in this browser shows at once. */
const AGAIN_MS = 30_000;

/** The last seven days and everyone who has an account; `on`: the reader may see it. */
export function useOverview(on = true) {
  const load = useLoad(async () => {
    if (!on) return null;
    const [overview, users] = await Promise.all([overviewApi.since(firstDay()), authApi.users()]);
    return { ...overview, users: users.filter((u) => u.active && !u.deleted_at) };
  }, [on]);
  usePoll(load.reload, AGAIN_MS, on);
  return load;
}
export type OverviewData = NonNullable<ReturnType<typeof useOverview>["data"]>;
