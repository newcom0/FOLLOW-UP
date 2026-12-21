import { Crown, Lock, Search, Star, Users } from "lucide-react";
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
import type { CSSProperties } from "react";
import { Avatar, Empty, ErrorBox, LoadingBlock, Skeleton, useGalaxyMoons, type GalaxyMoon, usePaged } from "@/shared/ui";
import { ratingsApi } from "../api";
import { RatingDialog, type RatingTarget } from "../components/rating-dialog";
import { ScoreMark } from "../components/score-scale";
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
  const { tr, lang, ago, num } = useFmt();
  usePageTitle(tr("التقييمات", "Ratings"));
  const me = useUser();
  const [section, setSection] = useQueryParam<SubjectType>("for", "person", ["person", "team"]);
  const [win, setWin] = useQueryParam<RankWindow>("w", "month", ["week", "month", "half", "all"]);
  const [team, setTeam] = useQueryParam<string>("team", "");
  const allowed = canSeeRatingsLog(me);
  const load = useLoad(() => (allowed ? Promise.all([ratingsApi.log(), ratingsApi.people(), ratingsApi.teams(), authApi.users()]) : Promise.resolve(null)));
  const [rating, setRating] = useState<RatingTarget | null>(null);

  // Round the Ratings planet (Yasser, 17 December 2026: "it zooms to the planet and shows the people as avatars and
  // their details; very simple, but it suits our site"): everyone of the section, the leaderboard of the chosen window
  // first (the first three glow) and then the ones without a rating in it. A person is their round picture, a team a
  // small planet. On the mouse: the place, the stars, how many ratings, the compliments and the last rating.
  const skyMoons = (): GalaxyMoon[] => {
    if (!load.data) return [];
    const [log, peopleRows, teamRows, users] = load.data;
    const w = WINDOWS.find((x) => x.key === win)!;
    const ranks = leaderboard(log, section, win, new Date());
    const ids = section === "person" ? peopleRows.map((r) => r.user_id) : teamRows.map((r) => r.team.id);
    const order = [...ranks.map((r) => r.subject_id), ...ids.filter((id) => !ranks.some((r) => r.subject_id === id))];
    return order.slice(0, 24).flatMap((id): GalaxyMoon[] => {
      const r = ranks.find((x) => x.subject_id === id);
      const place = r ? ranks.indexOf(r) + 1 : 0;
      const u = section === "person" ? users.find((x) => x.id === id) : undefined;
      const t = section === "team" ? teamRows.find((x) => x.team.id === id)?.team : undefined;
      if (!u && !t) return [];
      const name = u ? (lang === "en" && u.name_en ? u.name_en : u.name) : lang === "en" && t!.name_en ? t!.name_en : t!.name;
      const href = u ? (personHref(me, u) ?? "/ratings") : `/teams/${t!.id}`;
      const note = r ? `#${place} · ★ ${r.average.toFixed(1)}` : tr("بلا تقييم", "Not rated");
      const last = log.find((x) => x.subject_type === section && x.subject_id === id)?.created_at;
      const praise = (r?.praise ?? [])
        .slice(0, 3)
        .map((p) => {
          const x = praiseOf(p.key);
          return x ? `${x.emoji} ${tr(x.ar, x.en)} ×${p.count}` : "";
        })
        .filter(Boolean)
        .join("  ");
      return [
        {
          key: `${section}-${id}`,
          label: name,
          href,
          tone: place > 0 && place <= 3 ? 1 : section === "team" ? 3 : 2,
          look: u ? "avatar" : "planet",
          face: u ? { src: u.avatar_url || undefined, letter: name.trim().charAt(0), id: u.id } : undefined,
          note,
          card: {
            kicker: r ? tr(`المرتبة ${place} · ${w.ar}`, `Place ${place} · ${w.en}`) : tr(`بلا تقييم · ${w.ar}`, `Not rated · ${w.en}`),
            chips: place === 1 ? [{ text: tr("الأول", "Top"), tone: "ok" }] : [],
            stats: r
              ? [
                  { label: tr("المتوسط", "Average"), value: `★ ${r.average.toFixed(1)}` },
                  { label: tr("التقييمات", "Ratings"), value: String(r.count) },
                ]
              : [],
            rows: [
              ...(u?.title ? [{ label: tr("العمل", "Role"), value: u.title }] : []),
              { label: tr("آخر تقييم", "Last rated"), value: last ? ago(last) : tr("لم يُقيَّم بعد", "Not yet") },
            ],
            text: praise || undefined,
          },
          hint: ` ${note}`,
        },
      ];
    });
  };
  useGalaxyMoons(load.data && allowed ? { label: tr("لوحة الترتيب", "Leaderboard"), quiet: true, hero: true, moons: skyMoons() } : null);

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
    <div className="mx-auto flex w-full max-w-6xl flex-col gap-8">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="flex flex-col gap-1.5">
          <span className="gx-kicker">{tr("الأشخاص والفرق", "People and teams")}</span>
          <h1 className="gx-title">{tr("التقييمات", "Ratings")}</h1>
          <p className="max-w-2xl text-sm text-muted">
            {tr(
              "قيّم الأشخاص والفرق متى شئت: عن أسبوع أو شهر أو ستة أشهر، بعوامل ونجوم وإطراء. كل تقييم يُحفظ في السجل، ومنه تُبنى لوحة المتصدّرين.",
              "Rate people and teams whenever you want: for a week, a month or six months, with factors, stars and a compliment. Every rating is kept in the log, and the leaderboard is built from it.",
            )}
          </p>
        </div>
        <div role="tablist" aria-label={tr("القسم", "Section")} className="gx-tabs">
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
              className="gx-tab"
            >
              <t.Icon size={15} aria-hidden="true" />
              {tr(t.ar, t.en)}
            </button>
          ))}
        </div>
      </div>

      {section === "person" && groups.length > 1 && (
        <div role="radiogroup" aria-label={tr("الفريق", "Team")} className="rt-windows -mt-3 self-start">
          {[{ key: "", name: tr("كل الفرق", "All teams"), count: people.length }, ...groups].map((g) => (
            <button key={g.key || "all"} type="button" role="radio" aria-checked={byTeam === g.key} onClick={() => setTeam(g.key)} className="rt-window inline-flex items-center gap-1.5">
              {g.key && g.key !== "none" && <Users size={13} aria-hidden="true" />}
              {g.name}
              <span className="num text-[11px] opacity-75">{num(g.count)}</span>
            </button>
          ))}
        </div>
      )}

      <div className="grid items-start gap-8 lg:grid-cols-[minmax(0,1fr)_320px]">
        <section aria-labelledby="board-title" className="rt-game flex flex-col gap-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <span className="rt-hex" aria-hidden="true">
                <span className="num">{num(ranks.length)}</span>
              </span>
              <div className="flex flex-col">
                <h2 id="board-title" className="text-lg font-semibold">
                  {section === "person" ? tr("ترتيب الأشخاص", "People ranking") : tr("ترتيب الفرق", "Team ranking")}
                </h2>
                <span className="text-xs text-muted">
                  {tr(`قُيِّم ${num(ranks.length)} من ${num(list.length)} في هذه الفترة`, `${ranks.length} of ${list.length} rated in this period`)}
                </span>
              </div>
            </div>
            <div role="radiogroup" aria-label={tr("الفترة", "Period")} className="rt-windows">
              {WINDOWS.map((w) => (
                <button key={w.key} type="button" role="radio" aria-checked={win === w.key} onClick={() => setWin(w.key)} className="rt-window">
                  {tr(w.ar, w.en)}
                </button>
              ))}
            </div>
          </div>
          {ranks.length === 0 ? (
            <p className="py-10 text-center text-sm text-muted">
              {tr("لا تقييمات في هذه الفترة بعد. ابدأ من قائمة «قيّم الآن».", "No ratings in this period yet. Start from the “Rate now” list.")}
            </p>
          ) : (
            <Board key={`${section}-${win}-${byTeam}`} ranks={ranks} subjectOf={(id) => subjectOf(section, id)} meId={section === "person" ? me.id : me.team_id ?? null} />
          )}
        </section>

        <RateList subjects={list} lastOf={lastOf} now={now} onRate={openRate} groups={section === "person" && !byTeam && groups.length > 1 ? groups : undefined} resetOn={[section, byTeam]} />
      </div>

      <RatingsLog log={log.filter((r) => r.subject_type === section && inTeam(subjectOf(section, r.subject_id)))} subjectOf={(id) => subjectOf(section, id)} raterOf={(id) => byUser.get(id)} resetOn={[section, byTeam]} />

      {rating && <RatingDialog target={rating} onClose={() => setRating(null)} onSaved={load.reload} />}
    </div>
  );
}

