import { Lock, Search, Star, Trophy, Users } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { authApi } from "@/features/auth";
import type { Team, User } from "@/shared/api/types";
import { personHref } from "@/shared/lib/access";
import { useFmt } from "@/shared/lib/i18n";
import { usePageTitle } from "@/shared/lib/page-title";
import { useQueryParam } from "@/shared/lib/query-param";
import { useUser } from "@/shared/lib/session";
import { useLoad } from "@/shared/lib/use-load";
import { cn, matches } from "@/shared/lib/utils";
import { Avatar, Empty, ErrorBox, Input, LinkedText, LoadingBlock, Skeleton, usePaged } from "@/shared/ui";
import { ratingsApi } from "../api";
import { RatingDialog, type RatingTarget } from "../components/rating-dialog";
import { ScoreBars, ScoreMark } from "../components/score-scale";
import { canSeeRatingsLog, factorsOf, leaderboard, praiseOf, reasonWords } from "../rules";
import type { Rating, RankRow, RankWindow, SubjectType } from "../types";

const WINDOWS: { key: RankWindow; ar: string; en: string }[] = [
  { key: "week", ar: "هذا الأسبوع", en: "This week" },
  { key: "month", ar: "هذا الشهر", en: "This month" },
  { key: "half", ar: "آخر 6 أشهر", en: "Last 6 months" },
  { key: "all", ar: "كل الوقت", en: "All time" },
];

/** Not rated for this many days: "waiting for a rating" in the list to rate. */
const WAIT_DAYS = 30;

/** A team or a person on this page: the name, the picture (a person), where their row leads, and if I may rate them. */
interface Subject {
  id: number;
  name: string;
  person?: User;
  href?: string;
  canRate: boolean;
  memberIds: number[];
  /** A person's team ("none": no team), for the team filter and the groups (TSK-1182). */
  group?: string;
}

/**
 * /ratings, for the CEO and the monitoring officer (Yasser, 14 December 2026): two sections, people and teams. Each has
 * the leaderboard of the chosen window (this week, month, 6 months or all time), the list to rate from (one press;
 * the ones not rated for a month first), and the log of every rating, kept for good. The ratings themselves are the
 * quick ratings (factors with stars, compliments, a period), the same as on the team and performance pages.
 * People by team (TSK-1182, 21 December 2026: "the ratings of the employees, divided and ordered more"): a team picked
 * above narrows the leaderboard, the list to rate and the log to that team; with all teams, the list to rate is in
 * groups, one per team.
 */
