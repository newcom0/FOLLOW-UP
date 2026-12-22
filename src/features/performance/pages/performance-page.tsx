import { arN, W } from "@/shared/lib/count-words";
import { SlidersHorizontal } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { authApi } from "@/features/auth";
import { AverageMark, RateButton, ratingsApi } from "@/features/ratings";
import { useFmt } from "@/shared/lib/i18n";
import { usePageTitle } from "@/shared/lib/page-title";
import { useQueryParam } from "@/shared/lib/query-param";
import { useUser } from "@/shared/lib/session";
import { useLoad } from "@/shared/lib/use-load";
import { cn, initialOf, today as todayIso } from "@/shared/lib/utils";
import {
  Avatar,
  ButtonLink,
  Empty,
  ErrorBox,
  LoadingBlock,
  PrintButton,
  ProgressBar,
  Skeleton,
  useGalaxyMoons,
  useMoonsHomeless,
  usePaged,
} from "@/shared/ui";
import { performanceApi } from "../api";
import { PeriodPicker } from "../components/period-picker";
import { PersonView } from "../components/person-view";
import { presetPeriods } from "../metrics";
import { canSeePeoplePerf } from "../rules";
import type { Period, PersonPerf, TeamPerf } from "../types";

const th =
  "px-3 py-2 text-start text-xs font-medium whitespace-nowrap text-muted";
const td = "px-3 py-2 whitespace-nowrap";

/**
 * Performance (the brief): for management, PMs, M&E and team leaders, the people they may see and the teams, counted
 * over a period; each row opens the person's page with the reviews. An employee sees their own page.
 */
export function PerformancePage() {
  const me = useUser();
  if (!canSeePeoplePerf(me)) {
    return (
      <div className="mx-auto w-full max-w-5xl">
        <PersonView userId={me.id} me={me} />
      </div>
    );
  }
  return <PeopleList />;
}

