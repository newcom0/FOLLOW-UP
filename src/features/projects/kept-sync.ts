// A person's priorities, the same wherever they sign in: this browser's list (shared/lib/marked-projects.ts) and the
// account's, kept equal. The real server has no call for them yet (docs/backend.md section 33.1): it answers 404, they stay
// in the browser as before, and the first visit after it is there sends them up. The folders do the same in ./folders.ts.
import { ApiError } from "@/shared/api";
import { keepMarks, marksNow, onFlip } from "@/shared/lib/marked-projects";
import { getSessionUser } from "@/shared/lib/session";
import { keptApi } from "./kept-api";

const STATE = "p3.priorities-in-account.";
/** null: never sent from this browser. "late": something here is not in the account yet. "same": what the account says counts. */
type State = "late" | "same" | null;
const kept = new Map<number, State>();
function stateOf(user: number): State {
  try {
    const v = localStorage.getItem(STATE + user);
    return v === "late" || v === "same" ? v : null;
  } catch {
    return kept.get(user) ?? null;
  }
}
function say(user: number, state: "late" | "same") {
  kept.set(user, state);
  try {
    localStorage.setItem(STATE + user, state);
  } catch {}
}

/** The server has no such call: not asked again until the page is opened anew. */
let nowhere = false;
/** Goes up with every star that is pressed. */
let flips = 0;
const equal = (a: readonly number[], b: readonly number[]) => a.length === b.length && a.every((id) => b.includes(id));

/** Makes both equal: the account's list comes here, what is only here goes there. */
export async function bringPriorities() {
  const user = getSessionUser()?.id;
  if (user === undefined || nowhere) return;
  const before = flips, state = stateOf(user);
  let there: number[];
  try {
    there = await keptApi.priorities();
  } catch (e) {
    if (e instanceof ApiError && e.status === 404) nowhere = true;
    throw e;
  }
  // Signed out, or a star was pressed while it was asked: that one sends the list itself.
  if (getSessionUser()?.id !== user || before !== flips) return;
  const here = marksNow(), all = state === "same" ? there : state === "late" ? here : [...new Set([...there, ...here])];
  if (!equal(all, there)) await keptApi.savePriorities([...all]);
  if (getSessionUser()?.id !== user || before !== flips) return;
  if (!equal(all, here)) keepMarks(all);
  say(user, "same");
}

let wait: ReturnType<typeof setTimeout> | undefined;
/** Listens to the stars: a moment after the last press the list goes to the account. */
export function sendPriorities() {
  const stop = onFlip(() => {
    const user = getSessionUser()?.id;
    flips++;
    if (user === undefined || nowhere) return;
    // From now on this browser's list is the newer one. (Never sent before: both together, once.)
    if (stateOf(user)) say(user, "late");
    clearTimeout(wait);
    // Not reached: it stays "late" and goes with the next visit.
    wait = setTimeout(() => void bringPriorities().catch(() => {}), 400);
  });
  return () => {
    stop();
    clearTimeout(wait);
  };
}
