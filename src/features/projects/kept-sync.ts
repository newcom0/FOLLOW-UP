// A person's priorities, the same wherever they sign in: this browser's list (shared/lib/marked-projects.ts) and the
// account's, kept equal (shared/lib/in-account.ts). The real server has no call for them yet (docs/backend.md section
// 33.1). The folders do the same in ./folders.ts.
import { inAccount } from "@/shared/lib/in-account";
import { keepMarks, marksNow, onFlip } from "@/shared/lib/marked-projects";
import { keptApi } from "./kept-api";

const priorities = inAccount<readonly number[]>({
  state: "p3.priorities-in-account.",
  here: marksNow,
  keep: (ids) => keepMarks([...ids]),
  ask: () => keptApi.priorities(),
  send: (ids) => keptApi.savePriorities([...ids]),
  join: (there, here) => [...new Set([...there, ...here])],
  same: (a, b) => a.length === b.length && a.every((id) => b.includes(id)),
});
export const bringPriorities = priorities.bring;

/** Listens to the stars: a moment after the last press the list goes to the account. */
export function sendPriorities() {
  const stop = onFlip(priorities.changed);
  return () => {
    stop();
    priorities.stop();
  };
}
