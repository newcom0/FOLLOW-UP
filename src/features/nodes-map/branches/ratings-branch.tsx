"use client";

import { ScrollText, Star, Trophy, Users } from "lucide-react";
import { useCallback, useMemo, useState } from "react";
import { authApi } from "@/features/auth";
import { canSeeRatingsLog, LeaderboardList, leaderboard, RatingDialog, RatingsLog, ratingsApi, type PersonRatingRow, type RankWindow, type RatedSubject, type RatingTarget, type SubjectType, type TeamListRow } from "@/features/ratings";
import type { User } from "@/shared/api/types";
import { arN, enN, W } from "@/shared/lib/count-words";
import { useFmt } from "@/shared/lib/i18n";
import { useUser } from "@/shared/lib/session";
import { useLoad } from "@/shared/lib/use-load";
import { Choices, ErrorBox, LoadingBlock, MapWindow, NearNode, Select, Skeleton, type MapLevel, type MapNode } from "@/shared/ui";
import { nameOf } from "../faces";
import { useAsked, useLevels, useMap, type BranchProps } from "../map-context";
import { byTeam, GROUP_FROM, longestFirst, NO_TEAM, rateNode, teamKeyOf, waits } from "../people";
import { withQuery } from "../place";

const HOME = "/ratings";
const WINDOWS: { key: RankWindow; ar: string; en: string }[] = [
  { key: "week", ar: "هذا الأسبوع", en: "This week" },
  { key: "month", ar: "هذا الشهر", en: "This month" },
  { key: "half", ar: "آخر 6 أشهر", en: "Last 6 months" },
  { key: "all", ar: "كل الوقت", en: "All time" },
];

interface Rows {
  people: PersonRatingRow[];
  teams: TeamListRow[];
  users: User[];
}

/**
 * The ratings on the map, for the CEO and the monitoring officer: everyone who can be rated, the ones waiting longest
 * first and bigger (by team when they are many), a press opens the form beside them. The teams are under a node of
 * their own (`?for=team`); the leaderboard and the log are windows (`?open=board`, `?open=log`).
 */