const PLACE_WORDS: Record<number, { ar: string; en: string }> = {
  1: { ar: "الأول", en: "st" },
  2: { ar: "الثاني", en: "nd" },
  3: { ar: "الثالث", en: "rd" },
};

/**
 * The ranking as a game's leaderboard card (Yasser, 21 December 2026, after the Dribbble shot "Rating UI Design – THE
 * GAME"): the first three on a podium in shield frames, each with its own colour (first in the middle, highest), the
 * rest as soft raised rows with their score in a pill, and my own place pinned at the bottom of the card. Every row
 * opens the team or the person.
 */
function Board({ ranks, subjectOf, meId }: { ranks: RankRow[]; subjectOf: (id: number) => Subject | undefined; meId: number | null }) {
  const { tr, num, lang } = useFmt();
  const top = ranks.slice(0, 3);
  // On the podium the first stands in the middle: second, first, third.
  const podium = [top[1], top[0], top[2]].map((r, i) => (r ? { r, place: [2, 1, 3][i] } : null)).filter(Boolean) as { r: RankRow; place: number }[];
  const avg = (n: number) => n.toFixed(1);
  const count = (n: number) => tr(`${num(n)} تقييم`, `${n} rating${n === 1 ? "" : "s"}`);
  // The rest of the ranking (4th on) in pages of 20; the podium stays on every page.
  const size = 20;
  const { items: rest, page, pager, top: restTop } = usePaged(ranks.slice(3), { label: tr("صفحات الترتيب", "Ranking pages"), param: "rank-page", size });
  const first = 4 + (page - 1) * size;
  // My own place, pinned under the list when it is not already on the podium or this page.
  const mine = meId == null ? -1 : ranks.findIndex((r) => r.subject_id === meId);
  const showMine = mine >= 3 && !rest.some((r) => r.subject_id === meId);
  const face = (s: Subject, big: boolean) =>
    s.person ? <Avatar user={s.person} size={big ? "lg" : "md"} /> : <span className={cn("flex shrink-0 items-center justify-center rounded-full bg-chip text-accent-ink", big ? "size-10" : "size-8")}><Users size={big ? 18 : 15} aria-hidden="true" /></span>;
  const row = (r: RankRow, place: number, i: number, me = false) => {
    const s = subjectOf(r.subject_id)!;
    const Row = s.href ? Link : "div";
    const to = s.href ? { href: s.href } : {};
    return (
      <li key={`${me ? "me-" : ""}${r.subject_id}`} className={cn(me && "rt-me-li")} style={{ "--i": i } as CSSProperties}>
        <Row {...(to as { href: string })} className={cn("rt-tile", me && "is-me", s.href && "is-link")} aria-label={me ? tr(`مكانك: ${num(place)}`, `Your place: ${place}`) : undefined}>
          <span className="rt-tile-no num">{num(place)}</span>
          {face(s, me)}
          <span className="min-w-0 flex-1 truncate font-medium">{s.name}</span>
          <PraiseLine praise={r.praise} />
          <span className="hidden text-xs text-muted sm:block">{count(r.count)}</span>
          <span className="rt-pill">
            <Star size={12} aria-hidden="true" />
            <b className="tabular-nums">{avg(r.average)}</b>
          </span>
        </Row>
      </li>
    );
  };
  return (
    <div className="flex flex-col gap-5">
      <ol aria-label={tr("المراكز الأولى", "The top three")} className="rt-stage grid grid-cols-3 items-end gap-2 sm:gap-4">
        {podium.map(({ r, place }) => {
          const s = subjectOf(r.subject_id)!;
          const Box = s.href ? Link : "div";
          const to = s.href ? { href: s.href } : {};
          const w = PLACE_WORDS[place];
          return (
            <li key={r.subject_id} data-place={place} className={cn("rt-spot min-w-0", place === 1 ? "order-2" : place === 2 ? "order-1" : "order-3")} aria-label={tr(`المركز ${num(place)}: ${s.name}`, `Place ${place}: ${s.name}`)}>
              <Box {...(to as { href: string })} className="rt-spot-link flex flex-col items-center text-center">
                <span className="rt-shield">
                  <span className="rt-shield-in">{s.person ? <Avatar user={s.person} size={place === 1 ? "xl" : "lg"} /> : <Users size={place === 1 ? 26 : 20} aria-hidden="true" />}</span>
                </span>
                <b className="mt-2 w-full truncate text-sm">{s.name}</b>
                <span className="text-xs text-muted tabular-nums">
                  ★ {avg(r.average)} · {count(r.count)}
                </span>
                <span className="rt-step" aria-hidden="true">
                  <Crown size={14} />
                  {lang === "en" ? (
                    <span className="rt-step-no">
                      {place}
                      <small>{w.en}</small>
                    </span>
                  ) : (
                    <span className="rt-step-no">
                      {num(place)}
                      <small>{w.ar}</small>
                    </span>
                  )}
                </span>
              </Box>
            </li>
          );
        })}
      </ol>
      {(ranks.length > 3 || showMine) && (
        <ol ref={restTop} start={first} aria-label={tr("بقية الترتيب", "The rest of the ranking")} className="rt-list flex flex-col gap-2">
          {rest.map((r, i) => row(r, i + first, i))}
          {showMine && row(ranks[mine], mine + 1, rest.length, true)}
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
          <span key={p.key} title={tr(w.ar, w.en)} className="inline-flex items-center gap-0.5 text-[12px]">
            <span aria-hidden="true">{w.emoji}</span>
            <span className="sr-only">{tr(w.ar, w.en)}</span>
            {p.count > 1 && <span className="tabular-nums text-muted">{num(p.count)}</span>}
          </span>
        );
      })}
    </span>
  );
}

