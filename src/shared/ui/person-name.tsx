import type { User } from "@/shared/api/types";
import { useFmt } from "@/shared/lib/i18n";
import { profileHref } from "@/shared/lib/people";
import { MaybeLink } from "./maybe-link";

/**
 * A person's name, everywhere on the site: it opens their profile (shared/lib/people.ts). A deleted account's name is
 * plain text. `cover`: the link covers the nearest `relative` box (a whole row).
 */
export function PersonName({
  person,
  cover,
  className,
  children,
}: {
  person: Pick<User, "id" | "name" | "name_en" | "deleted_at">;
  cover?: boolean;
  className?: string;
  children?: React.ReactNode;
}) {
  const { lang } = useFmt();
  return (
    <MaybeLink href={person.deleted_at ? undefined : profileHref(person.id)} cover={cover} className={className}>
      {children ?? (lang === "en" && person.name_en ? person.name_en : person.name)}
    </MaybeLink>
  );
}
