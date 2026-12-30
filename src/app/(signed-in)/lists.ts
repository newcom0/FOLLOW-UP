// What the site has a list of already, put together for the quick search and for "the chat of what I am looking at" (the
// CEO, 30 December 2026, TSK-1557): projects, teams, people and chats, each with the chat that belongs to it.
import { authApi } from "@/features/auth";
import { projectsApi } from "@/features/projects";
import { ratingsApi } from "@/features/ratings";
import type { Listed } from "@/features/search";
import { canStartDirect } from "@/shared/lib/access";
import { profileHref } from "@/shared/lib/people";
import { getSessionUser } from "@/shared/lib/session";

/** One list that did not come leaves the others as they are. */
const orNone = <T>(ask: Promise<T[]>) => ask.catch((): T[] => []);
/** Asked for again after a minute: someone who searches three times in a row waits once. */
const FRESH = 60_000;
let kept: { of: number; at: number; lists: Promise<Listed[]> } | null = null;

export function searchLists(): Promise<Listed[]> {
  const me = getSessionUser();
  if (!me) return Promise.resolve([]);
  if (kept?.of !== me.id || Date.now() - kept.at > FRESH) kept = { of: me.id, at: Date.now(), lists: gather(me) };
  return kept.lists;
}

async function gather(me: NonNullable<ReturnType<typeof getSessionUser>>): Promise<Listed[]> {
  const talk = import("@/features/chat");
  const [projects, teams, users, chats] = await Promise.all([
    orNone(projectsApi.projects()),
    orNone(ratingsApi.teams()),
    orNone(authApi.users()),
    // Refused while the CEO has the chat switched off: then nothing has a chat.
    orNone(talk.then((t) => t.chatApi.conversations())),
  ]);
  const { chatApi, oursWith } = await talk;
  const people = new Map(users.map((u) => [u.id, u]));
  const keys = new Set(chats.map((c) => c.key));
  const inIt = (key: string) => (keys.has(key) ? key : undefined);
  return [
    ...projects.map((p): Listed => ({ key: `project-${p.id}`, kind: "project", id: p.id, title: p.name, title_en: p.name_en, code: p.code, href: `/projects/${p.id}`, chat: inIt(`p-${p.id}`) })),
    ...teams.map(({ team }): Listed => {
      const lead = people.get(team.lead_id ?? 0);
      return { key: `team-${team.id}`, kind: "team", id: team.id, title: team.name, title_en: team.name_en, context: lead?.name, context_en: lead?.name_en, href: `/teams/${team.id}`, chat: inIt(`t-${team.id}`) };
    }),
    ...users
      .filter((u) => u.active)
      .map((u): Listed => {
        const start = chats.length > 0 && u.id !== me.id && canStartDirect(me, u);
        return { key: `person-${u.id}`, kind: "person", id: u.id, title: u.name, title_en: u.name_en, context: u.title, also: [u.email], href: profileHref(u.id), chat: oursWith(chats, u.id)?.key ?? (start ? () => chatApi.startDirect(u.id).then((c) => c.key) : undefined) };
      }),
    ...chats.map((c): Listed => {
      const other = c.kind === "direct" ? people.get(c.member_ids.find((id) => id !== me.id) ?? me.id) : undefined;
      return { key: `chat-${c.key}`, kind: "chat", id: 0, title: other?.name ?? c.title, title_en: other ? other.name_en : c.title_en, href: `/chat/${c.key}`, chat: c.key, hasRow: ["project", "team", "direct"].includes(c.kind) };
    }),
  ];
}

/** What stands at an address, as a row of the lists: a project (also by its task or bug), a team, a person. */
export async function chatHere(path: string): Promise<string | null> {
  const id = (part: string) => Number(new RegExp(`^/${part}/(\\d+)`).exec(path)?.[1]) || 0;
  const task = id("tasks"), bug = id("bugs");
  const project = task ? (await import("@/features/tasks")).tasksApi.task(task).then((t) => t.project_id) : bug ? (await import("@/features/bugs")).bugsApi.bug(bug).then((b) => b.project_id) : id("projects");
  const at = [`project-${await project}`, `team-${id("teams")}`, `person-${id("people") || id("performance")}`];
  const chat = (await searchLists()).find((x) => at.includes(x.key))?.chat;
  return typeof chat === "function" ? chat() : (chat ?? null);
}
/** Is there anything at this address that could have a chat? (Known at once: the key is taken only then.) */
export const mayHaveChat = (path: string) => /^\/(projects|tasks|bugs|teams|people|performance)\/\d+/.test(path);
