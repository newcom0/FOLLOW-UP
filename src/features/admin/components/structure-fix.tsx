// What is wrong with the teams, fixed on the spot with the existing calls: a team for a person (PATCH /admin/users/:id), a
// leader for a team (PATCH /admin/teams/:id). The structure page lists the four kinds together; the Nodes map opens each
// from its node.
import Link from "next/link";
import { useState } from "react";
import type { Team } from "@/shared/api/types";
import { arN, W } from "@/shared/lib/count-words";
import { useFmt } from "@/shared/lib/i18n";
import { roleName } from "@/shared/lib/site";
import { Avatar, Button, errorText, Select, useToast } from "@/shared/ui";
import { adminApi } from "../api";
import type { Structure } from "../structure";
import type { AdminUser } from "../types";

export type FixKind = "no-team" | "no-leader" | "idle-leads" | "alone";

/** The two ways to fix it, with what the server said when it refused. */
export function useStructureFixes(users: AdminUser[], teams: Team[], reload: () => void) {
  const { tr, lang } = useFmt();
  const toast = useToast();
  const [error, setError] = useState<string>();
  const nameOf = (u: { name: string; name_en?: string }) => (lang === "en" && u.name_en ? u.name_en : u.name);
  const save = async (job: () => Promise<unknown>, done: string) => {
    setError(undefined);
    try {
      await job();
      toast(done);
      reload();
    } catch (e) {
      setError(errorText(e, tr));
    }
  };
  return {
    error,
    setTeam: (u: AdminUser, teamId: number) => {
      const t = teams.find((x) => x.id === teamId)!;
      return save(() => adminApi.updateUser(u.id, { team_id: teamId }), tr(`${nameOf(u)} الآن في ${nameOf(t)}.`, `${nameOf(u)} is now in ${nameOf(t)}.`));
    },
    setLeader: (team: Team, leadId: number) => {
      const u = users.find((x) => x.id === leadId)!;
      return save(() => adminApi.updateTeam(team.id, { name: team.name, name_en: team.name_en, lead_id: leadId }), tr(`${nameOf(u)} يقود ${nameOf(team)} الآن.`, `${nameOf(u)} now leads ${nameOf(team)}.`));
    },
  };
}

type Fixes = ReturnType<typeof useStructureFixes>;

/** The lines of one kind of problem, each with its choice and button. */
export function FixLines({
  kind,
  s,
  users,
  teams,
  fixes,
  noTeamHref = "#no-team",
}: {
  kind: FixKind;
  s: Structure;
  users: AdminUser[];
  teams: Team[];
  fixes: Pick<Fixes, "setTeam" | "setLeader">;
  /** Where the people in no team are. */
  noTeamHref?: string;
}) {
  const { tr, lang } = useFmt();
  const nameOf = (u: { name: string; name_en?: string }) => (lang === "en" && u.name_en ? u.name_en : u.name);
  if (kind === "no-team")
    return s.noTeam.map((u) => (
      <PickRow
        key={u.id}
        person={u}
        sub={[roleName(u, lang), u.title].filter(Boolean).join(" · ")}
        label={tr(`فريق ${nameOf(u)}`, `${nameOf(u)}'s team`)}
        choices={teams.map((t) => ({ value: t.id, label: nameOf(t) }))}
        empty={tr("لا فرق بعد: أنشئ فريقاً أولاً.", "No teams yet: make a team first.")}
        action={tr("عيّن", "Assign")}
        onPick={(id) => fixes.setTeam(u, id)}
      />
    ));
  if (kind === "no-leader") {
    const leading = new Map(s.teams.filter((t) => t.leader).map((t) => [t.leader!.id, t.team]));
    return s.noLeader.map((t) => (
      <PickRow
        key={t.team.id}
        team={nameOf(t.team)}
        sub={tr(`${arN(t.members.length, W.member)}`, `${t.members.length} members`)}
        label={tr(`قائد ${nameOf(t.team)}`, `${nameOf(t.team)}'s leader`)}
        choices={users
          .filter((u) => u.active && u.role === "lead")
          .map((u) => ({ value: u.id, label: leading.has(u.id) ? tr(`${nameOf(u)} (يقود ${nameOf(leading.get(u.id)!)})`, `${nameOf(u)} (leads ${nameOf(leading.get(u.id)!)})`) : nameOf(u) }))}
        empty={tr("لا أحد بدور «قائد الفريق»: غيّر دور أحدهم من قائمة المستخدمين.", "Nobody has the team leader job: change someone's job in the users list.")}
        action={tr("اجعله القائد", "Make leader")}
        onPick={(id) => fixes.setLeader(t.team, id)}
      />
    ));
  }
  if (kind === "idle-leads")
    return s.idleLeads.map((u) => (
      <PickRow
        key={u.id}
        person={u}
        sub={u.title}
        label={tr(`الفريق الذي يقوده ${nameOf(u)}`, `The team ${nameOf(u)} leads`)}
        choices={s.teams.map((t) => ({ value: t.team.id, label: t.leader ? tr(`${nameOf(t.team)} (بدلاً من ${nameOf(t.leader)})`, `${nameOf(t.team)} (instead of ${nameOf(t.leader)})`) : nameOf(t.team) }))}
        empty={tr("لا فرق بعد: أنشئ فريقاً أولاً.", "No teams yet: make a team first.")}
        action={tr("اجعله القائد", "Make leader")}
        onPick={(id) => fixes.setLeader(teams.find((t) => t.id === id)!, u.id)}
      />
    ));
  return s.leaderAlone.map((t) => (
    <li key={t.team.id} className="flex flex-wrap items-center gap-3 py-2">
      <span className="flex min-w-0 flex-1 flex-col">
        <span className="font-medium">{nameOf(t.team)}</span>
        <span className="text-xs text-muted">{tr(`القائد ${nameOf(t.leader!)} ولا أحد غيره في الفريق.`, `${nameOf(t.leader!)} leads it, and nobody else is in it.`)}</span>
      </span>
      <Link href={s.noTeam.length ? noTeamHref : "/admin?tab=users"} className="text-sm font-medium text-accent underline-offset-4 hover:underline">
        {s.noTeam.length ? tr("عيّن له أعضاء من «بلا فريق»", "Assign members from \"In no team\"") : tr("اختر أعضاءه من المستخدمين", "Pick its members in the users")}
      </Link>
    </li>
  ));
}

