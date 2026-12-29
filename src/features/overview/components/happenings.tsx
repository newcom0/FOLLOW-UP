import Link from "next/link";
import { useMemo } from "react";
import type { User } from "@/shared/api/types";
import { useFmt } from "@/shared/lib/i18n";
import { today } from "@/shared/lib/utils";
import { Avatar, usePaged } from "@/shared/ui";
import type { Happening, OverviewProject } from "../types";
import { hrefOf, nameIn, saidOf } from "../words";

const PAGE = 12;

/**
 * What happened, the newest first, each at its hour: what it was about, and what was done with it. The whole line opens
 * it. `of`: whose list it is; the name that is the same on every line is left out.
 */
export function Happenings({ list, projects, people, of, empty, resetOn }: { list: Happening[]; projects: Map<number, OverviewProject>; people: Map<number, User>; of: "person" | "project"; empty: string; resetOn?: unknown }) {
  const f = useFmt();
  const { tr, lang } = f;
  const { items, pager, top } = usePaged(list, { size: PAGE, param: null, label: tr("صفحات التحديثات", "Update pages"), resetOn });
  const hour = useMemo(() => new Intl.DateTimeFormat(lang === "ar" ? "ar-IQ-u-nu-latn" : "en-GB", { hour: "2-digit", minute: "2-digit", hour12: false }), [lang]);
  if (!list.length) return <p className="ov-none">{empty}</p>;
  const dayOf = (h: Happening) => today(0, new Date(h.at));
  const several = new Set(list.map(dayOf)).size > 1;
  return (
    <>
      <ol ref={top} className="ov-log">
        {items.map((h, i) => {
          const day = dayOf(h);
          const who = people.get(h.actor_id);
          const project = projects.get(h.project_id);
          const title = lang === "en" && h.item.title_en ? h.item.title_en : h.item.title;
          return (
            <li key={`${h.on}${h.event.id}`}>
              {several && (!i || dayOf(items[i - 1]) !== day) && <p className="ov-day">{day === today() ? tr("اليوم", "Today") : day === today(-1) ? tr("أمس", "Yesterday") : f.day(day)}</p>}
              <Link href={hrefOf(h)} className="ov-row">
                <time dateTime={h.at} className="num">
                  {hour.format(new Date(h.at))}
                </time>
                {of === "project" && who && (
                  <span aria-hidden="true">
                    <Avatar user={who} size="sm" />
                  </span>
                )}
                <span className="ov-said">
                  {/* A line about the project itself, in its own window: its name is the window's title. */}
                  {!(of === "project" && h.on === "project") && (
                    <b dir="auto">{title}</b>
                  )}
                  <span>
                    {of === "project" && <span className="ov-who">{who ? nameIn(who, f) : "-"} </span>}
                    {saidOf(h, projects, people, f)}
                  </span>
                  {h.event.note && <bdi className="ov-note">{h.event.note}</bdi>}
                  {of === "person" && project && h.on !== "project" && <bdi className="ov-in">{nameIn(project, f)}</bdi>}
                </span>
              </Link>
            </li>
          );
        })}
      </ol>
      {pager}
    </>
  );
}
