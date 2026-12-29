import { bugEventText } from "@/features/bugs";
import { hasProjectWords, projectEventText } from "@/features/projects";
import { hasTaskWords, taskEventText } from "@/features/tasks";
import type { User } from "@/shared/api/types";
import { arN, enN, W } from "@/shared/lib/count-words";
import type { Fmt } from "@/shared/lib/format";
import type { OverviewPeriod } from "./rules";
import type { Happening, OverviewProject } from "./types";

/** The name in the reader's language (a person's, a project's). */
export const nameIn = (x: { name: string; name_en?: string }, f: Pick<Fmt, "lang">) => (f.lang === "en" && x.name_en ? x.name_en : x.name);

const ARABIC = /[\u0600-\u06ff]/;
/** What someone does: their title, or the name of their job when the title is only in Arabic on the English site. */
export const jobIn = (u: User, role: string, f: Pick<Fmt, "lang">) => (u.title && !(f.lang === "en" && ARABIC.test(u.title)) ? u.title : role);

/** Whether the site has words for it: the histories may keep kinds of lines that it doesn't know. */
export const hasWords = (h: Happening) => (h.on === "task" ? hasTaskWords(h.event) : h.on === "project" ? hasProjectWords(h.event) : true);

/** What was done, in the words of the history it comes from: "moved it from … to …". */
export function saidOf(h: Happening, projects: Map<number, OverviewProject>, people: Map<number, User>, f: Fmt): string {
  if (h.on === "bug") return bugEventText(h.event, f, people);
  if (h.on === "project") return projectEventText(h.event, f, people);
  return taskEventText(h.event, f, projects.get(h.project_id) ?? { statuses: [], phases: [] }, people);
}

/** Where its line leads. */
export const hrefOf = (h: Pick<Happening, "on" | "item">) => `/${h.on}s/${h.item.id}`;

export const updates = (n: number, f: Fmt) => f.tr(arN(n, W.update), enN(n, W.update));

export const periodName = (p: OverviewPeriod, f: Fmt) => (p === "today" ? f.tr("اليوم", "Today") : p === "yesterday" ? f.tr("أمس", "Yesterday") : f.tr("آخر 7 أيام", "Last 7 days"));
