import { Crown } from "lucide-react";
import { useEffect, useRef } from "react";
import type { User } from "@/shared/api/types";
import { useFmt } from "@/shared/lib/i18n";
import { Avatar, PersonName, SpecialBadge, usePaged } from "@/shared/ui";
import { usePersonCard } from "../person-card";
import { memberColor } from "../../rules";
import type { Server } from "../../types";

/**
 * The people of the open channel, on the side like Discord's member list: grouped by their top role (in the server's
 * order), each name in its role's colour, then the people with no role. The owner has a crown. Each name opens the
 * person's card. In pages of 20: the whole list (in its group order) is paged first, then the page's people are grouped,
 * so a group can run over two pages; each heading keeps its group's full count. `className`: where it is not at the side.
 */
export function MembersPanel({ ids, server, people, className }: { ids: number[]; server: Server; people: Map<number, User>; className?: string }) {
  const { tr, lang } = useFmt();
  const card = usePersonCard();
  const nameOf = (u: User) => (lang === "en" && u.name_en ? u.name_en : u.name);
  const users = ids.flatMap((id) => people.get(id) ?? []).sort((a, b) => nameOf(a).localeCompare(nameOf(b), lang));
  const topRole = (id: number) => server.roles.find((r) => server.member_roles[id]?.includes(r.id));
  const groups = [
    ...server.roles.map((r) => ({ key: `r-${r.id}`, title: r.name, list: users.filter((u) => topRole(u.id)?.id === r.id) })),
    { key: "rest", title: tr("الأعضاء", "Members"), list: users.filter((u) => !topRole(u.id)) },
  ].filter((g) => g.list.length > 0);
  // A side panel of the chat: its page stays out of the address.
  const { items, page, pager, top } = usePaged(groups.flatMap((g) => g.list), { label: tr("صفحات الأعضاء", "Member pages"), param: null, size: 20 });
  const onPage = new Set(items.map((u) => u.id));
  // The panel scrolls on its own (the hook's "back to the top" moves the window only): a new page starts at its top.
  const panel = useRef<HTMLElement | null>(null);
  useEffect(() => {
    panel.current?.scrollTo({ top: 0 });
  }, [page]);

  return (
    <aside
      ref={(el) => {
        top(el);
        panel.current = el;
      }}
      aria-label={tr("أعضاء القناة", "Channel members")}
      className={className ?? "relative hidden w-60 shrink-0 overflow-y-auto border-s border-line bg-card-2 px-2 py-4 lg:block"}
    >
      {groups
        .map((g) => ({ ...g, shown: g.list.filter((u) => onPage.has(u.id)) }))
        .filter((g) => g.shown.length > 0)
        .map((g) => (
          <section key={g.key} className="mb-4 [--word-in:0.5rem]">
            <h3 dir="auto" className="mb-1 px-2 text-[11px] font-bold tracking-wide text-muted uppercase">
              {g.title} — {g.list.length}
            </h3>
            <ul className="flex flex-col gap-0.5">
              {g.shown.map((u) => (
                <li key={u.id} className="relative flex items-center gap-2.5 rounded-md px-2 py-1.5 hover:bg-chip/60">
                  <Avatar user={u} size="md" presence />
                  <span className="flex min-w-0 flex-1 flex-col">
                    <span className="flex min-w-0 items-center gap-1 text-sm font-medium" style={{ color: memberColor(server.roles, server.member_roles[u.id]) }}>
                      <span className="truncate">
                        {card ? (
                          // The whole row opens the person's card (click anywhere).
                          <button type="button" aria-haspopup="dialog" onClick={(e) => card(u, e.currentTarget)} className="text-start after:absolute after:inset-0">
                            {nameOf(u)}
                          </button>
                        ) : (
                          <PersonName person={u} cover />
                        )}
                      </span>
                      <SpecialBadge person={u} />
                    </span>
                    {u.title && (
                      <span dir="auto" className="truncate text-[11px] text-muted">
                        {u.title}
                      </span>
                    )}
                  </span>
                  {u.id === server.owner_id && <Crown size={14} aria-label={tr("صاحب الخادم", "Server owner")} className="shrink-0 text-[#c99a06]" />}
                </li>
              ))}
            </ul>
          </section>
        ))}
      {/* The panel is narrow: the page buttons may go to a second line instead of running out of it. */}
      <div className="px-1 [&_nav>div]:flex-wrap">{pager}</div>
    </aside>
  );
}
