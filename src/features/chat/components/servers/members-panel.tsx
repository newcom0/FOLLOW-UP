import { Crown } from "lucide-react";
import type { User } from "@/shared/api/types";
import { useFmt } from "@/shared/lib/i18n";
import { Avatar, PersonName } from "@/shared/ui";

/**
 * The people of the open channel, on the side like Discord's member list: the server's owner first, then everyone else
 * by name. Each name opens the person's card.
 */
export function MembersPanel({ ids, ownerId, people }: { ids: number[]; ownerId: number; people: Map<number, User> }) {
  const { tr, lang } = useFmt();
  const nameOf = (u: User) => (lang === "en" && u.name_en ? u.name_en : u.name);
  const users = ids.flatMap((id) => people.get(id) ?? []);
  const owner = users.filter((u) => u.id === ownerId);
  const rest = users.filter((u) => u.id !== ownerId).sort((a, b) => nameOf(a).localeCompare(nameOf(b), lang));
  const group = (title: string, list: User[]) =>
    list.length > 0 && (
      <section className="mb-4">
        <h3 className="mb-1 px-2 text-[11px] font-bold tracking-wide text-muted uppercase">
          {title} — {list.length}
        </h3>
        <ul className="flex flex-col gap-0.5">
          {list.map((u) => (
            <li key={u.id} className="relative flex items-center gap-2.5 rounded-md px-2 py-1.5 hover:bg-chip/60">
              <Avatar user={u} size="md" />
              <span className="min-w-0 flex-1 truncate text-sm font-medium">
                <PersonName person={u} cover />
              </span>
              {u.id === ownerId && <Crown size={14} aria-label={tr("صاحب الخادم", "Server owner")} className="shrink-0 text-[#c99a06]" />}
            </li>
          ))}
        </ul>
      </section>
    );
  return (
    <aside aria-label={tr("أعضاء القناة", "Channel members")} className="hidden w-60 shrink-0 overflow-y-auto border-s border-line bg-card-2 px-2 py-4 lg:block">
      {group(tr("صاحب الخادم", "Owner"), owner)}
      {group(tr("الأعضاء", "Members"), rest)}
    </aside>
  );
}
