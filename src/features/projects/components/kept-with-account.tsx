import { useCallback, useEffect, useRef } from "react";
import { usePoll } from "@/shared/lib/poll";
import { useSession } from "@/shared/lib/session";
import { bringFolders } from "../folders";
import { bringPriorities, sendPriorities } from "../kept-sync";

/** Not again so soon: coming back to a window says so twice. */
const SOON = 10_000;

/**
 * The person's folders and priorities as the account has them: when the site opens, when somebody comes back to it, and
 * every few minutes, so what was changed on another device is here too. Mounted once (app/(signed-in)/background.tsx).
 */
export function KeptWithAccount() {
  const user = useSession()?.user.id;
  const last = useRef(0);
  const bring = useCallback(() => {
    if (Date.now() - last.current < SOON) return;
    last.current = Date.now();
    // No net, or not on the server: this browser's own copy stays as it is.
    void bringFolders().catch(() => {});
    void bringPriorities().catch(() => {});
  }, []);
  useEffect(() => {
    if (!user) return;
    last.current = 0;
    bring();
    return sendPriorities();
  }, [user, bring]);
  usePoll(bring, 5 * 60_000, !!user);
  return null;
}