/** Everyone I may rate, the longest without a rating first; a press on the row opens the rating window. */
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
    <section ref={top} aria-labelledby="rate-title" className="rt-section rt-stick flex flex-col gap-3">
      <div>
        <h2 id="rate-title" className="text-lg font-semibold">
          {tr("قيّم الآن", "Rate now")}
        </h2>
        <p className="text-[13px] text-muted">{tr("اضغط على أي اسم لتقييمه. من لم يُقيَّم منذ شهر يظهر أولاً.", "Press any name to rate it. Those not rated for a month come first.")}</p>
      </div>
      <label className="rt-search">
        <Search size={15} aria-hidden="true" className="shrink-0 text-faint" />
        <input type="search" dir="auto" aria-label={tr("ابحث بالاسم", "Search by name")} placeholder={tr("ابحث بالاسم…", "Search by name…")} value={q} onChange={(e) => setQ(e.target.value)} className="h-10 min-w-0 flex-1 bg-transparent text-sm outline-none placeholder:text-faint" />
      </label>
      {rows.length === 0 ? (
        <p className="py-4 text-center text-sm text-muted">{tr("لا أحد بهذا الاسم.", "Nobody by that name.")}</p>
      ) : (
        // Keyed by the page, so a new page starts at the top of the scrolling box, not where the last one was left.
        <ul key={page} className="rt-rows flex max-h-[28rem] flex-col overflow-y-auto">
          {pageRows.map(({ s, last }, i) => (
            <li key={s.id}>
              {/* A team's heading before its first person on this page. */}
              {groups && pageRows[i - 1]?.s.group !== s.group && (
                <p className={cn("sticky top-0 z-[1] flex items-center gap-1.5 bg-card px-2 pb-1 text-xs font-semibold text-muted", i > 0 && "mt-2 border-t border-line pt-2.5")}>
                  {s.group !== "none" && <Users size={12} aria-hidden="true" />}
                  {groups.find((g) => g.key === s.group)?.name}
                </p>
              )}
              <button type="button" onClick={() => onRate(s)} className="rt-row is-link group flex w-full items-center gap-3 px-2 py-2.5 text-start">
                {s.person ? <Avatar user={s.person} size="md" /> : <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-chip text-accent-ink"><Users size={15} aria-hidden="true" /></span>}
                <span className="flex min-w-0 flex-1 flex-col">
                  <span className="truncate text-sm font-medium">{s.name}</span>
                  <span className={cn("text-xs", old(last) ? "font-medium text-accent-ink" : "text-muted")}>
                    {last ? tr(`آخر تقييم ${ago(last)}`, `Last rated ${ago(last)}`) : tr("لم يُقيَّم بعد", "Not rated yet")}
                  </span>
                </span>
                <span className="rt-rate">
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
    <section ref={top} aria-labelledby="log-title" className="rt-section flex flex-col gap-3">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 id="log-title" className="text-lg font-semibold">
            {tr("سجل التقييمات", "Ratings log")}
          </h2>
          <p className="text-[13px] text-muted">{tr("كل تقييم محفوظ هنا: من قيّم، ومتى، وماذا قال.", "Every rating is kept here: who rated, when, and what they said.")}</p>
        </div>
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
            const s = subjectOf(r.subject_id);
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
                  <p dir="auto" className="line-clamp-2 text-[13px] text-text/85 select-text">
                    {r.reason}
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
