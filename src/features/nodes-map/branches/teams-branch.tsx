"use client";

import { Hourglass, Users } from "lucide-react";
import { useMemo } from "react";
import { canManageTeams, TeamDialog } from "@/features/admin";
import { authApi } from "@/features/auth";
import { canSeePeoplePerf, performanceApi } from "@/features/performance";
import { ratingsApi } from "@/features/ratings";
import { useFmt } from "@/shared/lib/i18n";
import { useUser } from "@/shared/lib/session";
import { useLoad } from "@/shared/lib/use-load";
import { today as todayIso } from "@/shared/lib/utils";
import { NearNode, type MapLevel, type MapNode } from "@/shared/ui";
import { orNothing } from "../failed";
import { useAsked, useLevels, useMap, type BranchProps } from "../map-context";
import { lastRated, longestFirst, teamNode, waits } from "../people";
import { howMany } from "../words";
import { TeamPart } from "./team-part";

/**
 * The teams on the map: each is a node with how many people it has and its average rating, and an open one holds its
 * people (team-part.tsx). A new team is made in a small window beside its "+" node. `?show=waiting`: only the teams
 * nobody rated for a month.
 */
export function TeamsBranch({ node }: BranchProps) {
  const { here, go } = useMap();
  const f = useFmt();
  const { tr } = f;
  const me = useUser();
  const today = todayIso();
  const seesWork = canSeePeoplePerf(me);
  const load = useLoad(async () => {
    const [rows, users, work] = await Promise.all([
      ratingsApi.teams(),
      authApi.users(),
      // Only today: what is late or stopped now.
      seesWork ? orNothing(performanceApi.overview({ from: today, to: today }), null) : null,
    ]);
    return { rows, users, teams: new Map(work?.teams.map((t) => [t.team_id, t])), people: new Map(work?.people.map((p) => [p.user_id, p])) };
  }, [seesWork, today]);
  const [asked, setAsked] = useAsked<"new">();
  const id = Number(/^\/teams\/(\d+)/.exec(here.path)?.[1]) || null;
  const mayMake = canManageTeams(me);
  const waiting = !id && here.query.get("show") === "waiting";

  const nodes = useMemo(() => new Map((load.data?.rows ?? []).map((row) => [row.team.id, teamNode(row, load.data?.teams.get(row.team.id), f)])), [load.data, f]);
  const levels = useMemo<MapLevel[]>(() => {
    const rows = load.data?.rows ?? [];
    const now = new Date();
    const late = longestFirst(rows.filter((r) => r.can_rate && waits(r.ratings?.last?.created_at, now)).map((r) => ({ id: r.team.id, last: r.ratings?.last?.created_at })));
    const unrated: MapNode = { key: "waiting", label: tr("تنتظر تقييماً", "Waiting for a rating"), href: "/teams?show=waiting", note: tr("لم تُقيَّم منذ شهر", "Not rated for a month"), weight: 0.3, face: String(late.length), keep: true, hint: howMany(late.length, f) };
    const all = [...nodes.values()].sort((a, b) => Number(!!b.alert) - Number(!!a.alert) || (b.weight ?? 0) - (a.weight ?? 0));
    if (late.length || waiting) all.push(late.length ? unrated : { ...unrated, face: <Hourglass /> });
    if (mayMake) all.push({ key: "new-team", label: tr("فريق جديد", "New team"), weight: 0.3, look: "add", keep: true, press: () => setAsked("new") });
    const first: MapLevel = {
      // Not in this person's menu (their own team, from its link): it still has its name and picture.
      node: { ...node, label: node.label || tr("الفرق", "Teams"), face: node.face ?? <Users />, href: "/teams" },
      nodes: all,
      state: load.state.status,
      retry: load.reload,
      empty: mayMake ? tr("لا فرق بعد. ابدأ بفريق جديد واختر قائده وأعضاءه.", "No teams yet. Start with a new one: its leader and its people.") : tr("لا فرق بعد.", "No teams yet."),
    };
    if (!waiting) return [first];
    return [
      first,
      {
        node: unrated,
        nodes: late.map((r) => ({ ...nodes.get(r.id)!, note: lastRated(r.last, now, f) })),
        state: load.state.status,
        empty: tr("كل الفرق قُيِّمت حديثاً.", "Every team was rated lately."),
      },
    ];
  }, [load.data, load.state.status, load.reload, nodes, node, waiting, mayMake, setAsked, f, tr]);
  useLevels(1, levels);

  return (
    <>
      <NearNode node="new-team">{asked === "new" && <TeamDialog onClose={() => setAsked(null)} onSaved={(t) => go(`/teams/${t.id}`)} />}</NearNode>
      {id && load.data && <TeamPart key={id} id={id} node={nodes.get(id)} users={load.data.users} now={load.data.people} />}
    </>
  );
}
