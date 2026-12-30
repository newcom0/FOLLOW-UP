"use client";

import { BarChart3, MessagesSquare, PartyPopper, Pencil, Star } from "lucide-react";
import { useMemo } from "react";
import { canChangeMemberJob, canManageTeams, TeamDialog } from "@/features/admin";
import { canCelebrateTeams, CelebrateDialog } from "@/features/celebrations";
import type { PersonPerf } from "@/features/performance";
import { MemberJob, RatingDialog, ratingsApi, RatingsPanel, type RatingTarget } from "@/features/ratings";
import { ApiError } from "@/shared/api";
import type { User } from "@/shared/api/types";
import { inTeamChat } from "@/shared/lib/access";
import { arN, enN, W } from "@/shared/lib/count-words";
import { useFmt } from "@/shared/lib/i18n";
import { useUser } from "@/shared/lib/session";
import { featureOn, useRoleName, useSiteLive } from "@/shared/lib/site";
import { useLoad } from "@/shared/lib/use-load";
import { today as todayIso } from "@/shared/lib/utils";
import { MapWindow, NearNode, type MapLevel, type MapNode } from "@/shared/ui";
import { nameOf } from "../faces";
import { chatHref } from "../chat";
import { orFailed } from "../failed";
import { useAsked, useLevels, useMap } from "../map-context";
import { leaderFirst, memberNode, periodOf, periodQuery, saidStars, stars } from "../people";
import { withQuery } from "../place";
import { notLoaded, openNote } from "../words";
import { PersonPart } from "./person-part";

/**
 * One open team: its people round it, the leader first and bigger, each opening beside them how their work goes
 * (`?person=`). Its ratings are a window (`?open=ratings`); rating it, changing it and celebrating it are forms beside
 * their nodes, for who may. The team's chat stands beside its people, for who is in it.
 */
