import type { User } from "@/shared/api/types";
import type { GalaxyMoon } from "@/shared/ui";
import { PROJECT_STATE } from "./project-state";
import type { ProjectSummary } from "./types";

type Fmt = { tr: (ar: string, en: string) => string; lang: "ar" | "en"; pct: (x: number) => string; day: (iso: string) => string };

/**
 * The projects as small planets round the Projects planet (Yasser, 17 December 2026: "those [cards] should go away, the
 * smaller planets are the projects"). Each: its name, its state and progress under it, its colour by its state, and on
 * the mouse a card with its code, its tasks, what is late or stopped, its manager and its expected end. Screen readers
 * hear all of it as the moon's hint.
 */
export function projectMoons(list: ProjectSummary[], people: User[], f: Fmt): GalaxyMoon[] {
  const states = Object.keys(PROJECT_STATE);
  return list.map((p) => {
    const state = PROJECT_STATE[p.state];
    const ratio = p.tasks_total ? p.tasks_done / p.tasks_total : 0;
    const pm = people.find((u) => u.id === p.pm_id);
    const note = `${f.tr(state.ar, state.en)} · ${f.pct(ratio)}`;
    const lines = [
      p.code,
      f.tr(`المهام المكتملة: ${p.tasks_done} من ${p.tasks_total}`, `${p.tasks_done} of ${p.tasks_total} tasks done`),
      ...(p.tasks_late > 0 ? [f.tr(`${p.tasks_late} متأخرة`, `${p.tasks_late} late`)] : []),
      ...(p.tasks_blocked > 0 ? [f.tr(`${p.tasks_blocked} متوقفة`, `${p.tasks_blocked} blocked`)] : []),
      ...(pm ? [f.tr(`المدير: ${pm.name}`, `Manager: ${pm.name_en || pm.name}`)] : []),
      ...(p.end ? [f.tr(`الإنجاز المتوقع: ${f.day(p.end)}`, `Expected end: ${f.day(p.end)}`)] : []),
    ];
    return {
      key: String(p.id),
      label: f.lang === "en" && p.name_en ? p.name_en : p.name,
      href: `/projects/${p.id}`,
      tone: Math.max(0, states.indexOf(p.state)),
      note,
      lines,
      hint: ` ${note}. ${lines.join(". ")}`,
    };
  });
}
