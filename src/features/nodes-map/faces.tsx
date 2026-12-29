import type { User } from "@/shared/api/types";
import { roleName } from "@/shared/lib/site";
import { cn, initialOf } from "@/shared/lib/utils";
import { avatarClass } from "@/shared/ui";

export const nameOf = (u: Pick<User, "name"> & { name_en?: string }, lang: "ar" | "en") => (lang === "en" && u.name_en ? u.name_en : u.name);

/** A person's picture, or their name's first letter in this language, filling their node (`photo: true` on it). */
export function personFace(u: Pick<User, "id" | "name"> & { avatar_url?: string; name_en?: string }, lang: "ar" | "en" = "ar") {
  return (
    <span className={cn("nd-person", avatarClass(u.id))}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      {u.avatar_url ? <img src={u.avatar_url} alt="" draggable={false} loading="lazy" decoding="async" /> : initialOf(nameOf(u, lang))}
    </span>
  );
}

const ARABIC = /[\u0600-\u06ff]/;
/** What someone does, in a few words: their title, or the name of their job when the title is only in Arabic on the English site. */
export const jobOf = (u: User, lang: "ar" | "en") => (u.title && !(lang === "en" && ARABIC.test(u.title)) ? u.title : roleName(u, lang));