export function TeamPart({ id, node, users, now }: { id: number; /** Its node among the teams, once the list is here. */ node?: MapNode; users: User[]; now: Map<number, PersonPerf> }) {
  const { here, go } = useMap();
  const f = useFmt();
  const { tr, lang } = f;
  const me = useUser();
  const roleName = useRoleName();
  const today = todayIso();
  const load = useLoad(async () => {
    const [detail, people, teams] = await Promise.all([ratingsApi.team(id), orFailed(ratingsApi.people(), []), orFailed(ratingsApi.teams(), [])]);
    return { detail, rated: new Map(people.data.map((p) => [p.user_id, p.ratings])), row: teams.data.find((t) => t.team.id === id), noRatings: people.failed || teams.failed };
  }, [id]);
  const data = load.data;
  const team = data?.detail.team;
  const base = `/teams/${id}`;
  const personId = Number(here.query.get("person")) || null;
  const person = personId ? (data?.detail.members.find((m) => m.id === personId) ?? users.find((u) => u.id === personId)) : undefined;
  const reading = !personId && here.query.get("open") === "ratings" && !!data?.detail.can_see_ratings;
  const [writing, setWriting] = useAsked<"rate" | "edit" | "celebrate">();
  const mayEdit = canManageTeams(me);
  const mayCelebrate = canCelebrateTeams(me);
  const chatOn = featureOn(useSiteLive(), "chat", me.role) && inTeamChat(me, { id });

  const memberOf = useMemo(() => (u: User) => (data ? memberNode(u, data.detail.team, now.get(u.id), data.rated.get(u.id), `/teams/${id}?person=${u.id}`, f) : undefined), [data, now, id, f]);
  const personNode = useMemo(() => person && memberOf(person), [person, memberOf]);
  const levels = useMemo<MapLevel[]>(() => {
    const self: MapNode = { key: `t${id}`, label: team ? nameOf(team, lang) : tr("فريق", "Team"), weight: 0.7, ...node, href: base };
    const failed = load.state.status === "error" ? load.state.error : null;
    // Removed, or not one this person may open: trying again would not help.
    if (failed instanceof ApiError && (failed.status === 404 || failed.status === 403)) return [{ node: self, nodes: [], state: "ready", empty: tr("لم نجد هذا الفريق، أو ليس من فرقك.", "This team was not found, or it is not one of yours.") }];
    if (!data) return [{ node: self, nodes: [], state: failed ? "error" : "loading", retry: load.reload }];
    const { members, tasks, can_see_ratings } = data.detail;
    const summary = data.row?.ratings;
    const nodes = leaderFirst(members, data.detail.team.lead_id).map((u) => memberOf(u)!);
    // The CEO looked for it here (TSK-1556, 30 December 2026).
    if (chatOn) nodes.push({ key: "chat", label: tr("محادثة الفريق", "Team chat"), note: tr("مع كل الفريق", "With the whole team"), href: chatHref(`t-${id}`), weight: 0.6, face: <MessagesSquare />, keep: true });
    // The report of its people, for who reads the reports: after everyone, so a big team shows its people first.
    if (tasks) nodes.push({ key: "report", label: tr("تقرير الفريق", "Team report"), href: `/reports?tab=people&team=${id}`, note: openNote(tasks.open, f), weight: 0.3, face: <BarChart3 /> });
    const ratings: MapNode = {
      key: "ratings",
      label: tr("تقييمات الفريق", "Team ratings"),
      href: withQuery({ path: base, query: new URLSearchParams() }, { open: "ratings" }),
      note: data.noRatings ? notLoaded(f) : summary?.count ? tr(arN(summary.count, W.rating), enN(summary.count, W.rating)) : tr("لا تقييمات بعد", "None yet"),
      weight: 0.35,
      face: stars(summary) ?? <Star />,
      keep: true,
      hint: saidStars(summary, f),
    };
    if (can_see_ratings) nodes.push(ratings);
    if (mayEdit) nodes.push({ key: "edit-team", label: tr("عدّل الفريق", "Edit the team"), note: tr("الاسم والأعضاء", "Name and people"), weight: 0.3, face: <Pencil />, keep: true, press: () => setWriting("edit") });
    if (mayCelebrate) nodes.push({ key: "celebrate", label: tr("احتفل بهم", "Celebrate them"), weight: 0.3, face: <PartyPopper />, keep: true, press: () => setWriting("celebrate") });
    if (data.row?.can_rate) nodes.push({ key: "rate-team", label: tr("قيّم الفريق", "Rate the team"), weight: 0.35, look: "add", keep: true, press: () => setWriting("rate") });
    const first: MapLevel = {
      node: self,
      nodes,
      state: "ready",
      empty: mayEdit ? tr("لا أحد في الفريق بعد. أضف الأعضاء من «عدّل الفريق».", "Nobody is in the team yet. Add people from “Edit the team”.") : tr("لا أحد في الفريق بعد.", "Nobody is in the team yet."),
    };
    if (reading) return [first, { node: ratings, nodes: [], state: "ready" }];
    // Not of this team (they moved, an old link): said on their node, not a blank place.
    if (personId && !person) return [first, { node: { key: `u${personId}`, label: tr("شخص", "Person"), weight: 0.6 }, nodes: [], state: "ready", empty: tr("لم نجد هذا الشخص.", "This person was not found.") }];
    return [first];
  }, [id, base, node, team, lang, data, load.state, load.reload, memberOf, chatOn, mayEdit, mayCelebrate, reading, personId, person, setWriting, f, tr]);
  useLevels(2, levels);

  if (!data || !team) return null;
  const { members } = data.detail;
  const name = nameOf(team, lang);
  const target: RatingTarget = { subject: { type: "team", id }, name, memberIds: members.map((m) => m.id) };
  const close = () => setWriting(null);
  return (
    <>
      <NearNode node="rate-team">{writing === "rate" && <RatingDialog target={target} onClose={close} />}</NearNode>
      <NearNode node="edit-team">{writing === "edit" && <TeamDialog team={team} onClose={close} onSaved={() => {}} />}</NearNode>
      <NearNode node="celebrate">{writing === "celebrate" && <CelebrateDialog teams={[team]} teamId={id} onClose={close} />}</NearNode>
      {reading && (
        <MapWindow title={tr(`تقييمات ${name}`, `${name}: ratings`)} onClose={() => go(base)}>
          <RatingsPanel target={target} title={tr("تقييمات الفريق", "Team ratings")} rateLabel={tr("قيّم الفريق", "Rate the team")} inWindow />
        </MapWindow>
      )}
      {person && personNode && (
        <PersonPart
          key={person.id}
          depth={3}
          node={personNode}
          person={person}
          href={withQuery({ path: base, query: here.query }, { open: null })}
          back={base}
          users={users}
          period={periodOf(here, today)}
          onPeriod={(p) => go(withQuery(here, periodQuery(p, today)))}
          job={canChangeMemberJob(me, person) ? <MemberJob member={person} label={roleName(person)} onChanged={() => {}} /> : roleName(person)}
          inTeam
          profile
        />
      )}
    </>
  );
}
