"use client";

import { CalendarRange, SlidersHorizontal, TrendingUp, Users, UsersRound } from "lucide-react";
import { useMemo, useState } from "react";
import { authApi } from "@/features/auth";
import { canSeePeoplePerf, CriteriaDetails, performanceApi } from "@/features/performance";
import { ratingsApi } from "@/features/ratings";
import { canSeeTeam, takesWork } from "@/shared/lib/access";
import { useFmt } from "@/shared/lib/i18n";
import { useUser } from "@/shared/lib/session";
import { useRoleName } from "@/shared/lib/site";
import { useLoad } from "@/shared/lib/use-load";
import { today as todayIso } from "@/shared/lib/utils";
import { MapWindow, type MapLevel, type MapNode } from "@/shared/ui";
import { personFace } from "../faces";
import { orNothing } from "../failed";
import { useLevels, useMap, type BranchProps } from "../map-context";
import { byTeam, GROUP_FROM, groupNode, inPeriod, NO_TEAM, periodKeyOf, periodName, periodOf, periodQuery, PERIODS, teamKeyOf, troubledFirst, workerNode } from "../people";
import { withQuery } from "../place";
import { PersonPart } from "./person-part";

const HOME = "/performance";

/**
 * Performance on the map: the people this person follows, each with their finished work as the ring round their picture,
 * and red only for what is late or stopped now. An employee has their own work here at once.
 */
export function PerformanceBranch({ node }: BranchProps) {
  const me = useUser();
  const { tr } = useFmt();
  // Not in this person's menu (the system admin, from a link): it still has its name and picture.
  const named = useMemo<MapNode>(() => (node.label ? node : { ...node, label: tr("الأداء", "Performance"), face: <TrendingUp /> }), [node, tr]);
  return canSeePeoplePerf(me) ? <People node={named} /> : <Own node={named} />;
}

/** The person's own performance, on the section's own node: their open tasks round it, the numbers in the window. */
function Own({ node }: BranchProps) {
  const { here, go } = useMap();
  const { tr } = useFmt();
  const me = useUser();
  const roleName = useRoleName();
  const today = todayIso();
  const load = useLoad(() => authApi.users());
  const users = load.data ?? [];
  const asked = Number(/^\/performance\/(\d+)/.exec(here.path)?.[1]) || me.id;
  const other = asked !== me.id;
  const team = me.team_id;
  const own = useMemo<MapNode[]>(
    () => (team && !other ? [{ key: "my-team", label: tr("فريقي", "My team"), href: `/teams/${team}`, note: tr("زملائي وتقييماتنا", "People and ratings"), weight: 0.35, face: <UsersRound />, keep: true }] : []),
    [team, other, tr],
  );
  const waiting = useMemo<MapLevel[]>(
    () => [{ node: { ...node, href: HOME }, nodes: [], state: load.state.status === "ready" ? "ready" : load.state.status, retry: load.reload, empty: other ? tr("هذا الأداء يراه صاحبه ومسؤوله المباشر.", "Only the person and their direct manager see this.") : undefined }],
    [node, load.state.status, load.reload, other, tr],
  );
  if (!load.data || other) return <Levels levels={waiting} />;
  return (
    <PersonPart
      depth={1}
      node={node}
      person={users.find((u) => u.id === me.id) ?? me}
      href={withQuery(here, { open: null })}
      users={users}
      period={periodOf(here, today)}
      onPeriod={(p) => go(withQuery(here, periodQuery(p, today)))}
      job={roleName(me)}
      own={own}
    />
  );
}

function Levels({ levels }: { levels: MapLevel[] }) {
  useLevels(1, levels);
  return null;
}

/**
 * The people, by their teams when they are many. The period the numbers are for is a node of its own, kept in the
 * address, so the list and an open person always speak of the same days.
 */
