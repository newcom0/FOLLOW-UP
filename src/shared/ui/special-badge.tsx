import type { User } from "@/shared/api/types";
import { useFmt } from "@/shared/lib/i18n";
import { isPictureBadge, isSpecial, SCORPIONS, SPECIAL_BADGES } from "@/shared/lib/special";
import { cn } from "@/shared/lib/utils";
import { Emoji } from "./emoji-text";

/** The badge they picked, or the first one (a gem). */
export const badgeOf = (person: Pick<User, "badge">) => (person.badge && (SPECIAL_BADGES as readonly string[]).includes(person.badge) ? person.badge : SPECIAL_BADGES[0]);

/**
 * One badge, at any size: an emoji, or the site's own picture for a coloured scorpion (public/badges). Its words (the
 * emoji, or "Ruby scorpion") are what is read out and copied.
 */
export function BadgeIcon({ badge, className }: { badge: string; className?: string }) {
  const { tr } = useFmt();
  if (!isPictureBadge(badge)) return <Emoji emoji={badge} className={className} />;
  const name = tr(SCORPIONS[badge].ar, SCORPIONS[badge].en);
  return (
    // eslint-disable-next-line @next/next/no-img-element -- a small static picture; next/image adds nothing here
    <img src={`/badges/${badge}.webp`} alt={name} title={name} draggable={false} className={cn("inline-block size-[1.25em] shrink-0 align-[-0.3em] select-text", className)} />
  );
}

/** What a badge is called, for buttons and screen readers: the emoji itself, or the scorpion's colour. */
export function useBadgeName() {
  const { tr } = useFmt();
  return (badge: string) => (isPictureBadge(badge) ? tr(SCORPIONS[badge].ar, SCORPIONS[badge].en) : badge);
}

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
      <BadgeIcon badge={badgeOf(person)} className="size-[1.15em] align-[-0.2em] drop-shadow-[0_1px_1px_rgba(0,0,0,0.18)]" />
    </span>
  );
}