/** One line to fix: who or which team, and a choice with its button. */
function PickRow({
  person,
  team,
  sub,
  label,
  choices,
  empty,
  action,
  onPick,
}: {
  person?: AdminUser;
  team?: string;
  sub?: string;
  label: string;
  choices: { value: number; label: string }[];
  empty: string;
  action: string;
  onPick: (value: number) => Promise<void> | void;
}) {
  const { tr, lang } = useFmt();
  const [value, setValue] = useState("");
  const [busy, setBusy] = useState(false);
  const pick = async () => {
    if (!value) return;
    setBusy(true);
    await onPick(Number(value));
    setBusy(false);
  };
  return (
    <li className="flex flex-wrap items-center gap-3 py-2">
      {person && (
        <span aria-hidden="true" className="flex">
          <Avatar user={person} />
        </span>
      )}
      <span className="flex min-w-0 flex-1 flex-col">
        <span className="font-medium">{person ? (lang === "en" && person.name_en ? person.name_en : person.name) : team}</span>
        {sub && <span className="text-xs text-muted">{sub}</span>}
      </span>
      {choices.length === 0 ? (
        <span className="text-xs text-muted">{empty}</span>
      ) : (
        <span className="flex w-full items-center gap-2 sm:w-auto">
          <Select aria-label={label} value={value} onChange={(e) => setValue(e.target.value)} className="h-9 min-w-0 flex-1 sm:w-56 sm:flex-none">
            <option value="">{tr("اختر…", "Choose…")}</option>
            {choices.map((c) => (
              <option key={c.value} value={c.value}>
                {c.label}
              </option>
            ))}
          </Select>
          <Button size="sm" onClick={pick} disabled={!value || busy}>
            {action}
          </Button>
        </span>
      )}
    </li>
  );
}

const FIX_NOTE: Record<FixKind, { ar: string; en: string }> = {
  "no-team": { ar: "اختر فريقاً لكل شخص ثم اضغط «عيّن». يصله خبر بفريقه.", en: "Choose a team for each person, then press Assign. They are told their team." },
  "no-leader": { ar: "يُختار القائد من أصحاب دور «قائد الفريق».", en: "The leader is one of the people with the team leader job." },
  "idle-leads": { ar: "دورهم «قائد الفريق» ولا فريق لهم بعد. اختر الفريق الذي يقوده كل منهم.", en: "Their job is team leader and they lead no team yet. Choose the team each one leads." },
  alone: { ar: "في كل فريق منها قائده وحده.", en: "Each of these teams has only its leader." },
};

/** One kind of problem as the content of a window: what to do, its lines, and what the server refused. */
export function StructureFix({ kind, s, users, teams, reload, noTeamHref }: { kind: FixKind; s: Structure; users: AdminUser[]; teams: Team[]; reload: () => void; noTeamHref: string }) {
  const { tr } = useFmt();
  const { error, ...fixes } = useStructureFixes(users, teams, reload);
  return (
    <div className="flex flex-col gap-2">
      <p className="text-[13px] leading-relaxed text-muted">{tr(FIX_NOTE[kind].ar, FIX_NOTE[kind].en)}</p>
      {error && (
        <p role="alert" className="rounded-xl bg-danger-soft px-3 py-2 text-sm text-danger">
          {error}
        </p>
      )}
      <ul className="flex flex-col divide-y divide-line">
        <FixLines kind={kind} s={s} users={users} teams={teams} fixes={fixes} noTeamHref={noTeamHref} />
      </ul>
    </div>
  );
}
