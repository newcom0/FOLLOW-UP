import type { User } from "@/shared/api/types";
import { menuOf } from "@/shared/lib/access";
import { hiddenNavKeys, useSiteLive } from "@/shared/lib/site";

/**
 * Does this person see the bugs at all? Their job must have them (not the system admin), the CEO must not have switched
 * the feature off, and their custom role must keep the page. Bugs are no longer in the side rail (Yasser, 14 December
 * 2026), but these same switches still decide the Bugs places inside projects and tasks.
 */
export function useBugsOn(user: User) {
  const live = useSiteLive();
  return menuOf(user).some((n) => n.key === "bugs") && !hiddenNavKeys(live, user).includes("bugs");
}
