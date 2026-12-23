import type { User } from "@/shared/api/types";
import { daysBetween } from "@/shared/lib/utils";
import type { GalaxyMoon, MoonTone } from "@/shared/ui";
import { PRIORITY } from "@/shared/ui";
import { PROJECT_STATE } from "../project-state";
import type { ProjectState, ProjectSummary } from "../types";

type Fmt = { tr: (ar: string, en: string) => string; lang: "ar" | "en"; pct: (x: number) => string; day: (iso: string) => string };

const STATE_TONE: Record<ProjectState, MoonTone> = { planned: "info", active: "ok", paused: "warn", done: "ok" };
const PRIORITY_TONE = { high: "bad", medium: "warn", low: "info" } as const;

/**
 * The projects as small planets round the Projects planet (Yasser, 17 December 2026: "those [cards] should go away, the
 * smaller planets are the projects"). Each: its name, its state and progress under it, its colour by its state, and on
 * the mouse a card (Yasser: "I want more information here"): its code, state and priority, its progress against the
 * time gone, its tasks (done, late, stopped) and people, its manager and dates with the days left, and the first words
 * of what it is about. Screen readers hear the same as the moon's hint.
 */
export function projectMoons(list: ProjectSummary[], people: User[], f: Fmt, today: string): GalaxyMoon[] {
  const states = Object.keys(PROJECT_STATE);
  // A deleted account is not a member any more (TSK-1240).
  const deleted = new Set(people.filter((u) => u.deleted_at).map((u) => u.id));
  return list.map((p) => {
    const state = PROJECT_STATE[p.state];
    const ratio = p.tasks_total ? p.tasks_done / p.tasks_total : 0;
    const pm = people.find((u) => u.id === p.pm_id);
    const pmName = pm ? (f.lang === "en" && pm.name_en ? pm.name_en : pm.name) : undefined;
    // Where the plan says it should be today: the share of its time gone (only with an end day).
    const span = p.end ? daysBetween(p.start, p.end) : 0;
    const planned = p.end && span > 0 && p.state !== "done" ? Math.max(0, Math.min(1, daysBetween(p.start, today) / span)) : undefined;
    const left = p.end && p.state !== "done" ? daysBetween(today, p.end) : undefined;
    const note = `${f.tr(state.ar, state.en)} · ${f.pct(ratio)}`;
    const leftText =
      left === undefined ? undefined : left < 0 ? f.tr(`متأخر ${-left} يوماً`, `${-left} days late`) : left === 0 ? f.tr("اليوم", "Today") : f.tr(`${left} يوماً`, `${left} days`);
    const words = p.description.replace(/\s+/g, " ").trim();
    const name = f.lang === "en" && p.name_en ? p.name_en : p.name;
    return {
      key: String(p.id),
      label: name,
      href: `/projects/${p.id}`,
      tone: Math.max(0, states.indexOf(p.state)),
      // Bigger with its work, and bigger still when something in it is late or stopped.
      weight: Math.min(1, 0.3 + Math.min(p.tasks_total, 40) / 80 + (p.tasks_late + p.tasks_blocked > 0 ? 0.25 : 0)),
      note,
      card: {
        kicker: p.trial ? `${p.code} · ${f.tr("تجريبي", "Trial")}` : p.code,
        chips: [
          { text: f.tr(state.ar, state.en), tone: STATE_TONE[p.state] },
          { text: f.tr(`أولوية ${PRIORITY[p.priority].ar}`, `${PRIORITY[p.priority].en} priority`), tone: PRIORITY_TONE[p.priority] },
          ...(p.uses_sprints ? [{ text: f.tr("بدورات", "Sprints"), tone: "info" as const }] : []),
        ],
        progress: { value: ratio, label: planned !== undefined ? f.tr(`الإنجاز · المخطط ${f.pct(planned)}`, `Done · planned ${f.pct(planned)}`) : f.tr("الإنجاز", "Done"), planned },
        stats: [
          { label: f.tr("مكتملة", "Done"), value: `${p.tasks_done}/${p.tasks_total}` },
          { label: f.tr("متأخرة", "Late"), value: String(p.tasks_late), tone: p.tasks_late > 0 ? "bad" : undefined },
          { label: f.tr("متوقفة", "Blocked"), value: String(p.tasks_blocked), tone: p.tasks_blocked > 0 ? "bad" : undefined },
          { label: f.tr("الأعضاء", "People"), value: String(p.member_ids.filter((id) => !deleted.has(id)).length) },
        ],
        rows: [
          ...(pmName ? [{ label: f.tr("المدير", "Manager"), value: pmName }] : []),
          { label: f.tr("البدء", "Start"), value: f.day(p.start) },
          { label: f.tr("الإنجاز المتوقع", "Expected end"), value: p.end ? f.day(p.end) : f.tr("بلا موعد", "No deadline") },
          ...(leftText ? [{ label: f.tr("المتبقي", "Time left"), value: leftText, tone: (left! < 0 ? "bad" : undefined) as MoonTone | undefined }] : []),
        ],
        text: words ? (words.length > 140 ? `${words.slice(0, 140)}…` : words) : undefined,
      },
      // A trial project says so in its name for screen readers too (the card shows it on the mouse).
      hint: ` ${note}. ${p.code}${p.trial ? f.tr(" · تجريبي", " · Trial") : ""}. ${f.tr(`المهام المكتملة ${p.tasks_done} من ${p.tasks_total}`, `${p.tasks_done} of ${p.tasks_total} tasks done`)}${p.tasks_late ? f.tr(`، ${p.tasks_late} متأخرة`, `, ${p.tasks_late} late`) : ""}${p.tasks_blocked ? f.tr(`، ${p.tasks_blocked} متوقفة`, `, ${p.tasks_blocked} blocked`) : ""}${pmName ? f.tr(`. المدير ${pmName}`, `. Manager ${pmName}`) : ""}${p.end ? f.tr(`. الإنجاز المتوقع ${f.day(p.end)}`, `. Expected end ${f.day(p.end)}`) : ""}`,
    };
  });
}
