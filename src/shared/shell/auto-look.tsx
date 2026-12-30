import { useEffect } from "react";
import { flushSync } from "react-dom";
import { type AutoLook as Plan, autoNow, holds, onAuto, planned, saveAuto, turned } from "@/shared/lib/auto-look";
import { isStill, lookNow, savedElsewhere, setLook, takeSaved } from "@/shared/lib/look";
import { useSession } from "@/shared/lib/session";
import { isSpecial, memberHere } from "@/shared/lib/special";
import { calm, watchHands } from "./calm";

/** The longest sleep between two looks at the clock (ms): a computer that slept wakes up late. */
const LONGEST = 30_000;

/** The old look fades into the new one, where the browser can and movement is wanted. */
function softly(change: () => void) {
  const root = document.documentElement;
  if (document.hidden || !document.startViewTransition || isStill() || matchMedia("(prefers-reduced-motion: reduce)").matches) return change();
  root.dataset.turning = "";
  document.startViewTransition(() => flushSync(change)).finished.finally(() => delete root.dataset.turning);
}

/** The next one now, whatever the time. */
export function turnNow(member: boolean, plan: Plan = autoNow()) {
  const { look, auto } = turned(plan, lookNow(), member);
  softly(() => setLook(look, true));
  saveAuto(auto);
}

/**
 * Changes the themes by themselves (shared/lib/auto-look.ts), once in the whole site (app/providers.tsx). When the time
 * comes it waits for a calm moment (./calm.ts). It also puts on what another tab has put on, so that all tabs look the same.
 */
export function AutoLook() {
  const user = useSession()?.user;
  const member = user ? isSpecial(user) : null;
  useEffect(() => {
    const may = member ?? memberHere();
    let timer: ReturnType<typeof setTimeout> | undefined;
    const look = () => {
      clearTimeout(timer);
      const auto = autoNow(), now = Date.now();
      if (auto.mode !== "off" && !holds(auto, lookNow(), may)) {
        const plan = planned(auto, lookNow(), may, now);
        // Saving calls this again.
        if (plan.next || auto.next) return saveAuto(plan);
      }
      const wait = savedElsewhere() ? 0 : auto.mode !== "off" && auto.next ? auto.at - now : Infinity;
      if (wait === Infinity) return;
      if (wait > 0) timer = setTimeout(look, Math.min(wait, LONGEST));
      else if (!calm()) timer = setTimeout(look, 1_000);
      else if (savedElsewhere()) {
        softly(takeSaved);
        look();
      } else turnNow(may);
    };
    watchHands();
    look();
    const stop = onAuto(look);
    // Any other thing that is stored: the look itself, saved by another tab.
    window.addEventListener("storage", look);
    document.addEventListener("visibilitychange", look);
    return () => {
      clearTimeout(timer);
      stop();
      window.removeEventListener("storage", look);
      document.removeEventListener("visibilitychange", look);
    };
  }, [member]);
  return null;
}