export function RatingsBranch({ node }: BranchProps) {
  const { here, go } = useMap();
  const f = useFmt();
  const { tr } = f;
  const me = useUser();
  const allowed = canSeeRatingsLog(me);
  const load = useLoad<Rows>(async () => {
    if (!allowed) return { people: [], teams: [], users: [] };
    const [people, teams, users] = await Promise.all([ratingsApi.people(), ratingsApi.teams(), authApi.users()]);
    return { people, teams, users };
  }, [allowed]);
  const data = load.data;
  // The node its form stands beside, and who is rated.
  const [rating, setRating] = useAsked();
  const [target, setTarget] = useState<RatingTarget>();
  const rate = useCallback(
    (at: string, who: RatingTarget) => {
      setTarget(who);
      setRating(at);
    },
    [setRating],
  );
  const q = here.query;
  const open = q.get("open") === "board" || q.get("open") === "log" ? (q.get("open") as "board" | "log") : null;
  const part = open ? null : q.get("for") === "team" ? "teams" : q.get("team");

  const levels = useMemo<MapLevel[]>(() => {
    const now = new Date();
    const state = load.state.status;
    const users = new Map((data?.users ?? []).map((u) => [u.id, u]));
    const teamOf = (row: TeamListRow, at = `t${row.team.id}`) => {
      const memberIds = (data?.users ?? []).filter((u) => u.active && u.team_id === row.team.id).map((u) => u.id);
      return () => rate(at, { subject: { type: "team", id: row.team.id }, name: nameOf(row.team, f.lang), memberIds });
    };
    const waiting = longestFirst((data?.people ?? []).filter((r) => r.can_rate && users.has(r.user_id)).map((r) => ({ row: r, user: users.get(r.user_id)!, last: r.ratings.last?.created_at })));
    const personNode = ({ row, user }: (typeof waiting)[number]) =>
      rateNode({ user }, row.ratings, now, () => rate(`u${user.id}`, { subject: { type: "person", id: user.id }, name: nameOf(user, f.lang), memberIds: [user.id] }), f);
    const groups = byTeam(waiting, (w) => teamKeyOf(w.user)).map((g) => {
      const row = data?.teams.find((t) => String(t.team.id) === g.key);
      const left = g.rows.filter((w) => waits(w.last, now)).length;
      const node: MapNode = {
        key: `g${g.key}`,
        label: row ? nameOf(row.team, f.lang) : tr("بلا فريق", "No team"),
        href: `${HOME}?team=${g.key}`,
        note: left ? tr(left === 1 ? "شخص ينتظر تقييماً" : left === 2 ? "شخصان ينتظران" : `${left} بانتظار تقييم`, `${left} waiting`) : tr("قُيِّموا حديثاً", "Rated lately"),
        weight: Math.min(1, 0.45 + left / 20),
        face: String(g.rows.length),
        hint: tr(arN(g.rows.length, W.person), enN(g.rows.length, W.person)),
      };
      return { ...g, row, node };
    });

    const rateable = longestFirst((data?.teams ?? []).filter((r) => r.can_rate).map((r) => ({ row: r, last: r.ratings?.last?.created_at })));
    const teams: MapNode = { key: "teams", label: tr("قيّم فريقاً", "Rate a team"), href: `${HOME}?for=team`, weight: 0.4, face: <Users />, keep: true };
    const board: MapNode = { key: "board", label: tr("الأعلى تقييماً", "Top rated"), href: `${HOME}?open=board`, weight: 0.35, face: <Trophy />, keep: true };
    const log: MapNode = { key: "log", label: tr("سجل التقييمات", "Ratings log"), href: `${HOME}?open=log`, weight: 0.35, face: <ScrollText />, keep: true };
    const nodes = waiting.length > GROUP_FROM ? groups.map((g) => g.node) : waiting.map(personNode);
    if (rateable.length) nodes.push(teams);
    if (allowed) nodes.push(board, log);
    const first: MapLevel = {
      node: { ...node, label: node.label || tr("التقييمات", "Ratings"), face: node.face ?? <Star />, href: HOME },
      nodes,
      state,
      retry: load.reload,
      empty: allowed ? tr("لا أحد لتقييمه بعد.", "Nobody to rate yet.") : tr("التقييمات للمدير التنفيذي ومسؤول المتابعة.", "The ratings are for the CEO and the monitoring officer."),
    };
    if (open) return [first, { node: open === "board" ? board : log, nodes: [], state: "ready" }];
    if (part === "teams") return [first, { node: teams, nodes: rateable.map(({ row }) => rateNode({ team: row.team }, row.ratings, now, teamOf(row), f)), state, empty: tr("لا فرق بعد.", "No teams yet.") }];
    if (part) {
      const group = groups.find((g) => g.key === part);
      const inside = (group?.rows ?? []).map(personNode);
      if (group?.row?.can_rate) inside.push({ key: "rate-team", label: tr("قيّم الفريق كله", "Rate the whole team"), weight: 0.35, face: <Star />, look: "add", keep: true, press: teamOf(group.row, "rate-team") });
      return [first, { node: group?.node ?? { key: `g${part}`, label: tr("فريق", "Team"), weight: 0.5 }, nodes: inside, state, empty: tr("لا أحد لتقييمه في هذا الفريق.", "Nobody to rate in this team.") }];
    }
    return [first];
  }, [data, load.state.status, load.reload, node, allowed, open, part, rate, f, tr]);
  useLevels(1, levels);

  return (
    <>
      <NearNode node={rating ?? undefined}>{rating && target && <RatingDialog target={target} onClose={() => setRating(null)} />}</NearNode>
      {open && data && allowed && (
        <MapWindow title={open === "board" ? tr("الأعلى تقييماً", "Top rated") : tr("سجل التقييمات", "Ratings log")} onClose={() => go(HOME)}>
          <Written key={open} show={open} rows={data} />
        </MapWindow>
      )}
    </>
  );
}

