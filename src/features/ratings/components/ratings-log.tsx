import { Lock, Search, Users } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import type { User } from "@/shared/api/types";
import { useFmt } from "@/shared/lib/i18n";
import { cn, matches } from "@/shared/lib/utils";
import { Avatar, LinkedText, usePaged } from "@/shared/ui";
import { factorsOf, praiseOf, reasonWords } from "../rules";
import type { Rating } from "../types";
import { ScoreMark } from "./score-scale";

/** A team or a person of the ratings: the name, the picture (a person), where their row leads, and if I may rate them. */
export interface RatedSubject {
  id: number;
  name: string;
  person?: User;
  href?: string;
  canRate: boolean;
  memberIds: number[];
  /** A person's team ("none": no team), for the team filter and the groups (TSK-1182). */
  group?: string;
}

/** Every rating of this section, newest first, searchable: who rated whom, when, the stars, factors, compliments and reason. */
export function RatingsLog({
  log,
  subjectOf,
  raterOf,
  resetOn,
  inWindow,
}: {
  log: Rating[];
  subjectOf: (rating: Rating) => RatedSubject | undefined;
  raterOf: (id: number) => User | undefined;
  resetOn: unknown;
  /** Inside a window of the Nodes map, which has its title: only the search and the list. */
  inWindow?: boolean;
}) {
  const { tr, lang, ago, dateTime, day } = useFmt();
  const [q, setQ] = useState("");
  const name = (u?: User) => (u ? (lang === "en" && u.name_en ? u.name_en : u.name) : "-");
  const rows = log.filter((r) => matches(q, subjectOf(r)?.name, name(raterOf(r.rater_id)), r.reason));
  // In pages of 15 (it had "Show more" by 15; pages like every other list now), the search on the whole log.
  const { items: pageRows, pager, top } = usePaged(rows, { label: tr("صفحات سجل التقييمات", "Ratings log pages"), param: "log-page", size: 15, resetOn: [resetOn, q] });
  return (
    <section ref={top} aria-label={tr("سجل التقييمات", "Ratings log")} className={cn("flex flex-col gap-3", !inWindow && "rt-section")}>
      <div className="flex flex-wrap items-end justify-between gap-3">
        {!inWindow && (
          <div>
            <h2 className="text-lg font-semibold">{tr("سجل التقييمات", "Ratings log")}</h2>
            <p className="text-[13px] text-muted">{tr("كل تقييم محفوظ هنا: من قيّم، ومتى، وماذا قال.", "Every rating is kept here: who rated, when, and what they said.")}</p>
          </div>
        )}
        <label className="rt-search w-full sm:w-64">
          <Search size={15} aria-hidden="true" className="shrink-0 text-faint" />
          <input type="search" dir="auto" aria-label={tr("ابحث في السجل", "Search the log")} placeholder={tr("اسم أو كلمة من السبب…", "A name or a word of the reason…")} value={q} onChange={(e) => setQ(e.target.value)} className="h-10 min-w-0 flex-1 bg-transparent text-sm outline-none placeholder:text-faint" />
        </label>
      </div>
      {rows.length === 0 ? (
        <p className="py-6 text-center text-sm text-muted">{q ? tr("لا شيء يطابق البحث.", "Nothing matches.") : tr("لا تقييمات بعد.", "No ratings yet.")}</p>
      ) : (
        <ol aria-label={tr("سجل التقييمات", "Ratings log")} className="rt-rows flex flex-col">
          {pageRows.map((r) => {
            const s = subjectOf(r);
            const rater = raterOf(r.rater_id);
            return (
              <li key={r.id} className="rt-row flex gap-3 px-2 py-3">
                {s?.person ? <Avatar user={s.person} size="md" /> : <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-chip text-accent-ink"><Users size={15} aria-hidden="true" /></span>}
                <div className="flex min-w-0 flex-1 flex-col gap-1">
                  <p className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-sm">
                    {s?.href ? (
                      <Link href={s.href} className="font-semibold hover:underline">
                        {s.name}
                      </Link>
                    ) : (
                      <b className="font-semibold">{s?.name ?? "-"}</b>
                    )}
                    <ScoreMark score={r.score} />
                    {r.private && (
                      <span className="inline-flex items-center gap-1 text-xs text-muted">
                        <Lock size={12} aria-hidden="true" />
                        {tr("خاص", "Private")}
                      </span>
                    )}
                  </p>
                  <p className="flex flex-wrap gap-1">
                    {factorsOf(r).map((f) => (
                      <span key={f.type} className="inline-flex items-center gap-1 rounded-md bg-chip px-1.5 py-0.5 text-[11px]">
                        {tr(reasonWords(f.type).ar, reasonWords(f.type).en)}
                        <b className="tabular-nums">{f.score}★</b>
                      </span>
                    ))}
                    {(r.praise ?? []).map((k) => {
                      const w = praiseOf(k);
                      return w ? (
                        <span key={k} className="inline-flex items-center gap-1 rounded-md border border-accent/30 bg-accent-soft/50 px-1.5 py-0.5 text-[11px] text-accent-ink">
                          <span aria-hidden="true">{w.emoji}</span>
                          {tr(w.ar, w.en)}
                        </span>
                      ) : null;
                    })}
                  </p>
                  {r.reason && (
                    <p dir="auto" className="line-clamp-2 text-[13px] text-text/85 select-text">
                      <LinkedText text={r.reason} />
                    </p>
                  )}
                  <p className="text-xs text-faint">
                    {tr(`المقيِّم: ${name(rater)}`, `By ${name(rater)}`)} · <time dateTime={r.created_at} title={dateTime(r.created_at)}>{ago(r.created_at)}</time>
                    {r.period && <> · {tr(`عن ${day(r.period.from)} – ${day(r.period.to)}`, `For ${day(r.period.from)} – ${day(r.period.to)}`)}</>}
                    {r.project_name && <> · {lang === "en" && r.project_name_en ? r.project_name_en : r.project_name}</>}
                  </p>
                </div>
              </li>
            );
          })}
        </ol>
      )}
      {pager}
    </section>
  );
}
