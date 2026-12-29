"use client";

import { Pencil } from "lucide-react";
import { useMemo } from "react";
import { acrossTeams, canManageTeams, StructureFix, TeamDialog, type Structure } from "@/features/admin";
import { useFmt } from "@/shared/lib/i18n";
import { useUser } from "@/shared/lib/session";
import { MapWindow, NearNode, PageIcon, type MapLevel, type MapNode } from "@/shared/ui";
import { nameOf } from "../faces";
import { accountNode, acrossNode, FIXES, fixNode, STRUCTURE, structureTeamNode, teamOf } from "../manage";
import { useAsked, useLevels, useMap } from "../map-context";
import { leaderFirst, NO_TEAM } from "../people";
import { MissingAccount, PersonWindow, type PeopleLoad } from "./manage-accounts";

/**
 * Who is in which team: what is wrong comes first (a number to put right, each with its window), then the teams, each with
 * its people, the leader first. A person opens their account here too, so their job or team is changed on the spot.
 */
export function StructurePart({ node, load, structure }: { node: MapNode; load: PeopleLoad; structure: Structure | null }) {
  const { here, go } = useMap();
  const f = useFmt();
  const { tr, lang } = f;
  const me = useUser();
  const [writing, setWriting] = useAsked<"new" | "edit">();
  const data = load.data;
  const mayManage = canManageTeams(me);

  const person = Number(here.query.get("person")) || null;
  const who = person ? data?.users.find((u) => u.id === person) : undefined;
  const home = structure && data && who ? teamOf(structure, data.users, who.id) : undefined;
  const teamKey = person ? home : (here.query.get("team") ?? undefined);
  const team = structure?.teams.find((t) => String(t.team.id) === teamKey);
  const fix = person || teamKey ? undefined : FIXES.find((x) => x.key === here.query.get("fix"))?.key;

  const levels = useMemo<MapLevel[]>(() => {
    const self: MapNode = { ...node, href: STRUCTURE };
    if (!data || !structure) return [{ node: self, nodes: [], state: load.state.status === "error" ? "error" : "loading", retry: load.reload }];
    const { users, teams, now } = data;
    const across = acrossTeams(users);
    const problems = FIXES.map((x) => ({ key: x.key, n: x.of(structure) }));
    const all: MapLevel[] = [
      {
        node: self,
        nodes: [
          ...problems.filter((x) => x.n > 0).map((x) => fixNode(x.key, x.n, f)),
          ...structure.teams.map((t) => structureTeamNode(t, f)),
          ...(across.length ? [acrossNode(across.length, f)] : []),
          ...(mayManage ? [{ key: "new-team", label: tr("فريق جديد", "New team"), weight: 0.4, look: "add", keep: true, press: () => setWriting("new") } satisfies MapNode] : []),
        ],
        state: "ready",
        empty: tr("لا فرق بعد. ابدأ بفريق جديد.", "No teams yet. Start with a new one."),
      },
    ];
    const personOf = (u: (typeof users)[number], note?: string) => accountNode(u, teams, `${STRUCTURE}?person=${u.id}`, now, f, note);
    if (fix) all.push({ node: fixNode(fix, problems.find((x) => x.key === fix)!.n, f), nodes: [], state: "ready", empty: tr("كل شيء سليم هنا.", "All in order here.") });
    if (team) {
      const members = leaderFirst([...(team.leader ? [team.leader] : []), ...team.members], team.leader?.id);
      all.push({
        node: structureTeamNode(team, f),
        nodes: [
          ...members.map((u) => (u.id === team.leader?.id ? { ...personOf(u, tr("قائد الفريق", "Team leader")), weight: 0.9 } : personOf(u))),
          { key: "team-page", label: tr("صفحة الفريق", "The team's page"), note: tr("عمله وتقييماته", "Work and ratings"), href: `/teams/${team.team.id}`, weight: 0.35, face: <PageIcon k="teams" />, keep: true },
          ...(mayManage ? [{ key: "edit-team", label: tr("عدّل الفريق", "Edit the team"), note: tr("القائد والأعضاء", "Leader and people"), weight: 0.35, face: <Pencil />, keep: true, press: () => setWriting("edit") } satisfies MapNode] : []),
        ],
        state: "ready",
        empty: mayManage ? tr("لا أحد في الفريق بعد. أضف الأعضاء من «عدّل الفريق».", "Nobody is in the team yet. Add people from “Edit the team”.") : tr("لا أحد في الفريق بعد.", "Nobody is in the team yet."),
      });
    } else if (teamKey === NO_TEAM) all.push({ node: acrossNode(across.length, f), nodes: across.map((u) => personOf(u)), state: "ready", empty: tr("لا أحد هنا.", "Nobody is here.") });
    else if (teamKey) all.push({ node: { key: `t${teamKey}`, label: tr("فريق", "Team"), weight: 0.5 }, nodes: [], state: "ready", empty: tr("لم نجد هذا الفريق.", "This team was not found.") });
    if (who) all.push({ node: personOf(who), nodes: [], state: "ready" });
    return all;
  }, [node, data, structure, load.state.status, load.reload, mayManage, fix, team, teamKey, who, setWriting, f, tr]);
  useLevels(2, levels);

  if (!data || !structure) return null;
  const up = levels.length > 1 ? (levels[levels.length - 2].node.href ?? STRUCTURE) : STRUCTURE;
  const close = () => setWriting(null);
  const fixing = fix && FIXES.find((x) => x.key === fix)!;
  return (
    <>
      <NearNode node="new-team">{writing === "new" && <TeamDialog onClose={close} onSaved={(t) => go(`${STRUCTURE}?team=${t.id}`)} />}</NearNode>
      <NearNode node="edit-team">{writing === "edit" && team && <TeamDialog team={team.team} onClose={close} onSaved={() => {}} />}</NearNode>
      {/* Once the last one is put right the window has nothing more to say: its node does. */}
      {fixing && fixing.of(structure) > 0 && (
        <MapWindow key={fixing.key} title={tr(fixing.ar, fixing.en)} onClose={() => go(STRUCTURE)}>
          <StructureFix kind={fixing.key} s={structure} users={data.users} teams={data.teams} reload={load.reload} noTeamHref={`${STRUCTURE}?fix=no-team`} />
        </MapWindow>
      )}
      {who && <PersonWindow key={who.id} user={who} teams={data.teams} title={nameOf(who, lang)} onClose={() => go(up)} onGone={() => go(STRUCTURE)} />}
      {person && !who && <MissingAccount key={person} id={person} depth={3} />}
    </>
  );
}
