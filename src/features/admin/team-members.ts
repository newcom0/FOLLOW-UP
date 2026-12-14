// Who moves when a team gets its leader and its people, as a pure function (no React, no network): the demo backend
// applies it, the team window shows it before saving, and the real server does the same (docs/backend.md section 14).
import type { Team } from "@/shared/api/types";

type TeamRef = Pick<Team, "id" | "lead_id">;
interface Person {
  id: number;
  active: boolean;
  team_id?: number;
}

export interface TeamMoves {
  /** People who come into the team, each with the team they leave (a person has one team). */
  joining: { id: number; from?: number }[];
  /** Active people of the team who were left out of the list: they leave it and are in no team. */
  leaving: number[];
  /** Other teams led by the team's leader: the leader comes here, so they are left with no leader. */
  leaderless: number[];
}

/**
 * The moves for `team` (with its new `lead_id`) and its new list of people. The leader is always one of them. With no
 * list (`memberIds` undefined) only the leader joins and nobody leaves.
 */
export function teamMoves(team: TeamRef, teams: TeamRef[], people: Person[], memberIds?: number[]): TeamMoves {
  const wanted = memberIds === undefined ? undefined : new Set(memberIds);
  if (team.lead_id) wanted?.add(team.lead_id);
  const joins = (p: Person) => p.team_id !== team.id && (wanted ? wanted.has(p.id) : p.id === team.lead_id);
  return {
    joining: people.filter(joins).map((p) => ({ id: p.id, from: p.team_id })),
    leaving: wanted ? people.filter((p) => p.active && p.team_id === team.id && !wanted.has(p.id)).map((p) => p.id) : [],
    leaderless: team.lead_id ? teams.filter((t) => t.id !== team.id && t.lead_id === team.lead_id).map((t) => t.id) : [],
  };
}
