import type { User } from "@/shared/api/types";
import { cn, initialOf } from "@/shared/lib/utils";
import { avatarClass } from "@/shared/ui";

/** A person's picture, or their first letter, filling their node (`photo: true` on it). */
export function personFace(u: Pick<User, "id" | "name"> & { avatar_url?: string }) {
  return (
    <span className={cn("nd-person", avatarClass(u.id))}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      {u.avatar_url ? <img src={u.avatar_url} alt="" draggable={false} loading="lazy" decoding="async" /> : initialOf(u.name)}
    </span>
  );
}

export const nameOf = (u: Pick<User, "name"> & { name_en?: string }, lang: "ar" | "en") => (lang === "en" && u.name_en ? u.name_en : u.name);
