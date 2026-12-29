// The demo backend for who is online. Only the demo build loads it (see ./api.ts); what it keeps is in src/mock/presence.ts.
import { getDb } from "@/mock/db";
import { currentUser, fail, invalid, wait } from "@/mock/helpers";
import { EXAMPLES, readPerson, savePerson, todayOf, type PersonPresence } from "@/mock/presence";
import type { User } from "@/shared/api/types";
import { canSeeProject } from "@/shared/lib/access";
import { presenceChanged, type Presence, type PresenceNow } from "@/shared/lib/presence";
import { today } from "@/shared/lib/utils";
import type { PresenceApi } from "./api";
import { beat, choiceNow, CHOICES, choose, LASTS, leave, mayWorkOn, newLine, saysToday, sinceOf, statusOf } from "./rules";

const iso = (ms: number | undefined) => (ms === undefined ? undefined : new Date(ms).toISOString());

/** What this person is told: everyone who still has an account, and their own choice. */
function answer(me: User): PresenceNow {
  const now = Date.now();
  const db = getDb();
  const open = db.projects.filter((p) => p.state !== "done" && canSeeProject(me, p));
  const people = db.users
    .filter((u) => u.active && !u.deleted_at)
    .map((u): Presence => {
      const person = readPerson(u.id);
      const line = person?.line;
      const example = EXAMPLES[u.id];
      const ids = todayOf(u.id, person) ?? [];
      const projects = open.filter((p) => ids.includes(p.id)).map((p) => ({ id: p.id, name: p.name, name_en: p.name_en }));
      if (line) return { user_id: u.id, status: statusOf(line, now), since: iso(sinceOf(line, now)), projects };
      // To ten minutes, so the same answer twice is the same.
      return { user_id: u.id, status: example?.status ?? "offline", since: example && iso(Math.floor(now / 600_000) * 600_000 - example.minutes * 60_000), projects };
    });
  const line = readPerson(me.id)?.line ?? newLine();
  const choice = choiceNow(line, now);
  const lasts = choice === "online" ? {} : { until: iso(line.until), minutes: line.minutes };
  return { people, me: { choice, ...lasts, project_ids: todayOf(me.id) } };
}

/** Changes one person's line and tells the other tabs when something they show is different now. */
function change(id: number, to: (person: PersonPresence, now: number) => PersonPresence) {
  const now = Date.now();
  const before = readPerson(id);
  const after = to(before ?? { line: newLine() }, now);
  savePerson(id, after);
  const shown = ({ line, today: said }: PersonPresence) => JSON.stringify([statusOf(line, now), line.choice, line.until, said]);
  if (!before || shown(after) !== shown(before)) presenceChanged();
}

export const presenceMock: PresenceApi = {
  async beat({ tab, idle }) {
    const me = currentUser();
    change(me.id, (p, at) => ({ ...p, line: beat(p.line, tab, idle, at) }));
    return wait(answer(me), 60);
  },

  // The tab is known only by its own id: the person may have signed out a moment ago. Nothing is waited for, the page is
  // on its way out.
  async leave(tab) {
    const id = getDb().users.find((u) => tab in (readPerson(u.id)?.line.tabs ?? {}))?.id;
    if (id) change(id, (p, at) => ({ ...p, line: leave(p.line, tab, at) }));
  },

  async choose({ choice, minutes }) {
    const me = currentUser();
    if (!CHOICES.includes(choice)) invalid("choice", "حالة غير معروفة.", "Unknown status.");
    if (!LASTS.includes(minutes)) invalid("minutes", "اختر مدة من القائمة.", "Choose one of the lengths.");
    change(me.id, (p, at) => ({ ...p, line: choose(p.line, choice, minutes, at) }));
    return wait(answer(me), 60);
  },

  async setToday(project_ids) {
    const me = currentUser();
    if (!saysToday(me)) fail(403, "FORBIDDEN", "هذا لمن لهم مشاريع يعملون عليها.", "This is for people who work on projects.");
    // As the real server for now: one it still keeps as "planned" is refused.
    const mine = getDb().projects.filter((p) => mayWorkOn(me, p) && !p.still_planned);
    if (!project_ids.every((id) => mine.some((p) => p.id === id))) invalid("project_ids", "اختر من مشاريعك المفتوحة.", "Choose from your open projects.");
    change(me.id, (p) => ({ ...p, today: { day: today(), project_ids: [...new Set(project_ids)] } }));
    return wait(answer(me), 60);
  },
};