function PeopleList() {
  const { tr, lang, num, pct } = useFmt();
  usePageTitle(tr("الأداء", "Performance"));
  const today = todayIso();
  const [period, setPeriod] = useState<Period>(() => presetPeriods(today).d90);
  const load = useLoad(
    () => Promise.all([performanceApi.overview(period), authApi.users()]),
    [period],
  );
  const people = new Map((load.data?.[1] ?? []).map((u) => [u.id, u]));
  // Quick ratings (the ratings feature): the teams' and people's averages this person may see, and who they may rate.
  // Both lists in pages: the team cards by 12 ("teams-page"), the people's table by 25 (the page's main list, "page").
  // The galaxy shows the same page: the members' pictures are the table's page, the teams' planets the cards' page.
  const { items: teamItems, pager: teamPager, top: teamTop } = usePaged(load.data?.[0].teams ?? [], { label: tr("صفحات الفرق", "Team pages"), param: "teams-page", size: 12 });
  const { items: rowItems, pager: rowPager, top: rowTop } = usePaged(load.data?.[0].people ?? [], { label: tr("صفحات الموظفين", "People pages"), param: "page", size: 25 });
  const quick = useLoad(() =>
    Promise.all([
      ratingsApi.teams().catch(() => []),
      ratingsApi.people().catch(() => []),
    ]),
  );
  const teamRatings = new Map(
    (quick.data?.[0] ?? []).map((r) => [r.team.id, r]),
  );
  const personRatings = new Map(
    (quick.data?.[1] ?? []).map((r) => [r.user_id, r]),
  );
  const ratingColumn = (load.data?.[0].people ?? []).some((r) =>
    personRatings.has(r.user_id),
  );
  const nameOf = (u?: { name: string; name_en?: string }) =>
    u ? (lang === "en" && u.name_en ? u.name_en : u.name) : "-";
  // The teams and the people are the small planets round the Performance planet, and on a wide screen the page itself
  // (Yasser, 17 December 2026): the teams first, then each person coloured by how their work goes (late or stopped
  // tasks in the strong pink), the completion under the name and the numbers on the mouse. The table is still printed.
  const overview = load.data?.[0];
  const homeless = useMoonsHomeless();
  // While it loads the page is already laid out as sky (its bar at the bottom), so nothing jumps when the numbers come.
  const sky = !homeless && (load.state.status === "loading" ? true : !!overview && overview.teams.length + overview.people.length > 0);
  // The sky has three steps (Yasser, 17 December 2026: "after I press Performance it should have two, one for members
  // and one for teams"; 22 December: "I don't like those stars, change them": people are their pictures now): first two
  // small planets, Members and Teams; Members opens everyone as pictures; Teams opens the teams as small planets, and a
  // team opens its own members the same way. Each step is in the address, so the back arrow returns to the one before.
  const [skyStep, setSkyStep] = useQueryParam<"" | "members" | "teams">(
    "sky",
    "",
    ["", "members", "teams"],
  );
  const [teamParam, setTeamParam] = useQueryParam("team", "");
  const openTeam = overview?.teams.find((t) => String(t.team_id) === teamParam);
  const teamMoon = (t: TeamPerf) => {
    const note = `${tr("فريق", "Team")} · ${pct(t.completion)}`;
    const lines = [
      tr(`مخطَّط: ${pct(t.planned)}`, `Planned: ${pct(t.planned)}`),
      tr(
        `منجزة ${num(t.done)} · متبقية ${num(t.left)}`,
        `${t.done} done · ${t.left} left`,
      ),
      ...(t.late + t.blocked > 0
        ? [
            tr(
              `متأخرة ${num(t.late)} · متوقفة ${num(t.blocked)}`,
              `${t.late} late · ${t.blocked} blocked`,
            ),
          ]
        : []),
    ];
    return {
      key: `team-${t.team_id}`,
      label: lang === "en" && t.name_en ? t.name_en : t.name,
      href: `/teams/${t.team_id}`,
      tone: 3,
      note,
      card: {
        kicker: tr(`فريق · ${t.members} أعضاء`, `Team · ${t.members} people`),
        progress: {
          value: t.completion,
          planned: t.planned,
          label: tr(
            `الإنجاز · المخطط ${pct(t.planned)}`,
            `Done · planned ${pct(t.planned)}`,
          ),
        },
        stats: [
          { label: tr("منجزة", "Done"), value: num(t.done) },
          { label: tr("متبقية", "Left"), value: num(t.left) },
          {
            label: tr("متأخرة", "Late"),
            value: num(t.late),
            tone: t.late > 0 ? ("bad" as const) : undefined,
          },
          {
            label: tr("متوقفة", "Blocked"),
            value: num(t.blocked),
            tone: t.blocked > 0 ? ("bad" as const) : undefined,
          },
        ],
        rows:
          teamRatings.get(t.team_id)?.ratings?.average != null
            ? [
                {
                  label: tr("متوسط التقييم", "Average rating"),
                  value: `★ ${teamRatings.get(t.team_id)!.ratings!.average!.toFixed(1)}`,
                },
              ]
            : [],
      },
      hint: ` ${note}. ${lines.join(". ")}`,
    };
  };
  const personMoon = (r: PersonPerf) => {
    const note = pct(r.completion);
    const lines = [
      tr(
        `مسندة ${num(r.assigned)} · منجزة ${num(r.done)}`,
        `${r.assigned} assigned · ${r.done} done`,
      ),
      ...(r.on_time !== null
        ? [tr(`في الموعد: ${pct(r.on_time)}`, `On time: ${pct(r.on_time)}`)]
        : []),
      ...(r.late + r.blocked > 0
        ? [
            tr(
              `متأخرة ${num(r.late)} · متوقفة ${num(r.blocked)}`,
              `${r.late} late · ${r.blocked} blocked`,
            ),
          ]
        : []),
    ];
    const u = people.get(r.user_id);
    const q = personRatings.get(r.user_id);
    return {
      key: `person-${r.user_id}`,
      // Their picture with their progress as a ring round it (Yasser, 22 December 2026: "I don't like those stars").
      look: "avatar" as const,
      face: { src: u?.avatar_url || undefined, letter: initialOf(nameOf(u)), id: r.user_id },
      ring: { value: r.completion, late: r.late + r.blocked > 0 },
      label: nameOf(u),
      href: `/performance/${r.user_id}`,
      tone: r.late + r.blocked > 0 ? 1 : r.completion >= 0.75 ? 5 : 2,
      note,
      card: {
        kicker: u?.title || tr("موظف", "Person"),
        chips: [
          ...(r.late + r.blocked > 0
            ? [
                {
                  text: tr("يحتاج متابعة", "Needs follow-up"),
                  tone: "bad" as const,
                },
              ]
            : r.completion >= 0.75
              ? [{ text: tr("ممتاز", "Doing well"), tone: "ok" as const }]
              : []),
          ...(q?.can_rate
            ? [
                {
                  text: tr("تستطيع تقييمه", "You can rate"),
                  tone: "info" as const,
                },
              ]
            : []),
        ],
        progress: { value: r.completion, label: tr("الإنجاز", "Done") },
        stats: [
          { label: tr("مسندة", "Assigned"), value: num(r.assigned) },
          { label: tr("منجزة", "Done"), value: num(r.done) },
          {
            label: tr("متأخرة", "Late"),
            value: num(r.late),
            tone: r.late > 0 ? ("bad" as const) : undefined,
          },
          {
            label: tr("متوقفة", "Blocked"),
            value: num(r.blocked),
            tone: r.blocked > 0 ? ("bad" as const) : undefined,
          },
        ],
        rows: [
          {
            label: tr("في الموعد", "On time"),
            value: r.on_time === null ? "-" : pct(r.on_time),
          },
          ...(q?.ratings.average != null
            ? [
                {
                  label: tr("متوسط التقييم", "Average rating"),
                  value: `★ ${q.ratings.average.toFixed(1)}`,
                },
              ]
            : []),
        ],
      },
      hint: ` ${note}. ${lines.join(". ")}`,
    };
  };
  const avg = (xs: number[]) =>
    xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : 0;
  const moons = !overview
    ? []
    : openTeam
      ? overview.people
          .filter((r) => r.team_id === openTeam.team_id)
          .map(personMoon)
      : skyStep === "members"
        ? rowItems.map(personMoon)
        : skyStep === "teams"
          ? teamItems.map((t) => ({
              ...teamMoon(t),
              href: `/performance?sky=teams&team=${t.team_id}`,
            }))
          : [
              {
                key: "members",
                label: tr("الأعضاء", "Members"),
                href: "/performance?sky=members",
                tone: 2,
                note: tr(
                  arN(overview.people.length, W.person),
                  `${num(overview.people.length)} people`,
                ),
                card: {
                  kicker: tr("كل الأشخاص", "Everyone"),
                  progress: {
                    value: avg(overview.people.map((r) => r.completion)),
                    label: tr("متوسط الإنجاز", "Average done"),
                  },
                  stats: [
                    {
                      label: tr("أشخاص", "People"),
                      value: num(overview.people.length),
                    },
                    {
                      label: tr("يحتاجون متابعة", "Need follow-up"),
                      value: num(
                        overview.people.filter((r) => r.late + r.blocked > 0)
                          .length,
                      ),
                      tone: overview.people.some((r) => r.late + r.blocked > 0)
                        ? ("bad" as const)
                        : undefined,
                    },
                  ],
                  text: tr(
                    "اضغط لترى كل شخص وإنجازه.",
                    "Press to see each person and their progress.",
                  ),
                },
              },
              {
                key: "teams",
                label: tr("الفرق", "Teams"),
                href: "/performance?sky=teams",
                tone: 3,
                note: tr(
                  arN(overview.teams.length, W.team),
                  `${num(overview.teams.length)} teams`,
                ),
                card: {
                  kicker: tr("كل الفرق", "Every team"),
                  progress: {
                    value: avg(overview.teams.map((t) => t.completion)),
                    label: tr("متوسط الإنجاز", "Average done"),
                  },
                  stats: [
                    {
                      label: tr("فرق", "Teams"),
                      value: num(overview.teams.length),
                    },
                    {
                      label: tr("متأخرة", "Late"),
                      value: num(
                        overview.teams.reduce((n, t) => n + t.late, 0),
                      ),
                    },
                  ],
                  text: tr(
                    "اضغط لترى الفرق، ثم فريقاً لترى أعضاءه.",
                    "Press to see the teams, then a team to see its members.",
                  ),
                },
              },
            ];
  useGalaxyMoons(
    overview
      ? {
          label: openTeam
            ? tr(
                `أعضاء ${openTeam.name}`,
                `${openTeam.name_en || openTeam.name}'s members`,
              )
            : skyStep === "members"
              ? tr("أداء الموظفين", "People's performance")
              : skyStep === "teams"
                ? tr("أداء الفرق", "Teams' performance")
                : tr("الأداء", "Performance"),
          fill: sky,
          moons,
        }
      : null,
  );
  // Where the sky is now, as a short path in the dock: Performance › Teams › a team (each step can be pressed).
  const crumbs: { label: string; go?: () => void }[] = [
    {
      label: tr("الأداء", "Performance"),
      go:
        skyStep || openTeam
          ? () => (setTeamParam(""), setSkyStep(""))
          : undefined,
    },
    ...(skyStep === "members" ? [{ label: tr("الأعضاء", "Members") }] : []),
    ...(skyStep === "teams"
      ? [
          {
            label: tr("الفرق", "Teams"),
            go: openTeam ? () => setTeamParam("") : undefined,
          },
        ]
      : []),
    ...(openTeam
      ? [
          {
            label:
              lang === "en" && openTeam.name_en
                ? openTeam.name_en
                : openTeam.name,
          },
        ]
      : []),
  ];
  return (
    <div
      className={cn(
        "mx-auto flex w-full max-w-6xl flex-col gap-5",
        sky && "sky-page",
      )}
    >
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className={cn("flex flex-col gap-1", sky && "md:sr-only")}>
          <h1 className="text-2xl font-semibold">
            {tr("الأداء", "Performance")}
          </h1>
          <p className="text-sm text-muted">
            {tr(
              "أرقام يحسبها النظام من المهام، وتقييمات المسؤول المباشر.",
              "Numbers the system counts from the tasks, and the direct manager's reviews.",
            )}
          </p>
        </div>
        <div className="sky-dock flex flex-wrap items-center gap-2">
          {sky && (
            <nav
              aria-label={tr(
                "أين أنت في الأداء",
                "Where you are in Performance",
              )}
              className="gx-crumbs max-md:hidden"
            >
              {crumbs.map((c, k) => (
                <span key={k} className="inline-flex items-center gap-1.5">
                  {k > 0 && (
                    <span aria-hidden="true" className="text-faint">
                      {tr("‹", "›")}
                    </span>
                  )}
                  {c.go ? (
                    <button type="button" onClick={c.go} className="gx-crumb">
                      {c.label}
                    </button>
                  ) : (
                    <span aria-current="location" className="gx-crumb is-here">
                      {c.label}
                    </span>
                  )}
                </span>
              ))}
            </nav>
          )}
          <PeriodPicker value={period} onChange={setPeriod} today={today} />
          <ButtonLink href="/performance/criteria" variant="secondary" pill>
            <SlidersHorizontal size={15} aria-hidden="true" />
            {tr("معايير التقييم", "Review criteria")}
          </ButtonLink>
          <PrintButton target={() => null} />
        </div>
      </div>

      {load.state.status === "loading" && !load.data && (
        <LoadingBlock>
          <Skeleton className="h-72" />
        </LoadingBlock>
      )}
      {load.state.status === "error" && (
        <ErrorBox error={load.state.error} onRetry={load.reload} />
      )}

      {load.data && (
        <>
          {load.data[0].teams.length > 0 && (
            <section ref={teamTop} aria-labelledby="teams-perf" className="sky-only-phone grid gap-3 md:grid-cols-2">
              <h2 id="teams-perf" className="sr-only">
                {tr("أداء الفرق", "Team performance")}
              </h2>
              {teamItems.map((t) => {
                const rated = teamRatings.get(t.team_id);
                const teamName =
                  lang === "en" && t.name_en ? t.name_en : t.name;
                return (
                  // The whole card opens the team's page; its average and "Rate" sit above that link.
                  <article
                    key={t.team_id}
                    className="relative flex flex-col gap-2 rounded-xl border border-line bg-card p-4 text-sm transition-colors focus-within:border-accent hover:border-accent"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="flex flex-wrap items-center gap-x-3 gap-y-1">
                        <Link
                          href={`/teams/${t.team_id}`}
                          dir="auto"
                          className="font-bold after:absolute after:inset-0 after:rounded-xl hover:underline"
                        >
                          {teamName}
                        </Link>
                        {rated?.ratings && (
                          <AverageMark
                            summary={rated.ratings}
                            href={`/teams/${t.team_id}#ratings`}
                          />
                        )}
                      </span>
                      <span className="flex items-center gap-2">
                        <span className="text-muted">
                          {tr(
                            `${arN(t.members, W.member)}`,
                            `${t.members} people`,
                          )}
                        </span>
                        {rated?.can_rate && (
                          <RateButton
                            target={{
                              subject: { type: "team", id: t.team_id },
                              name: teamName,
                            }}
                            onSaved={quick.reload}
                          />
                        )}
                      </span>
                    </div>
                    <ProgressBar
                      value={t.completion}
                      planned={t.planned}
                      label={tr(
                        `إنجاز ${t.name}`,
                        `${t.name_en ?? t.name} done`,
                      )}
                    />
                    <p className="text-xs text-muted">
                      {tr(
                        `الإنجاز ${pct(t.completion)} مقابل ${pct(t.planned)} مخطَّطاً · منجزة ${num(t.done)} · متبقية ${num(t.left)} · متأخرة ${num(t.late)} · متوقفة ${num(t.blocked)}`,
                        `${pct(t.completion)} done of ${pct(t.planned)} planned · ${t.done} done · ${t.left} left · ${t.late} late · ${t.blocked} blocked`,
                      )}
                    </p>
                  </article>
                );
              })}
            </section>
          )}
          <div className={cn("sky-pager", skyStep !== "teams" && "sky-pager-off")}>{teamPager}</div>

          {load.data[0].people.length === 0 ? (
            <Empty
              title={tr("لا أحد في قائمتك", "Nobody in your list")}
              body={tr(
                "يظهر هنا الأشخاص الذين تتابع أداءهم.",
                "The people whose work you follow show here.",
              )}
            />
          ) : (
            <div ref={rowTop} className="sky-only-phone overflow-x-auto rounded-xl border border-line bg-card">
              <table className="w-full text-sm">
                <caption className="sr-only">
                  {tr("أداء الموظفين", "People's performance")}
                </caption>
                <thead className="border-b border-line">
                  <tr>
                    <th className={th}>{tr("الموظف", "Person")}</th>
                    <th className={th}>{tr("مسندة", "Assigned")}</th>
                    <th className={th}>{tr("منجزة", "Done")}</th>
                    <th className={th}>{tr("الإنجاز", "Completion")}</th>
                    <th className={th}>{tr("في الموعد", "On time")}</th>
                    <th className={th}>{tr("متأخرة", "Late")}</th>
                    <th className={th}>{tr("متوقفة", "Blocked")}</th>
                    {ratingColumn && (
                      <th className={th}>{tr("التقييم", "Rating")}</th>
                    )}
                  </tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {rowItems.map((r) => {
                    const u = people.get(r.user_id);
                    return (
                      // The whole row opens the person (the name is the link, stretched over the row).
                      <tr key={r.user_id} className="relative hover:bg-card-2">
                        <td className={td}>
                          <Link
                            href={`/performance/${r.user_id}`}
                            className="flex items-center gap-2 font-medium after:absolute after:inset-0 hover:underline"
                          >
                            {u && <Avatar user={u} size="sm" />}
                            {nameOf(u)}
                          </Link>
                        </td>
                        <td className={cn(td, "num")}>{num(r.assigned)}</td>
                        <td className={cn(td, "num")}>{num(r.done)}</td>
                        <td className={cn(td, "num")}>{pct(r.completion)}</td>
                        <td className={cn(td, "num")}>
                          {r.on_time === null ? "-" : pct(r.on_time)}
                        </td>
                        <td
                          className={cn(
                            td,
                            "num",
                            r.late > 0 && "font-semibold text-danger",
                          )}
                        >
                          {num(r.late)}
                        </td>
                        <td className={cn(td, "num")}>{num(r.blocked)}</td>
                        {ratingColumn && (
                          <td className={td}>
                            {(() => {
                              const q = personRatings.get(r.user_id);
                              if (!q) return null;
                              return (
                                <span className="flex items-center gap-2">
                                  <AverageMark
                                    summary={q.ratings}
                                    href={
                                      q.ratings.count > 0
                                        ? `/performance/${r.user_id}#ratings`
                                        : undefined
                                    }
                                  />
                                  {q.can_rate && (
                                    <RateButton
                                      target={{
                                        subject: {
                                          type: "person",
                                          id: r.user_id,
                                        },
                                        name: nameOf(u),
                                      }}
                                      onSaved={quick.reload}
                                    />
                                  )}
                                </span>
                              );
                            })()}
                          </td>
                        )}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
          <div className={cn("sky-pager", skyStep !== "members" && "sky-pager-off")}>{rowPager}</div>
        </>
      )}
      {/* Fixed words, there from the first paint (they don't wait for the numbers). */}
      <p className="sky-only-phone text-xs text-faint">
        {tr(
          "الأرقام وحدها لا تكفي للحكم على الأداء: التقييم يجمعها مع تقدير المسؤول لجودة العمل والتعاون، بمعايير تعتمدها الإدارة.",
          "Numbers alone don't judge performance: a review adds the manager's view of quality and teamwork, with criteria the management approves.",
        )}
      </p>
    </div>
  );
}