function People({ node }: BranchProps) {
  const { here, go } = useMap();
  const f = useFmt();
  const { tr } = f;
  const me = useUser();
  const roleName = useRoleName();
  const today = todayIso();
  const { from, to } = periodOf(here, today);
  const period = useMemo(() => ({ from, to }), [from, to]);
  const load = useLoad(async () => {
    const [counted, now, users, teams, rated] = await Promise.all([
      performanceApi.overview(period),
      orNothing(performanceApi.overview({ from: today, to: today }), null),
      authApi.users(),
      orNothing(ratingsApi.teams(), []),
      orNothing(ratingsApi.people(), []),
    ]);
    return {
      ...counted,
      everyone: users,
      users: new Map(users.map((u) => [u.id, u])),
      now: new Map(now?.people.map((p) => [p.user_id, p])),
      nowTeams: new Map(now?.teams.map((t) => [t.team_id, t])),
      perfOf: new Map(counted.teams.map((t) => [t.team_id, t])),
      names: new Map(teams.map((t) => [t.team.id, t.team])),
      rated: new Map(rated.map((r) => [r.user_id, r.ratings])),
    };
  }, [period, today]);
  const data = load.data;

  const id = Number(/^\/performance\/(\d+)/.exec(here.path)?.[1]) || null;
  const criteria = here.path === `${HOME}/criteria`;
  const choosing = here.query.get("choose") === "period";
  const person = id ? data?.users.get(id) : undefined;
  const many = (data?.people.length ?? 0) > GROUP_FROM;
  // The team it is about: asked for, or (when the people are under their teams) the open person's own.
  const inTeam = here.query.get("team") ?? (many && person && person.id !== me.id ? teamKeyOf(person) : null);
  const teams = !!inTeam || here.query.get("sky") === "teams";

  const levels = useMemo<MapLevel[]>(() => {
    const state = load.state.status;
    const everyone = troubledFirst(data?.people ?? [], data?.now ?? new Map());
    const workers = (list: typeof everyone, team?: string) =>
      list.flatMap((p) => {
        const u = data?.users.get(p.user_id);
        return u ? [workerNode(u, p, data?.now.get(u.id), data?.rated.get(u.id), inPeriod(here, `${HOME}/${u.id}`, { team: team ?? null }), f)] : [];
      });
    const groups = byTeam(everyone, (p) => teamKeyOf(data?.users.get(p.user_id))).map((g) => {
      const teamId = Number(g.key) || 0;
      const team = data?.names.get(teamId) ?? (data?.perfOf.has(teamId) ? { id: teamId, name: data.perfOf.get(teamId)!.name, name_en: data.perfOf.get(teamId)!.name_en } : null);
      return { ...g, node: groupNode(team, g.rows.length, data?.perfOf.get(teamId), data?.nowTeams.get(teamId), inPeriod(here, HOME, { team: g.key }), f) };
    });

    const nodes: MapNode[] = many ? groups.map((g) => g.node) : workers(everyone);
    // Their own numbers: not one of the people they follow.
    if (takesWork(me) && me.role !== "ceo") nodes.push({ key: `u${me.id}`, label: tr("أدائي", "My performance"), href: inPeriod(here, `${HOME}/${me.id}`), weight: 0.35, face: personFace(me, f.lang), photo: true, person: me.id, keep: true });
    const sorted: MapNode = { key: "teams", label: tr("حسب الفريق", "By team"), href: inPeriod(here, HOME, { sky: "teams" }), weight: 0.3, face: <Users />, keep: true };
    if (!many && groups.some((g) => g.key !== NO_TEAM)) nodes.push(sorted);
    const chosen = periodKeyOf(period, today);
    const when: MapNode = { key: "period", label: periodName(chosen, f), href: inPeriod(here, HOME, { choose: "period" }), note: tr("غيّر الفترة", "Change the period"), weight: 0.3, face: <CalendarRange />, keep: true };
    const rules: MapNode = { key: "criteria", label: tr("معايير التقييم", "Review criteria"), href: `${HOME}/criteria`, weight: 0.3, face: <SlidersHorizontal />, keep: true };
    nodes.push(when, rules);

    const first: MapLevel = { node: { ...node, href: inPeriod(here, HOME) }, nodes, state, retry: load.reload, empty: tr("لا أحد في قائمتك بعد. يظهر هنا من تتابع عملهم.", "Nobody in your list yet. The people whose work you follow show here.") };
    if (criteria) return [first];
    if (choosing)
      return [
        first,
        {
          node: when,
          nodes: PERIODS.map((k) => ({ key: k, label: periodName(k, f), href: k === "d90" ? HOME : `${HOME}?period=${k}`, note: k === chosen ? tr("المختارة الآن", "Chosen now") : undefined, weight: k === chosen ? 0.8 : 0.5, face: k === "d30" ? "30" : k === "d90" ? "90" : today.slice(0, 4) })),
          state: "ready",
        },
      ];
    const path = [first];
    if (teams && !many) path.push({ node: sorted, nodes: groups.map((g) => g.node), state, empty: tr("لا فرق هنا بعد.", "No teams here yet.") });
    if (inTeam) {
      const group = groups.find((g) => g.key === inTeam);
      const about = Number(inTeam) || 0;
      const inside = workers(group?.rows ?? [], inTeam);
      if (about && canSeeTeam(me, { id: about })) inside.push({ key: "about-team", label: tr("عن الفريق", "The team"), href: `/teams/${about}`, note: tr("الأعضاء والتقييمات", "People and ratings"), weight: 0.3, face: <UsersRound />, keep: true });
      path.push({ node: group?.node ?? { key: `g${inTeam}`, label: tr("فريق", "Team"), weight: 0.5 }, nodes: inside, state, retry: load.reload, empty: tr("لا أحد من هذا الفريق في قائمتك.", "Nobody of this team is in your list.") });
    }
    if (id && !person) path.push({ node: { key: `u${id}`, label: tr("شخص", "Person"), weight: 0.6 }, nodes: [], state, retry: load.reload, empty: tr("لم نجد هذا الشخص.", "This person was not found.") });
    return path;
  }, [data, load.state.status, load.reload, node, here, me, many, teams, inTeam, id, person, criteria, choosing, period, today, f, tr]);
  useLevels(1, levels);

  const own = useMemo(() => {
    if (!person || !data) return undefined;
    const perf = data.people.find((p) => p.user_id === person.id);
    const node = workerNode(person, perf, data.now.get(person.id), data.rated.get(person.id), "", f);
    return person.id === me.id ? { ...node, label: tr("أدائي", "My performance"), note: undefined } : node;
  }, [person, data, me.id, f, tr]);

  if (criteria) return <Criteria />;
  if (!person || !own || !data) return null;
  return (
    <PersonPart
      key={person.id}
      depth={1 + levels.length}
      node={own}
      person={person}
      href={inPeriod(here, `${HOME}/${person.id}`, { team: here.query.get("team") })}
      back={levels[levels.length - 1].node.href}
      users={data.everyone}
      period={period}
      onPeriod={(p) => go(withQuery(here, periodQuery(p, today)))}
      job={roleName(person)}
    />
  );
}