/** What was written so far: the leaderboard made from it, or the log itself. */
function Written({ show, rows }: { show: "board" | "log"; rows: Rows }) {
  const { here, go } = useMap();
  const { tr, lang } = useFmt();
  const me = useUser();
  const load = useLoad(() => ratingsApi.log());
  const subjects = useMemo(() => {
    const users = new Map(rows.users.map((u) => [u.id, u]));
    const all = new Map<string, RatedSubject>();
    for (const r of rows.people) {
      const u = users.get(r.user_id);
      if (u) all.set(`person-${u.id}`, { id: u.id, name: nameOf(u, lang), person: u, href: `/performance/${u.id}`, canRate: r.can_rate, memberIds: [u.id], group: teamKeyOf(u) });
    }
    for (const r of rows.teams) all.set(`team-${r.team.id}`, { id: r.team.id, name: nameOf(r.team, lang), href: `/teams/${r.team.id}`, canRate: r.can_rate, memberIds: [] });
    return { all, users };
  }, [rows, lang]);
  if (load.state.status === "error") return <ErrorBox error={load.state.error} onRetry={load.reload} />;
  if (!load.data)
    return (
      <LoadingBlock className="flex flex-col gap-3 pt-1">
        <Skeleton className="h-10" />
        <Skeleton className="h-16" />
        <Skeleton className="h-16" />
      </LoadingBlock>
    );
  if (show === "log") return <RatingsLog inWindow log={load.data} subjectOf={(r) => subjects.all.get(`${r.subject_type}-${r.subject_id}`)} raterOf={(id) => subjects.users.get(id)} resetOn={null} />;

  const q = here.query;
  const type: SubjectType = q.get("for") === "team" ? "team" : "person";
  const when = WINDOWS.find((w) => w.key === q.get("w"))?.key ?? "month";
  // Only the teams somebody is in; the choice is there when there is one to make.
  const groups = byTeam(rows.people, (r) => teamKeyOf(subjects.users.get(r.user_id))).map((g) => g.key);
  const team = type === "person" && groups.includes(q.get("team") ?? "") ? q.get("team")! : "";
  const teamName = (key: string) => (key === NO_TEAM ? tr("بلا فريق", "No team") : (subjects.all.get(`team-${key}`)?.name ?? key));
  const ranks = leaderboard(load.data, type, when, new Date()).filter((r) => {
    const s = subjects.all.get(`${type}-${r.subject_id}`);
    return !!s && (!team || s.group === team);
  });
  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center gap-2">
        <Choices<SubjectType>
          label={tr("من في القائمة", "Who is in the list")}
          items={[
            { key: "person", label: tr("الأشخاص", "People") },
            { key: "team", label: tr("الفرق", "Teams") },
          ]}
          value={type}
          onChange={(k) => go(withQuery(here, { for: k === "team" ? k : null, team: null }))}
        />
        <Select aria-label={tr("الفترة", "Period")} value={when} onChange={(e) => go(withQuery(here, { w: e.target.value === "month" ? null : e.target.value }))} className="h-10 w-auto">
          {WINDOWS.map((w) => (
            <option key={w.key} value={w.key}>
              {tr(w.ar, w.en)}
            </option>
          ))}
        </Select>
        {type === "person" && groups.length > 1 && (
          <Select aria-label={tr("الفريق", "Team")} value={team} onChange={(e) => go(withQuery(here, { team: e.target.value || null }))} className="h-10 w-auto">
            <option value="">{tr("كل الفرق", "All teams")}</option>
            {groups.map((g) => (
              <option key={g} value={g}>
                {teamName(g)}
              </option>
            ))}
          </Select>
        )}
      </div>
      {ranks.length ? (
        <LeaderboardList ranks={ranks} subjectOf={(id) => subjects.all.get(`${type}-${id}`)} mine={type === "person" ? me.id : (me.team_id ?? null)} resetOn={[type, when, team]} />
      ) : (
        <p className="py-4 text-sm text-muted">{tr("لا تقييمات في هذه الفترة بعد. اختر فترة أطول، أو قيّم أحداً الآن.", "No ratings in this period yet. Choose a longer one, or rate someone now.")}</p>
      )}
    </div>
  );
}
