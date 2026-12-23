import { ApiError } from "@/shared/api/errors";

/** "Not allowed" and "this server doesn't have it" mean that there is nothing to show. Anything else is a failure. */
const isNothing = (e: unknown) => e instanceof ApiError && (e.status === 403 || e.status === 404);

/** For what the node is about: nothing when there is none for this person; a failure goes on, and the map says so. */
export const orNothing = <T, N>(asked: Promise<T>, nothing: N): Promise<T | N> =>
  asked.catch((e) => {
    if (isNothing(e)) return nothing;
    throw e;
  });

/** For something beside it: the rest still opens, and `failed` lets its node say that it could not be loaded. */
export const orFailed = <T, N>(asked: Promise<T>, nothing: N): Promise<{ data: T | N; failed: boolean }> =>
  asked.then(
    (data) => ({ data, failed: false }),
    (e) => ({ data: nothing, failed: !isNothing(e) }),
  );