export function RatingsPage() {
  const { tr, lang, num } = useFmt();
  usePageTitle(tr("التقييمات", "Ratings"));
  const me = useUser();
  const [section, setSection] = useQueryParam<SubjectType>("for", "person", ["person", "team"]);
  const [win, setWin] = useQueryParam<RankWindow>("w", "month", ["week", "month", "half", "all"]);
  const [team, setTeam] = useQueryParam<string>("team", "");
  const allowed = canSeeRatingsLog(me);
  const load = useLoad(() => (allowed ? Promise.all([ratingsApi.log(), ratingsApi.people(), ratingsApi.teams(), authApi.users()]) : Promise.resolve(null)));
  const [rating, setRating] = useState<RatingTarget | null>(null);

  if (!allowed) return <Empty title={tr("صفحة التقييمات للمدير التنفيذي ومسؤول المتابعة", "The ratings page is for the CEO and the monitoring officer")} />;
  if (load.state.status === "error") return <ErrorBox error={load.state.error} onRetry={load.reload} />;
  if (!load.data) {
    return (
      <LoadingBlock className="mx-auto flex w-full max-w-6xl flex-col gap-4">
        <Skeleton className="h-10 w-56" />
        <Skeleton className="h-56" />
        <Skeleton className="h-72" />
      </LoadingBlock>
    );
  }

  const [log, peopleRows, teamRows, users] = load.data;
  const now = new Date();
  const byUser = new Map(users.map((u) => [u.id, u]));
  const nameOfUser = (u: User) => (lang === "en" && u.name_en ? u.name_en : u.name);
  const nameOfTeam = (t: Team) => (lang === "en" && t.name_en ? t.name_en : t.name);

  const subjects = new Map<string, Subject>();
  for (const row of peopleRows) {
    const u = byUser.get(row.user_id);
    if (u) subjects.set(`person-${u.id}`, { id: u.id, name: nameOfUser(u), person: u, href: personHref(me, u) ?? undefined, canRate: row.can_rate, memberIds: [u.id], group: u.team_id ? String(u.team_id) : "none" });
  }
  for (const row of teamRows) {
    subjects.set(`team-${row.team.id}`, {
      id: row.team.id,
      name: nameOfTeam(row.team),
      href: `/teams/${row.team.id}`,
      canRate: row.can_rate,
      memberIds: users.filter((u) => u.team_id === row.team.id).map((u) => u.id),
    });
  }
  // The teams people are in, by name, and "no team" last when someone has none; each with how many people.
  const people = [...subjects.values()].filter((x) => x.person);
  const groups = [
    ...teamRows
      .map((row) => ({ key: String(row.team.id), name: nameOfTeam(row.team) }))
      .sort((a, b) => a.name.localeCompare(b.name, "ar")),
    { key: "none", name: tr("بلا فريق", "No team") },
  ]
    .map((g) => ({ ...g, count: people.filter((p) => p.group === g.key).length }))
    .filter((g) => g.count > 0);
  const byTeam = section === "person" && groups.some((g) => g.key === team) ? team : "";
  const inTeam = (x?: Subject) => !!x && (!byTeam || x.group === byTeam);
  const subjectOf = (type: SubjectType, id: number) => subjects.get(`${type}-${id}`);
  const list = [...subjects.entries()].filter(([k]) => k.startsWith(section)).map(([, s]) => s).filter(inTeam);
  const ranks = leaderboard(log, section, win, now).filter((r) => inTeam(subjectOf(section, r.subject_id)));
  const lastOf = (id: number) => log.find((r) => r.subject_type === section && r.subject_id === id)?.created_at;
  const openRate = (s: Subject) => setRating({ subject: { type: section, id: s.id }, name: s.name, memberIds: s.memberIds });

  return (
    <div className="mx-auto flex w-full max-w-6xl flex-col gap-5">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="flex flex-col gap-1">
          <h1 className="flex items-center gap-2 text-2xl font-semibold">
            <Star size={22} aria-hidden="true" className="text-accent-ink" />
            {tr("التقييمات", "Ratings")}
          </h1>
          <p className="max-w-2xl text-sm text-muted">
            {tr(
              "قيّم الأشخاص والفرق متى شئت: عن أسبوع أو شهر أو ستة أشهر، بعوامل ونجوم وإطراء. كل تقييم يُحفظ في السجل، ومنه تُبنى لوحة المتصدّرين.",
              "Rate people and teams whenever you want: for a week, a month or six months, with factors, stars and a compliment. Every rating is kept in the log, and the leaderboard is built from it.",
            )}
          </p>
        </div>
        <div role="tablist" aria-label={tr("القسم", "Section")} className="flex gap-1 rounded-full bg-chip p-1">
          {(
            [
              { k: "person", ar: "الأشخاص", en: "People", Icon: Star },
              { k: "team", ar: "الفرق", en: "Teams", Icon: Users },
            ] as const
          ).map((t) => (
            <button
              key={t.k}
              type="button"
              role="tab"
              aria-selected={section === t.k}
              onClick={() => setSection(t.k)}
              className={cn("flex items-center gap-1.5 rounded-full px-4 py-1.5 text-sm", section === t.k ? "bg-card font-semibold shadow-card" : "text-muted hover:text-text")}
            >
              <t.Icon size={15} aria-hidden="true" />
              {tr(t.ar, t.en)}
            </button>
          ))}
        </div>
      </div>

      {section === "person" && groups.length > 1 && (
        <div role="radiogroup" aria-label={tr("الفريق", "Team")} className="-mt-1 flex flex-wrap gap-1.5">
          {[{ key: "", name: tr("كل الفرق", "All teams"), count: people.length }, ...groups].map((g) => (
            <button
              key={g.key || "all"}
              type="button"
              role="radio"
              aria-checked={byTeam === g.key}
              onClick={() => setTeam(g.key)}
              className={cn(
                "inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-[13px] transition-colors",
                byTeam === g.key ? "border-accent bg-accent-soft font-semibold text-accent-ink" : "border-line text-muted hover:border-accent/60 hover:text-text",
              )}
            >
              {g.key && g.key !== "none" && <Users size={13} aria-hidden="true" />}
              {g.name}
              <span className="rounded-full bg-chip px-1.5 text-[11px] tabular-nums">{num(g.count)}</span>
            </button>
          ))}
        </div>
      )}

      <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_340px]">
        <section aria-labelledby="board-title" className="flex flex-col gap-4 rounded-2xl border border-line bg-card p-4 shadow-card sm:p-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 id="board-title" className="flex items-center gap-2 text-lg font-semibold">
              <Trophy size={18} aria-hidden="true" className="text-accent-ink" />
              {section === "person" ? tr("المتصدّرون من الأشخاص", "Top people") : tr("الفرق المتصدّرة", "Top teams")}
            </h2>
            <div role="radiogroup" aria-label={tr("الفترة", "Period")} className="flex max-w-full gap-0.5 overflow-x-auto rounded-lg border border-line p-0.5 [scrollbar-width:none]">
              {WINDOWS.map((w) => (
                <button
                  key={w.key}
                  type="button"
                  role="radio"
                  aria-checked={win === w.key}
                  onClick={() => setWin(w.key)}
                  className={cn("shrink-0 rounded-md px-2.5 py-1 text-[13px] whitespace-nowrap", win === w.key ? "bg-accent text-on-accent font-semibold" : "text-muted hover:bg-chip hover:text-text")}
                >
                  {tr(w.ar, w.en)}
                </button>
              ))}
            </div>
          </div>
          {ranks.length === 0 ? (
            <p className="rounded-xl border border-dashed border-line px-4 py-10 text-center text-sm text-muted">
              {tr("لا تقييمات في هذه الفترة بعد. ابدأ من قائمة «قيّم الآن».", "No ratings in this period yet. Start from the “Rate now” list.")}
            </p>
          ) : (
            <Board ranks={ranks} subjectOf={(id) => subjectOf(section, id)} resetOn={[section, byTeam, win]} />
          )}
        </section>

        <RateList subjects={list} lastOf={lastOf} now={now} onRate={openRate} groups={section === "person" && !byTeam && groups.length > 1 ? groups : undefined} resetOn={[section, byTeam]} />
      </div>

      <RatingsLog log={log.filter((r) => r.subject_type === section && inTeam(subjectOf(section, r.subject_id)))} subjectOf={(id) => subjectOf(section, id)} raterOf={(id) => byUser.get(id)} resetOn={[section, byTeam]} />

      {rating && <RatingDialog target={rating} onClose={() => setRating(null)} onSaved={load.reload} />}
    </div>
  );
}

