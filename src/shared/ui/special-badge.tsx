import type { User } from "@/shared/api/types";
import { useFmt } from "@/shared/lib/i18n";
import { isSpecial, SPECIAL_BADGES } from "@/shared/lib/special";
import { cn } from "@/shared/lib/utils";
import { Emoji } from "./emoji-text";

/** The badge they picked, or the first one (a gem). */
export const badgeOf = (person: Pick<User, "badge">) => (person.badge && (SPECIAL_BADGES as readonly string[]).includes(person.badge) ? person.badge : SPECIAL_BADGES[0]);

/**
 * A special member's badge next to their name (shared/lib/special.ts): the emoji they picked, as big as the text. Nothing
 * for anyone else. A screen reader says "special member".
 */
export function SpecialBadge({ person, className }: { person: Pick<User, "role" | "special_member" | "badge">; className?: string }) {
  const { tr } = useFmt();
  if (!isSpecial(person)) return null;
  const label = tr("عضو مميّز", "Special member");
  return (
    <span role="img" aria-label={label} title={label} className={cn("inline-flex shrink-0 items-center", className)}>
      <Emoji emoji={badgeOf(person)} className="size-[1.15em] align-[-0.2em] drop-shadow-[0_1px_1px_rgba(0,0,0,0.18)]" />
    </span>
  );
}
