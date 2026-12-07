import type { User } from "@/shared/api/types";
import { useFmt } from "@/shared/lib/i18n";
import { cn } from "@/shared/lib/utils";
import { Avatar } from "@/shared/ui";

/**
 * A task's participants as small overlapping faces next to the main person (on cards, the timeline and the backlog),
 * up to `max`, then "+N". One label names them all, for screen readers and on hover.
 */
export function HelperFaces({ people, max = 3, className = "size-5 text-[10px]" }: { people: User[]; max?: number; className?: string }) {
  const { tr, lang } = useFmt();
  if (!people.length) return null;
  const names = people.map((u) => (lang === "en" && u.name_en ? u.name_en : u.name)).join(tr("، ", ", "));
  const label = tr(`ومعه: ${names}`, `With: ${names}`);
  const shown = people.slice(0, max);
  const more = people.length - shown.length;
  return (
    <span role="img" aria-label={label} title={label} className="flex shrink-0 items-center">
      {shown.map((u) => (
        <span key={u.id} aria-hidden="true" className="-ms-1.5 rounded-full ring-2 ring-card first:ms-0">
          <Avatar user={u} size="sm" className={className} />
        </span>
      ))}
      {more > 0 && (
        <span aria-hidden="true" className={cn("-ms-1.5 inline-flex items-center justify-center rounded-full bg-chip font-semibold text-muted ring-2 ring-card", className)}>
          +{more}
        </span>
      )}
    </span>
  );
}
