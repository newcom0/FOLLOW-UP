"use client";

import { Search } from "lucide-react";
import { useMemo } from "react";
import { AccountWindow, adminApi, canAddUsers, UserDialog, UsersList, type AdminUser } from "@/features/admin";
import type { Team } from "@/shared/api/types";
import { useFmt } from "@/shared/lib/i18n";
import { useUser } from "@/shared/lib/session";
import { useLoad } from "@/shared/lib/use-load";
import { MapWindow, NearNode, type MapLevel, type MapNode } from "@/shared/ui";
import { nameOf } from "../faces";
import { accountGroupNode, accountHref, accountNode, accountNodes, accountsIn, accountsPlace, accountTeamNode, splits, type People } from "../manage";
import { useAsked, useLevels, useMap } from "../map-context";
import { byTeam, teamKeyOf } from "../people";

export type PeopleLoad = ReturnType<typeof useLoad<(People & { now: Date }) | null>>;

/**
 * The accounts: each job a node with its people (someone alone in a job stands there themself), a big job by its teams
 * first. A person opens beside them everything that can be done with their account. Finding one is a node of its own (the
 * whole list with its search), so is a new account.
 */
export function AccountsPart({ node, load }: { node: MapNode; load: PeopleLoad }) {
  const { here, go } = useMap();
  const f = useFmt();
  const { tr, lang } = f;
  const me = useUser();
  const [asked, setAsked] = useAsked<"new">();
  const base = here.path === "/users" ? "/users" : "/admin";
  const data = load.data;
  const at = useMemo(() => (data ? accountsPlace(here.query, data.users, data.now.toISOString()) : null), [here, data]);
  const mayAdd = canAddUsers(me);

  const levels = useMemo<MapLevel[]>(() => {
    const self: MapNode = { ...node, href: base };
    if (!data || !at) return [{ node: self, nodes: [], state: load.state.status === "error" ? "error" : "loading", retry: load.reload }];
    const { users, teams, now } = data;
    const iso = now.toISOString();
    const find: MapNode = { key: "find", label: tr("ابحث عن حساب", "Find an account"), href: `${base}?find=1`, weight: 0.5, face: <Search />, keep: true };
    const all: MapLevel[] = [
      {
        node: self,
        nodes: [...accountNodes(base, data, now, f), find, ...(mayAdd ? [{ key: "new-account", label: tr("مستخدم جديد", "New user"), weight: 0.4, look: "add", keep: true, press: () => setAsked("new") } satisfies MapNode] : [])],
        state: "ready",
      },
    ];
    if (at.find) all.push({ node: find, nodes: [], state: "ready" });
    const people = (rows: AdminUser[]) => rows.map((u) => accountNode(u, teams, accountHref(base, u.id, at.group), now, f));
    if (at.group) {
      const { group } = at;
      const rows = accountsIn(users, group, iso);
      const big = splits(rows);
      const empty = group === "locked" ? tr("لا حساب مقفل الآن.", "No account is locked now.") : group === "stopped" ? tr("لا حساب موقوف.", "No account is stopped.") : tr("لا حسابات بهذا الدور.", "No accounts with this job.");
      all.push({ node: accountGroupNode(base, group, rows, iso, f), nodes: big ? byTeam(rows, teamKeyOf).map((t) => accountTeamNode(base, group, t.key, t.rows, teams, iso, f)) : people(rows), state: "ready", empty });
      if (big && at.team) {
        const inTeam = rows.filter((u) => teamKeyOf(u) === at.team);
        all.push({ node: accountTeamNode(base, group, at.team, inTeam, teams, iso, f), nodes: people(inTeam), state: "ready", empty });
      }
    }
    const who = at.person && users.find((u) => u.id === at.person);
    if (who) all.push({ node: accountNode(who, teams, accountHref(base, who.id, at.group), now, f), nodes: [], state: "ready" });
    return all;
  }, [node, base, data, at, load.state.status, load.reload, mayAdd, setAsked, f, tr]);
  useLevels(2, levels);

  if (!data || !at) return null;
  const up = levels.length > 1 ? (levels[levels.length - 2].node.href ?? base) : base;
  const who = at.person ? data.users.find((u) => u.id === at.person) : undefined;
  return (
    <>
      <NearNode node="new-account">
        {asked === "new" && <UserDialog teams={data.teams} me={me.id} onClose={() => setAsked(null)} onSaved={() => {}} onCreated={(u) => go(accountHref(base, u.id))} />}
      </NearNode>
      {at.find && (
        <MapWindow title={tr("ابحث عن حساب", "Find an account")} onClose={() => go(base)}>
          <UsersList onOpen={(u) => go(accountHref(base, u.id))} />
        </MapWindow>
      )}
      {who && <PersonWindow key={who.id} user={who} teams={data.teams} title={nameOf(who, lang)} onClose={() => go(up)} onGone={() => go(base)} />}
      {at.person && !who && <MissingAccount key={at.person} id={at.person} depth={3} />}
    </>
  );
}

export function PersonWindow({ user, teams, title, onClose, onGone }: { user: AdminUser; teams: Team[]; title: string; onClose: () => void; onGone: () => void }) {
  return (
    <MapWindow title={title} onClose={onClose}>
      <AccountWindow user={user} teams={teams} onGone={onGone} />
    </MapWindow>
  );
}

/** Not among the accounts: asked once more (one made a moment ago is not here yet), then their node says so. */
export function MissingAccount({ id, depth }: { id: number; depth: number }) {
  const { tr } = useFmt();
  const load = useLoad(() => adminApi.users(), [id]);
  const levels = useMemo<MapLevel[]>(
    () => [{ node: { key: `u${id}`, label: tr("حساب", "Account"), weight: 0.6 }, nodes: [], state: load.state.status, retry: load.reload, empty: tr("لم نجد هذا الحساب، ربما حُذف.", "This account was not found. It may have been deleted.") }],
    [id, load.state.status, load.reload, tr],
  );
  useLevels(depth, levels);
  return null;
}
