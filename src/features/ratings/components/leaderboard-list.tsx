import { Users } from "lucide-react";
import Link from "next/link";
import { arN, enN, W } from "@/shared/lib/count-words";
import { useFmt } from "@/shared/lib/i18n";
import { cn } from "@/shared/lib/utils";
import { Avatar, usePaged } from "@/shared/ui";
import { praiseOf } from "../rules";
import type { RankRow } from "../types";
import { ScoreBars } from "./score-scale";
import type { RatedSubject } from "./ratings-log";

/**
 * The leaderboard as a plain list, for a narrow window (the Nodes map): the place, who it is, their stars and their
 * compliments; the whole line opens them. My own line stays under the list when it is on another page.
 */
export function LeaderboardList({ ranks, subjectOf, mine, resetOn }: { ranks: RankRow[]; subjectOf: (id: number) => RatedSubject | undefined; /** My id, or my team's. */ mine: number | null; resetOn: unknown }) {
  const { tr } = useFmt();
  const { items, page, pager, top } = usePaged(ranks, { label: tr("صفحات الترتيب", "Ranking pages"), param: null, size: 15, resetOn });
  const at = mine === null ? -1 : ranks.findIndex((r) => r.subject_id === mine);
  const row = (r: RankRow, place: number) => {
    const s = subjectOf(r.subject_id);
    if (!s) return null;
    const isMe = r.subject_id === mine;
    const inside = (
      <>
        <b className={cn("num w-6 shrink-0 text-center", place <= 3 ? "text-lg" : "text-sm font-medium text-muted")}>{place}</b>
        {s.person ? (
          <Avatar user={s.person} size="lg" />
        ) : (
          <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-chip">
            <Users size={17} aria-hidden="true" />
          </span>
        )}
        <span className="flex min-w-0 flex-1 flex-col gap-0.5">
          <span className="truncate font-medium">
            {s.name}
            {isMe && <span className="text-xs font-normal text-muted"> ({s.person ? tr("أنت", "you") : tr("فريقك", "your team")})</span>}
          </span>
          <span className="flex flex-wrap items-center gap-x-2 text-xs text-muted">
            <span className="flex items-center gap-1">
              <ScoreBars value={r.average} />
              <b className="num text-text">{r.average.toFixed(1)}</b>
            </span>
            {tr(arN(r.count, W.rating), enN(r.count, W.rating))}
          </span>
        </span>
        <span className="flex shrink-0 gap-1">
          {r.praise.slice(0, 3).map((p) => {
            const w = praiseOf(p.key);
            return (
              w && (
                <span key={p.key} title={tr(w.ar, w.en)}>
                  <span aria-hidden="true">{w.emoji}</span>
                  <span className="sr-only">{tr(w.ar, w.en)}</span>
                </span>
              )
            );
          })}
        </span>
      </>
    );
    const line = "-mx-2 flex items-center gap-3 rounded-2xl px-2 py-2.5";
    return (
      <li key={r.subject_id}>
        {s.href ? (
          <Link href={s.href} className={cn(line, "hover:bg-chip")}>
            {inside}
          </Link>
        ) : (
          <div className={line}>{inside}</div>
        )}
      </li>
    );
  };
  const first = (page - 1) * 15 + 1;
  const away = at >= 0 && !items.some((r) => r.subject_id === mine);
  return (
    <div className="flex flex-col gap-3">
      <ol ref={top} start={first} aria-label={tr("الترتيب", "The ranking")} className="flex flex-col">
        {items.map((r, i) => row(r, first + i))}
      </ol>
      {pager}
      {away && (
        <ul aria-label={tr("مكانك", "Your place")} className="border-t border-line pt-2">
          {row(ranks[at], at + 1)}
        </ul>
      )}
    </div>
  );
}
