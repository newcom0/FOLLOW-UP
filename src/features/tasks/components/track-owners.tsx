import type { User } from "@/shared/api/types";
import { useFmt } from "@/shared/lib/i18n";
import { Avatar } from "@/shared/ui";

/** Who answers for a track, one person or two, with their pictures and names (its card, its side panel). */
export function TrackOwners({ owners }: { owners: User[] }) {
  const { tr, lang } = useFmt();
  if (!owners.length) return null;
  return (
    <span className="ep-card-owner">
      <span className="ep-card-faces">
        {owners.map((u) => (
          <Avatar key={u.id} user={u} size="sm" />
        ))}
      </span>
      <span>
        <small>{owners[1] ? tr("المسؤولان", "Owners") : tr("المسؤول", "Owner")}</small>
        {owners.map((u) => (lang === "en" && u.name_en ? u.name_en : u.name)).join(tr(" و", " and "))}
      </span>
    </span>
  );
}
