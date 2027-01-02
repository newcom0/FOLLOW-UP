import type { User } from "@/shared/api/types";
import { useFmt } from "@/shared/lib/i18n";
import { Avatar, PersonName, usePaged } from "@/shared/ui";

export interface PeopleBoxRow {
  id: number;
  /** At the end of the line (when). */
  note?: string;
  /** Under the name (what they chose). */
  under?: string;
}

/** A list of people under a title, in pages of its own (each with its own address key, as several sit on one page; none in a window). */
export function PeopleBox({ title, param, rows, people, empty }: { title: string; param: string | null; rows: PeopleBoxRow[]; people: Map<number, User>; empty: string }) {
  const { tr, lang } = useFmt();
  const nameOf = (u?: User) => (u ? (lang === "en" && u.name_en ? u.name_en : u.name) : "-");
  const { items, pager, top } = usePaged(rows, { label: tr(`صفحات «${title}»`, `"${title}" pages`), param });
  return (
    <section ref={top} aria-label={title} className="flex flex-col gap-2 rounded-xl border border-line bg-card p-4">
      <h2 className="font-semibold">
        {title} <span className="num text-sm font-normal text-muted">({rows.length})</span>
      </h2>
      {rows.length === 0 ? (
        <p className="text-sm text-faint">{empty}</p>
      ) : (
        <ul className="flex flex-col gap-2">
          {items.map((r) => {
            const u = people.get(r.id);
            return (
              // The whole row opens the person's performance, when this viewer may open it.
              <li key={r.id} className="relative flex items-center gap-2 text-sm">
                {u && <Avatar user={u} size="sm" />}
                <span className="flex min-w-0 flex-1 flex-col">
                  {u ? <PersonName person={u} cover /> : <span>{nameOf(u)}</span>}
                  {r.under && (
                    <span className="text-[13px] text-muted">
                      <bdi>{r.under}</bdi>
                    </span>
                  )}
                </span>
                {r.note && <span className="shrink-0 text-xs text-faint">{r.note}</span>}
              </li>
            );
          })}
        </ul>
      )}
      {pager}
    </section>
  );
}
