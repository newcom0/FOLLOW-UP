// Who belongs to which chat, for the demo server. The chat backend and the attachments backend (files sent in a chat)
// both need it, so it lives here in the demo layer. Keys are "p-3" (project), "t-1" (team), "d-7" (private), "g-2"
// (group), "c-12" (a server's channel), as in src/features/chat/rules.ts.
import { getDb } from "./db";

/** The people of a chat, or null when the chat doesn't exist. Read each time, so a change of members applies at once. */
export function chatMembers(key: string): number[] | null {
  const m = /^([ptdgc])-(\d+)$/.exec(key);
  if (!m) return null;
  const db = getDb();
  const id = Number(m[2]);
  // The CEO is in every project and team chat (the CEO rule, shared/lib/access.ts), and so is the monitoring officer
  // (the client: she follows all the work's conversations). Neither is in other people's private chats or groups.
  const followers = db.users.filter((u) => u.active && (u.role === "ceo" || u.role === "monitor")).map((u) => u.id);
  if (m[1] === "p") {
    const project = db.projects.find((p) => p.id === id);
    return project ? [...new Set([project.pm_id, ...project.member_ids, ...followers])] : null;
  }
  if (m[1] === "t") {
    if (!db.teams.some((t) => t.id === id)) return null;
    return [...new Set([...db.users.filter((u) => u.active && u.team_id === id).map((u) => u.id), ...followers])];
  }
  if (m[1] === "g") return db.groups.find((g) => g.id === id)?.member_ids ?? null;
  if (m[1] === "c") {
    const channel = db.channels.find((c) => c.id === id);
    const server = channel && db.servers.find((s) => s.id === channel.server_id);
    return channel && server ? channelPeople(channel, server, db.users) : null;
  }
  return db.directs.find((d) => d.id === id)?.member_ids ?? null;
}

/**
 * Who reads a server's channel: the server's people (a private channel: only its own people and the owner), and the
 * CEO, who may see everything (the CEO rule), in every server.
 */
export function channelPeople(
  channel: { private: boolean; member_ids: number[] },
  server: { owner_id: number; member_ids: number[] },
  users: { id: number; role: string; active: boolean }[],
) {
  const ceo = users.filter((u) => u.active && u.role === "ceo").map((u) => u.id);
  const people = channel.private ? server.member_ids.filter((id) => id === server.owner_id || channel.member_ids.includes(id)) : server.member_ids;
  return [...new Set([...people, ...ceo])];
}