/** The podium (the first three) and the rest of the ranking, each row opening the team or the person. */
function Board({ ranks, subjectOf, resetOn }: { ranks: RankRow[]; subjectOf: (id: number) => Subject | undefined; resetOn: unknown }) {
  const { tr, num } = useFmt();
  const top = ranks.slice(0, 3);
  // On the podium the first stands in the middle: second, first, third.
  const podium = [top[1], top[0], top[2]].map((r, i) => (r ? { r, place: [2, 1, 3][i] } : null)).filter(Boolean) as { r: RankRow; place: number }[];
  const avg = (n: number) => n.toFixed(1);
  // The rest of the ranking (4th on) in pages of 20; the podium stays on every page. Its own address key: the page has
  // three paged lists.
  const size = 20;
  const { items: rest, page, pager, top: restTop } = usePaged(ranks.slice(3), { label: tr("صفحات الترتيب", "Ranking pages"), param: "rank-page", size, resetOn });
  const first = 4 + (page - 1) * size;
  return (
    <div className="flex flex-col gap-4">
      <ol aria-label={tr("المراكز الأولى", "The top three")} className="grid grid-cols-3 items-end gap-2 sm:gap-3">
        {podium.map(({ r, place }) => {
          const s = subjectOf(r.subject_id)!;
          const Box = s.href ? Link : "div";
          const to = s.href ? { href: s.href } : {};
          return (
            <li key={r.subject_id} className={cn("min-w-0", place === 1 ? "order-2" : place === 2 ? "order-1" : "order-3")} aria-label={tr(`المركز ${num(place)}: ${s.name}`, `Place ${place}: ${s.name}`)}>
              <Box
                {...(to as { href: string })}
                className={cn(
                  "flex flex-col items-center gap-1.5 rounded-xl border px-2 pt-3 text-center transition-colors",
                  place === 1 ? "border-accent/50 bg-accent-soft/60 pb-6" : "border-line bg-card-2 pb-3",
                  s.href && "hover:border-accent",
                )}
              >
                <span className={cn("flex size-7 items-center justify-center rounded-full text-[13px] font-bold tabular-nums", place === 1 ? "bg-accent text-on-accent" : "bg-chip text-muted")}>{num(place)}</span>
                {s.person ? <Avatar user={s.person} size={place === 1 ? "xl" : "lg"} /> : <span className={cn("flex items-center justify-center rounded-xl bg-chip text-accent-ink", place === 1 ? "size-14" : "size-10")}><Users size={place === 1 ? 24 : 18} aria-hidden="true" /></span>}
                <b className="w-full truncate text-sm">{s.name}</b>
                <span className="flex flex-col items-center gap-0.5 text-[13px] sm:flex-row sm:gap-1">
                  <b className="order-first text-base whitespace-nowrap tabular-nums sm:order-last sm:text-[13px]">{avg(r.average)}</b>
                  <ScoreBars value={r.average} />
                </span>
                <span className="text-xs text-muted">{tr(`${num(r.count)} تقييم`, `${r.count} rating${r.count === 1 ? "" : "s"}`)}</span>
                <PraiseLine praise={r.praise} />
              </Box>
            </li>
          );
        })}
      </ol>
      {ranks.length > 3 && (
        <ol ref={restTop} start={first} aria-label={tr("بقية الترتيب", "The rest of the ranking")} className="flex flex-col divide-y divide-line rounded-xl border border-line">
          {rest.map((r, i) => {
            const s = subjectOf(r.subject_id)!;
            const Row = s.href ? Link : "div";
            const to = s.href ? { href: s.href } : {};
            return (
              <li key={r.subject_id}>
                <Row {...(to as { href: string })} className={cn("flex items-center gap-3 px-3 py-2.5", s.href && "hover:bg-chip")}>
                  <span className="w-6 shrink-0 text-center text-[13px] font-semibold text-muted tabular-nums">{num(i + first)}</span>
                  {s.person ? <Avatar user={s.person} size="md" /> : <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-chip text-accent-ink"><Users size={15} aria-hidden="true" /></span>}
                  <span className="min-w-0 flex-1 truncate text-sm font-medium">{s.name}</span>
                  <PraiseLine praise={r.praise} />
                  <span className="hidden h-1.5 w-24 overflow-hidden rounded-full bg-chip sm:block" aria-hidden="true">
                    <span className="block h-full rounded-full bg-accent" style={{ width: `${(r.average / 5) * 100}%` }} />
                  </span>
                  <b className="w-8 text-end text-sm tabular-nums">{avg(r.average)}</b>
                  <span className="hidden w-16 text-end text-xs text-muted sm:block">{tr(`${num(r.count)} تقييم`, `${r.count} rating${r.count === 1 ? "" : "s"}`)}</span>
                </Row>
              </li>
            );
          })}
        </ol>
      )}
      {pager}
    </div>
  );
}

/** The compliments as small emoji with their counts. */
function PraiseLine({ praise }: { praise: { key: string; count: number }[] }) {
  const { tr, num } = useFmt();
  if (!praise.length) return null;
  return (
    <span className="flex flex-wrap justify-center gap-1">
      {praise.slice(0, 3).map((p) => {
        const w = praiseOf(p.key);
        if (!w) return null;
        return (
          <span key={p.key} title={tr(w.ar, w.en)} className="inline-flex items-center gap-0.5 rounded-full bg-chip px-1.5 py-0.5 text-[11px]">
            <span aria-hidden="true">{w.emoji}</span>
            <span className="sr-only">{tr(w.ar, w.en)}</span>
            {p.count > 1 && <span className="tabular-nums text-muted">{num(p.count)}</span>}
          </span>
        );
      })}
    </span>
  );
}

/**
 * Everyone I may rate, the longest without a rating first; a press on the row opens the rating window. With `groups`
 * (people, all teams): one group per team, in the teams' order, each with its own heading.
 */
function RateList({ subjects, lastOf, now, onRate, groups, resetOn }: { subjects: Subject[]; lastOf: (id: number) => string | undefined; now: Date; onRate: (s: Subject) => void; groups?: { key: string; name: string }[]; resetOn: unknown }) {
  const { tr, ago } = useFmt();
  const [q, setQ] = useState("");
  const groupOrder = (s: Subject) => (groups ? groups.findIndex((g) => g.key === s.group) : 0);
  const rows = subjects
    .filter((s) => s.canRate && matches(q, s.name, s.person?.name, s.person?.name_en))
    .map((s) => ({ s, last: lastOf(s.id) }))
    .sort((a, b) => groupOrder(a.s) - groupOrder(b.s) || (a.last ?? "").localeCompare(b.last ?? "") || a.s.name.localeCompare(b.s.name, "ar"));
  const old = (last?: string) => !last || now.getTime() - new Date(last).getTime() > WAIT_DAYS * 86_400_000;
  // In pages of 20, the search on the whole list; the page control sits under the (still scrolling) list.
  const { items: pageRows, page, pager, top } = usePaged(rows, { label: tr("صفحات «قيّم الآن»", "Rate now pages"), param: "rate-page", size: 20, resetOn: [resetOn, q] });
  return (
    <section ref={top} aria-labelledby="rate-title" className="flex flex-col gap-3 rounded-2xl border border-line bg-card p-4 shadow-card lg:sticky lg:top-24">
      <div>
        <h2 id="rate-title" className="text-lg font-semibold">
          {tr("قيّم الآن", "Rate now")}
        </h2>
        <p className="text-[13px] text-muted">{tr("اضغط على أي اسم لتقييمه. من لم يُقيَّم منذ شهر يظهر أولاً.", "Press any name to rate it. Those not rated for a month come first.")}</p>
      </div>
      <div className="relative">
        <Search size={15} aria-hidden="true" className="pointer-events-none absolute start-3 top-1/2 -translate-y-1/2 text-faint" />
        <Input type="search" aria-label={tr("ابحث بالاسم", "Search by name")} placeholder={tr("ابحث بالاسم…", "Search by name…")} value={q} onChange={(e) => setQ(e.target.value)} className="h-9 ps-9" />
      </div>
      {rows.length === 0 ? (
        <p className="py-4 text-center text-sm text-muted">{tr("لا أحد بهذا الاسم.", "Nobody by that name.")}</p>
      ) : (
        // Keyed by the page, so a new page starts at the top of the scrolling box, not where the last one was left.
        <ul key={page} className="-mx-1 flex max-h-[28rem] flex-col overflow-y-auto">
          {pageRows.map(({ s, last }, i) => (
            <li key={s.id}>
              {/* A team's heading before its first person on this page. */}
              {groups && pageRows[i - 1]?.s.group !== s.group && (
                <p className={cn("sticky top-0 z-[1] flex items-center gap-1.5 bg-card px-2 pb-1 text-xs font-semibold text-muted", i > 0 && "mt-2 border-t border-line pt-2.5")}>
                  {s.group !== "none" && <Users size={12} aria-hidden="true" />}
                  {groups.find((g) => g.key === s.group)?.name}
                </p>
              )}
              <button type="button" onClick={() => onRate(s)} className="group flex w-full items-center gap-3 rounded-xl px-2 py-2 text-start hover:bg-chip">
                {s.person ? <Avatar user={s.person} size="md" /> : <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-chip text-accent-ink group-hover:bg-card"><Users size={15} aria-hidden="true" /></span>}
                <span className="flex min-w-0 flex-1 flex-col">
                  <span className="truncate text-sm font-medium">{s.name}</span>
                  <span className={cn("text-xs", old(last) ? "font-medium text-accent-ink" : "text-muted")}>
                    {last ? tr(`آخر تقييم ${ago(last)}`, `Last rated ${ago(last)}`) : tr("لم يُقيَّم بعد", "Not rated yet")}
                  </span>
                </span>
                <span className="flex items-center gap-1 rounded-full border border-line bg-card px-2.5 py-1 text-xs font-semibold text-accent-ink group-hover:border-accent">
                  <Star size={12} aria-hidden="true" />
                  {tr("قيّم", "Rate")}
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
      {pager}
    </section>
  );
}

/** Every rating of this section, newest first, searchable: who rated whom, when, the stars, factors, compliments and reason. */
function RatingsLog({ log, subjectOf, raterOf, resetOn }: { log: Rating[]; subjectOf: (id: number) => Subject | undefined; raterOf: (id: number) => User | undefined; resetOn: unknown }) {
  const { tr, lang, ago, dateTime, day } = useFmt();
  const [q, setQ] = useState("");
  const name = (u?: User) => (u ? (lang === "en" && u.name_en ? u.name_en : u.name) : "-");
  const rows = log.filter((r) => matches(q, subjectOf(r.subject_id)?.name, name(raterOf(r.rater_id)), r.reason));
  // In pages of 15 (it had "Show more" by 15; pages like every other list now), the search on the whole log.
  const { items: pageRows, pager, top } = usePaged(rows, { label: tr("صفحات سجل التقييمات", "Ratings log pages"), param: "log-page", size: 15, resetOn: [resetOn, q] });
  return (
    <section ref={top} aria-labelledby="log-title" className="flex flex-col gap-3 rounded-2xl border border-line bg-card p-4 shadow-card sm:p-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 id="log-title" className="text-lg font-semibold">
            {tr("سجل التقييمات", "Ratings log")}
          </h2>
          <p className="text-[13px] text-muted">{tr("كل تقييم محفوظ هنا: من قيّم، ومتى، وماذا قال.", "Every rating is kept here: who rated, when, and what they said.")}</p>
        </div>
        <div className="relative w-full sm:w-64">
          <Search size={15} aria-hidden="true" className="pointer-events-none absolute start-3 top-1/2 -translate-y-1/2 text-faint" />
          <Input type="search" aria-label={tr("ابحث في السجل", "Search the log")} placeholder={tr("اسم أو كلمة من السبب…", "A name or a word of the reason…")} value={q} onChange={(e) => setQ(e.target.value)} className="h-9 ps-9" />
        </div>
      </div>
      {rows.length === 0 ? (
        <p className="py-6 text-center text-sm text-muted">{q ? tr("لا شيء يطابق البحث.", "Nothing matches.") : tr("لا تقييمات بعد.", "No ratings yet.")}</p>
      ) : (
        <ol aria-label={tr("سجل التقييمات", "Ratings log")} className="flex flex-col divide-y divide-line">
          {pageRows.map((r) => {
            const s = subjectOf(r.subject_id);
            const rater = raterOf(r.rater_id);
            return (
              <li key={r.id} className="flex gap-3 py-3">
                {s?.person ? <Avatar user={s.person} size="md" /> : <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-chip text-accent-ink"><Users size={15} aria-hidden="true" /></span>}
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
                  <p dir="auto" className="line-clamp-2 text-[13px] text-text/85 select-text">
                    <LinkedText text={r.reason} />
                  </p>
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