/** What a periodic review counts: each criterion is a node as big as its weight; the window explains and (the CEO) changes them. */
function Criteria() {
  const f = useFmt();
  const { tr, lang } = f;
  const load = useLoad(() => performanceApi.criteria());
  const [shut, setShut] = useState(false);
  const levels = useMemo<MapLevel[]>(() => {
    const show = () => setShut(false);
    return [
      {
        node: { key: "criteria", label: tr("معايير التقييم", "Review criteria"), href: `${HOME}/criteria`, weight: 0.5 },
        nodes: (load.data?.items ?? []).map((c) => ({
          key: `c${c.id}`,
          label: lang === "en" ? c.name_en : c.name,
          note: c.kind === "auto" ? tr("يُحسب من المهام", "Counted from tasks") : tr("يقيّمه المسؤول", "The manager scores it"),
          weight: Math.min(1, 0.2 + c.weight / 50),
          face: `${c.weight}%`,
          press: show,
        })),
        state: load.state.status,
        retry: load.reload,
        empty: tr("لا معايير بعد.", "No criteria yet."),
        again: show,
      },
    ];
  }, [load.data, load.state.status, load.reload, lang, tr]);
  useLevels(2, levels);
  if (shut || !load.data) return null;
  return (
    <MapWindow title={tr("كيف تُحسب درجة التقييم", "How a review is scored")} onClose={() => setShut(true)}>
      <CriteriaDetails criteria={load.data} />
    </MapWindow>
  );
}
