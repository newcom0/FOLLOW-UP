import { PROJECT_STATE } from "@/features/projects";
import type { User } from "@/shared/api/types";
import type { GalaxyMoon, MoonTone } from "@/shared/ui";
import type { Overview } from "../types";

type Fmt = {
  tr: (ar: string, en: string) => string;
  lang: "ar" | "en";
  pct: (x: number) => string;
  day: (iso: string) => string;
};

/**
 * The Dashboard's and the Reports' small planets (Yasser, 17 December 2026: "every planet, when we press it, shows
 * what's inside as smaller planets"): the projects still running, red when behind their plan, and the teams. Each has
 * the card on the mouse: its progress against the plan, its tasks, its manager and dates. The page beside them keeps
 * its own lists and charts, so the moons are quiet (for the mouse; the page says the same to screen readers).
 */
export function overviewMoons(
  o: Overview,
  people: User[],
  f: Fmt,
  opts: {
    projectHref?: (id: number) => string;
    teamHref?: (id: number) => string;
  } = {},
): GalaxyMoon[] {
  const nameOf = (id: number) => {
    const u = people.find((x) => x.id === id);
    return u ? (f.lang === "en" && u.name_en ? u.name_en : u.name) : undefined;
  };
  const projects = o.projects
    .filter((p) => p.state !== "done")
    .map((p): GalaxyMoon => {
      const state = PROJECT_STATE[p.state];
      const bad = p.behind || p.overdue || p.late > 0;
      const note = `${f.tr(state.ar, state.en)} · ${f.pct(p.ratio)}`;
      const pm = nameOf(p.pm_id);
      return {
        key: `p-${p.id}`,
        label: f.lang === "en" && p.name_en ? p.name_en : p.name,
        href: opts.projectHref ? opts.projectHref(p.id) : `/projects/${p.id}`,
        tone: bad ? 1 : p.ratio >= p.planned_ratio ? 5 : 2,
        note,
        card: {
          kicker: p.code,
          chips: [
            {
              text: f.tr(state.ar, state.en),
              tone: p.state === "paused" ? "warn" : "ok",
            },
            ...(p.overdue
              ? [
                  {
                    text: f.tr("تجاوز موعده", "Past its end"),
                    tone: "bad" as MoonTone,
                  },
                ]
              : p.behind
                ? [
                    {
                      text: f.tr("خلف الخطة", "Behind plan"),
                      tone: "bad" as MoonTone,
                    },
                  ]
                : [
                    {
                      text: f.tr("على الخطة", "On plan"),
                      tone: "ok" as MoonTone,
                    },
                  ]),
          ],
          progress: {
            value: p.ratio,
            planned: p.planned_ratio,
            label: f.tr(
              `الإنجاز · المخطط ${f.pct(p.planned_ratio)}`,
              `Done · planned ${f.pct(p.planned_ratio)}`,
            ),
          },
          stats: [
            { label: f.tr("مكتملة", "Done"), value: `${p.done}/${p.total}` },
            {
              label: f.tr("متأخرة", "Late"),
              value: String(p.late),
              tone: p.late > 0 ? "bad" : undefined,
            },
            {
              label: f.tr("متوقفة", "Blocked"),
              value: String(p.blocked),
              tone: p.blocked > 0 ? "bad" : undefined,
            },
          ],
          rows: [
            ...(pm ? [{ label: f.tr("المدير", "Manager"), value: pm }] : []),
            {
              label: f.tr("الإنجاز المتوقع", "Expected end"),
              value: p.end ? f.day(p.end) : f.tr("بلا موعد", "No deadline"),
              tone: p.overdue ? ("bad" as MoonTone) : undefined,
            },
          ],
        },
        hint: ` ${note}. ${p.code}`,
      };
    });
  const teams = o.teams.map((t): GalaxyMoon => {
    const note = f.tr(`فريق · ${f.pct(t.ratio)}`, `Team · ${f.pct(t.ratio)}`);
    return {
      key: `t-${t.team_id}`,
      label: f.lang === "en" && t.name_en ? t.name_en : t.name,
      href: opts.teamHref ? opts.teamHref(t.team_id) : `/teams/${t.team_id}`,
      tone: 3,
      note,
      card: {
        kicker: f.tr(`فريق · ${t.members} أعضاء`, `Team · ${t.members} people`),
        progress: { value: t.ratio, label: f.tr("الإنجاز", "Done") },
        stats: [
          { label: f.tr("مفتوحة", "Open"), value: String(t.open) },
          { label: f.tr("منجزة", "Done"), value: String(t.done) },
          {
            label: f.tr("متأخرة", "Late"),
            value: String(t.late),
            tone: t.late > 0 ? "bad" : undefined,
          },
        ],
      },
      hint: ` ${note}`,
    };
  });
  return [...projects, ...teams];
}
