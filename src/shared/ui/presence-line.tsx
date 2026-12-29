import Link from "next/link";
import { useFmt } from "@/shared/lib/i18n";
import { usePresenceOf } from "@/shared/lib/presence";
import { cn } from "@/shared/lib/utils";
import { Avatar } from "./avatar";
import { PRESENCE, PresenceShape } from "./presence-mark";

/** A person's status in words, and since when (offline: when they were last here). Nothing while it isn't known. */
export function PresenceLine({ id, className }: { id: number; className?: string }) {
  const { tr, ago } = useFmt();
  const p = usePresenceOf(id);
  if (!p) return null;
  const { ar, en } = PRESENCE[p.status];
  return (
    <span className={cn("inline-flex min-w-0 flex-wrap items-center gap-x-1.5 text-[13px]", className)}>
      <PresenceShape status={p.status} />
      <span className="font-medium">{tr(ar, en)}</span>
      {p.status === "offline" && p.since && <span className="text-muted">{tr(`آخر ظهور ${ago(p.since)}`, `last here ${ago(p.since)}`)}</span>}
    </span>
  );
}

/** What someone works on today, as they said it: their projects, each one a link. Nothing when they said nothing. */
export function TodayLine({ id, className }: { id: number; className?: string }) {
  const { tr, lang } = useFmt();
  const p = usePresenceOf(id);
  if (!p?.projects.length) return null;
  return (
    <p className={cn("text-[13px]", className)}>
      <span className="text-muted">{tr("يعمل اليوم على ", "Working today on ")}</span>
      {p.projects.map((x, i) => (
        <span key={x.id}>
          {i > 0 && tr("، ", ", ")}
          <Link href={`/projects/${x.id}`} className="font-medium underline-offset-4 hover:underline">
            <bdi>{lang === "en" && x.name_en ? x.name_en : x.name}</bdi>
          </Link>
        </span>
      ))}
    </p>
  );
}

type Person = { id: number; name: string; name_en?: string; avatar_url?: string };

/** Several people in a row, each with their status and name (who works on a project today: `useWorkingOn`). */
export function PeopleRow({ people }: { people: Person[] }) {
  const { lang } = useFmt();
  return (
    <ul className="flex flex-wrap gap-x-4 gap-y-2">
      {people.map((u) => (
        <li key={u.id} className="inline-flex items-center gap-2">
          <Avatar user={u} size="sm" presence />
          <bdi>{lang === "en" && u.name_en ? u.name_en : u.name}</bdi>
        </li>
      ))}
    </ul>
  );
}
