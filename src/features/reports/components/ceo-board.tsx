import { AlertTriangle, ArrowLeft, Bug, Check, CircleCheck, CircleDot, Clock, Eye, FolderKanban, Inbox, Minus, Plus, Sparkles, Users } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import type { Announcement } from "@/features/announcements";
import type { MonitorNote } from "@/features/monitoring";
import type { User } from "@/shared/api/types";
import { arN, enN, G, W } from "@/shared/lib/count-words";
import { useFmt } from "@/shared/lib/i18n";
import { cn } from "@/shared/lib/utils";
import { Avatar, greetingFor, ProgressBar, usePaged } from "@/shared/ui";
import { lastSprints, planHealth, podium, rankTeams, workFlow } from "../ceo-board";
import type { totals } from "../compute";
import type { Overview } from "../types";

/**
 * The CEO's dashboard (Yasser, 19 December 2026: a fintech landing page from Dribbble, "as the CEO's new dashboard,
 * made to suit our site"). The reference's parts, each holding the company's own numbers:
 * the hero with its glowing orb (the overall progress) and its row of names (the teams); four glass cards (the
 * numbers that matter today); a heading with ticks beside a framed chart (the projects against their plan, the
 * sprints); four steps (where the work is); the questions that open (the projects that need a decision); three plans
 * with the middle one raised (the teams); the big quote (the latest announcement) and the small ones (the staff);
 * and the closing light. Nothing here is invented: a part with no data says so.
 */
export function CeoBoard({
  viewer,
  o,
  t,
  users,
  announcements,
  inbox,
}: {
  viewer: User;
  o: Overview;
  t: ReturnType<typeof totals>;
  users: User[];
  announcements: Announcement[];
  inbox: MonitorNote[];
}) {
  const { tr, lang, num, day } = useFmt();
  const people = new Map(users.map((u) => [u.id, u]));
  // Who works here now: `users` also has the stopped and deleted accounts, for the names on old work.
  const staff = users.filter((u) => u.active).length;
  const nameOf = (u: Pick<User, "name" | "name_en">) => (lang === "en" && u.name_en ? u.name_en : u.name);
  const hello = greetingFor(new Date().getHours());
  const waiting = inbox.filter((n) => n.ceo_state === "new");
  const health = planHealth(o.projects);
  const flow = workFlow(o);

  return (
    <div className="cb flex flex-col gap-24 pb-10">
      {/* ── The hero ── */}
      <section aria-labelledby="dashboard-title" className="cb-hero relative isolate flex flex-col gap-10">
        <div className="grid items-center gap-8 md:grid-cols-[minmax(0,1fr)_17rem] lg:grid-cols-[minmax(0,1fr)_20rem]">
          <div className="flex flex-col items-start gap-5">
            <h1 id="dashboard-title" className="cb-pill">
              <Sparkles size={13} aria-hidden="true" />
              {tr("لوحة التحكم · المدير التنفيذي", "Dashboard · CEO")}
            </h1>
            <p className="cb-display">
              {tr(hello.ar, hello.en)}
              {tr("، ", ", ")}
              {nameOf(viewer).split(" ")[0]}.
              <br />
              <span className="text-muted">
                {t.attention.length > 0
                  ? tr(`${num(t.attention.length)} ${t.attention.length === 1 ? "مشروع ينتظر" : "مشاريع تنتظر"} قرارك.`, `${t.attention.length} ${t.attention.length === 1 ? "project waits" : "projects wait"} for you.`)
                  : tr("كل المشاريع على خطتها.", "Every project is on plan.")}
              </span>
            </p>
            <p className="max-w-md text-sm leading-relaxed text-muted">
              {tr(
                `نشطة: ${arN(t.projects.active, W.project)}. منجز ${num(t.tasks.done)} من ${arN(t.tasks.total, G.task)}، حتى ${day(o.today)}. كل ما في الشركة، في مكان واحد.`,
                `Active: ${enN(t.projects.active, W.project)}. ${t.tasks.done} of ${enN(t.tasks.total, W.task)} done, up to ${day(o.today)}. Everything in the company, in one place.`,
              )}
            </p>
            <div className="flex flex-wrap gap-3">
              <Link href="/reports" className="cb-btn cb-btn-solid">
                {tr("كل التقارير", "All reports")}
              </Link>
              <Link href="/inbox" className="cb-btn cb-btn-ghost">
                {tr("ملاحظات المتابعة", "Monitoring notes")}
                {waiting.length > 0 && <span className="cb-count">{num(waiting.length)}</span>}
              </Link>
            </div>
          </div>
          <Orb value={t.ratio} label={tr("الإنجاز الكلي", "Overall progress")} />
        </div>

        {/* The reference's "trusted by" row: the teams that carry the work, each opening its page. */}
        {o.teams.length > 0 && (
          <div className="relative flex flex-col items-center gap-4">
            <span aria-hidden="true" className="cb-wave" />
            <p className="text-xs text-muted">{tr("الفرق التي تعمل معك", "The teams working with you")}</p>
            <ul className="flex flex-wrap items-center justify-center gap-x-8 gap-y-3">
              {o.teams.map((team) => (
                <li key={team.team_id}>
                  <Link href={`/teams/${team.team_id}`} className="flex items-center gap-2 text-sm font-semibold text-text/80 transition-colors hover:text-text">
                    <Users size={16} aria-hidden="true" className="text-accent" />
                    <bdi>{nameOf(team)}</bdi>
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        )}
      </section>

      {/* ── Four glass cards: what matters today ── */}
      <section aria-labelledby="cb-today" className="flex flex-col gap-10">
        <Opener id="cb-today" pill={tr("اليوم", "Today")} title={tr("أهم ما في الشركة الآن", "What matters in the company now")} line={tr("أربعة أرقام، وكل واحد يفتح ما وراءه.", "Four numbers, each opening what is behind it.")} />
        <ul className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <Feature
            href="/?show=active"
            Icon={FolderKanban}
            value={num(t.projects.active)}
            title={tr("مشاريع نشطة", "Active projects")}
            note={tr(`مكتملة ${num(t.projects.done)} · متوقفة ${num(t.projects.paused)} · مخطط لها ${num(t.projects.planned)}`, `${t.projects.done} done · ${t.projects.paused} paused · ${t.projects.planned} planned`)}
          />
          <Feature
            href="/?show=attention"
            Icon={Clock}
            alert={t.tasks.late > 0}
            value={num(t.tasks.late)}
            title={tr("مهام متأخرة", "Late tasks")}
            note={tr(`المتبقي ${num(t.tasks.left)} · متوقفة ${num(t.tasks.blocked)}`, `${t.tasks.left} left · ${t.tasks.blocked} blocked`)}
          />
          <Feature
            href={o.bugs.late > 0 ? "/bugs?show=late" : "/bugs"}
            Icon={Bug}
            alert={o.bugs.late > 0}
            value={num(o.bugs.open)}
            title={tr("أخطاء مفتوحة", "Open bugs")}
            note={tr(`متأخرة ${num(o.bugs.late)} · حرجة ${num(o.bugs.critical_open)}`, `${o.bugs.late} late · ${o.bugs.critical_open} critical`)}
          />
          <Feature
            href="/inbox"
            Icon={Inbox}
            alert={waiting.length > 0}
            value={num(waiting.length)}
            title={tr("ينتظر قراءتك", "Waiting for you")}
            note={tr("ملاحظات المتابعة الجديدة", "New monitoring notes")}
          />
        </ul>
      </section>

      {/* ── A heading with ticks beside the framed chart ── */}
      <section aria-labelledby="cb-plan" className="grid items-center gap-10 lg:grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)]">
        <div className="flex flex-col items-start gap-5">
          <span className="cb-pill">
            <Sparkles size={13} aria-hidden="true" />
            {tr("المشاريع", "Projects")}
          </span>
          <h2 id="cb-plan" className="cb-title text-start">
            {tr("المشاريع النشطة أمام خطتها", "The running projects against their plan")}
          </h2>
          <ul className="flex flex-col gap-3 text-sm">
            <Tick ok>{tr(`${num(health.onPlan)} من ${num(health.running)} على خطتها.`, `${health.onPlan} of ${health.running} on plan.`)}</Tick>
            <Tick ok={health.behind === 0}>{tr(`${num(health.behind)} متأخرة عن الخطة بأكثر من 15 نقطة.`, `${health.behind} more than 15 points behind the plan.`)}</Tick>
            <Tick ok={health.overdue === 0}>{tr(`${num(health.overdue)} تجاوزت موعد انتهائها.`, `${health.overdue} past their end day.`)}</Tick>
          </ul>
          <Link href="/" className="cb-btn cb-btn-solid">
            {tr("افتح المشاريع", "Open the projects")}
          </Link>
        </div>
        <PlanFrame o={o} />
      </section>

      {/* ── Four steps: where the work is ── */}
      <section aria-labelledby="cb-flow" className="flex flex-col gap-12">
        <Opener id="cb-flow" pill={tr("سير العمل", "The flow")} title={tr("أين العمل الآن", "Where the work is now")} line={tr("مهام كل الموظفين، من فتحها إلى إنجازها.", "Everyone's tasks, from open to done.")} />
        <ol className="grid gap-x-4 gap-y-10 sm:grid-cols-2 xl:grid-cols-4">
          {[
            { Icon: CircleDot, value: flow.open, title: tr("مفتوحة", "Open"), note: tr(`منها متأخرة ${num(flow.late)}`, `${flow.late} of them late`) },
            { Icon: Eye, value: flow.review, title: tr("قيد المراجعة", "In review"), note: tr("تنتظر من يراجعها.", "Waiting for a reviewer.") },
            { Icon: AlertTriangle, value: flow.blocked, title: tr("متوقفة", "Blocked"), note: tr("تحتاج من يزيل ما يوقفها.", "Need what stops them removed.") },
            { Icon: CircleCheck, value: flow.done, title: tr("منجزة", "Done"), note: tr("أُنجزت في المشاريع التي تراها.", "Done in the projects you see.") },
          ].map((s, i) => (
            <li key={i} className={cn("cb-step", i % 2 === 1 && "xl:mt-8")}>
              <Link href="/reports?tab=people" className="cb-step-card">
                <span aria-hidden="true" className="cb-step-icon">
                  <s.Icon size={17} />
                </span>
                <span className="text-3xl font-semibold tabular-nums">{num(s.value)}</span>
                <span className="font-semibold">{s.title}</span>
                <span className="text-xs leading-relaxed text-muted">{s.note}</span>
                <span aria-hidden="true" className="cb-step-num">
                  {String(i + 1).padStart(2, "0")}
                </span>
              </Link>
            </li>
          ))}
        </ol>
      </section>

      {/* ── The questions that open: projects that need a decision ── */}
      <Decisions t={t} />

      {/* ── Three plans, the middle one raised: the teams ── */}
      <Teams o={o} />

      {/* ── The big quote and the small ones: the latest announcement, and the staff ── */}
      <News announcements={announcements} people={people} staff={staff} teams={o.teams.length} ratio={t.ratio} />
      <Staff o={o} people={people} />

      {/* ── The closing light ── */}
      <section aria-labelledby="cb-close" className="cb-close relative isolate flex flex-col items-center gap-5 overflow-hidden px-6 pt-14 pb-24 text-center">
        <span className="cb-pill">
          <Sparkles size={13} aria-hidden="true" />
          {tr("حتى اليوم", "So far")}
        </span>
        <h2 id="cb-close" className="cb-title">
          {tr(`المنجز حتى الآن: ${arN(t.tasks.done, W.task)}.`, `Done so far: ${enN(t.tasks.done, W.task)}.`)}
        </h2>
        <p className="max-w-md text-sm text-muted">
          {tr(`في الشركة ${arN(staff, W.person)}، وفيها ${arN(o.teams.length, W.team)} و${arN(t.projects.all, W.project)}. أداء كل واحد في صفحة الأداء.`, `${enN(staff, W.person)}, ${enN(o.teams.length, W.team)} and ${enN(t.projects.all, W.project)}. Each one's work is on the performance page.`)}
        </p>
        <Link href="/performance" className="cb-btn cb-btn-solid">
          {tr("افتح الأداء", "Open performance")}
        </Link>
        <span aria-hidden="true" className="cb-burst" />
      </section>

      <p className="text-xs text-faint">
        {tr(
          "«متأخر عن الخطة»: مشروع نشط إنجازه أقل من الخطة بأكثر من 15 نقطة (الخطة = الأيام المنقضية من مدته).",
          '"Behind the plan": an active project more than 15 points behind (the plan = the share of its days gone).',
        )}
        {" "}
        {tr(`الأرقام حتى ${day(o.today)}.`, `Numbers up to ${day(o.today)}.`)}
      </p>
    </div>
  );
}

/** A section's start, like the reference: a small badge, a big title, one quiet line. */
function Opener({ id, pill, title, line }: { id: string; pill: string; title: string; line: string }) {
  return (
    <div className="flex flex-col items-center gap-4 text-center">
      <span className="cb-pill">
        <Sparkles size={13} aria-hidden="true" />
        {pill}
      </span>
      <h2 id={id} className="cb-title">
        {title}
      </h2>
      <p className="max-w-lg text-sm text-muted">{line}</p>
    </div>
  );
}

/**
 * The glowing orb: rings of light turning slowly round a core, the overall progress in its middle and as an arc
 * round it. Drawn in SVG and CSS (no picture); the rings stand still with "reduce motion".
 */
function Orb({ value, label }: { value: number; label: string }) {
  const { pct } = useFmt();
  const r = 46;
  const around = 2 * Math.PI * r;
  return (
    <div role="img" aria-label={`${label}: ${pct(value)}`} className="cb-orb mx-auto">
      <svg viewBox="0 0 100 100" aria-hidden="true" className="absolute inset-0 size-full overflow-visible">
        <defs>
          <linearGradient id="cb-ring" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="var(--brand-a)" />
            <stop offset="55%" stopColor="var(--accent)" />
            <stop offset="100%" stopColor="var(--brand-c)" />
          </linearGradient>
        </defs>
        <g className="cb-rings">
          {[0, 36, 72, 108, 144].map((a, i) => (
            <ellipse key={a} cx="50" cy="50" rx="36" ry={12 + i * 5} transform={`rotate(${a} 50 50)`} fill="none" stroke="url(#cb-ring)" strokeWidth={i % 2 ? 0.5 : 0.9} opacity={0.35 + i * 0.1} />
          ))}
        </g>
        <g className="cb-rings cb-rings-back">
          {[18, 90, 162].map((a) => (
            <ellipse key={a} cx="50" cy="50" rx="40" ry="20" transform={`rotate(${a} 50 50)`} fill="none" stroke="url(#cb-ring)" strokeWidth="0.4" opacity="0.4" />
          ))}
        </g>
        <circle cx="50" cy="50" r={r} fill="none" stroke="currentColor" strokeOpacity="0.08" strokeWidth="1.2" />
        <circle cx="50" cy="50" r={r} fill="none" stroke="url(#cb-ring)" strokeWidth="1.6" strokeLinecap="round" strokeDasharray={`${around * Math.min(1, value)} ${around}`} transform="rotate(-90 50 50)" />
      </svg>
      <span className="relative flex flex-col items-center">
        <span className="text-4xl font-semibold tabular-nums">{pct(value)}</span>
        <span className="text-xs text-muted">{label}</span>
      </span>
    </div>
  );
}

/** One glass card: a glowing icon, the number, what it is, and the way in. The whole card opens it. */
function Feature({ href, Icon, value, title, note, alert }: { href: string; Icon: typeof Bug; value: string; title: string; note: string; alert?: boolean }) {
  const { tr } = useFmt();
  return (
    <li>
      <Link href={href} className="cb-card group flex h-full flex-col items-center gap-3 px-5 pt-7 pb-5 text-center">
        <span aria-hidden="true" className={cn("cb-icon", alert && "cb-icon-alert")}>
          <Icon size={18} />
        </span>
        <span className={cn("text-3xl font-semibold tabular-nums", alert && "text-danger")}>{value}</span>
        <span className="font-semibold">{title}</span>
        <span className="text-xs leading-relaxed text-muted">{note}</span>
        <span className="mt-auto inline-flex items-center gap-1.5 pt-2 text-xs font-medium text-text/80 group-hover:text-text">
          {tr("افتح", "Open")}
          <ArrowLeft size={13} aria-hidden="true" className="transition-transform group-hover:-translate-x-0.5 ltr:rotate-180 ltr:group-hover:translate-x-0.5" />
        </span>
      </Link>
    </li>
  );
}

function Tick({ ok, children }: { ok: boolean; children: React.ReactNode }) {
  return (
    <li className="flex items-start gap-2.5">
      <span aria-hidden="true" className={cn("mt-0.5 flex size-5 shrink-0 items-center justify-center rounded-full", ok ? "bg-accent text-on-accent" : "bg-danger text-white")}>
        {ok ? <Check size={12} strokeWidth={3} /> : <Minus size={12} strokeWidth={3} />}
      </span>
      <span>{children}</span>
    </li>
  );
}

/**
 * The framed screen of the reference (its chart of green bars): two views, switched by the dots under it. The sprints:
 * a column for each of the last ones, done below and left above. The projects: each one's progress against its plan.
 */
function PlanFrame({ o }: { o: Overview }) {
  const { tr, lang, num, pct } = useFmt();
  const sprints = lastSprints(o.sprints);
  const views = [
    ...(sprints.list.length ? [{ key: "sprints" as const, label: tr("السبرنتات", "Sprints") }] : []),
    { key: "projects" as const, label: tr("المشاريع", "Projects") },
  ];
  const [view, setView] = useState(views[0].key);
  const name = (p: { name: string; name_en?: string }) => (lang === "en" && p.name_en ? p.name_en : p.name);
  return (
    <figure className="flex flex-col items-center gap-3">
      <div className="cb-frame w-full p-4 sm:p-5">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
          <figcaption className="text-sm font-semibold">{view === "sprints" ? tr("إنجاز آخر السبرنتات", "The last sprints") : tr("إنجاز المشاريع أمام الخطة", "Projects against the plan")}</figcaption>
          <span className="flex items-center gap-3 text-[11px] text-muted">
            <span className="inline-flex items-center gap-1">
              <span aria-hidden="true" className="size-2 rounded-full bg-success" />
              {tr("منجزة", "Done")}
            </span>
            <span className="inline-flex items-center gap-1">
              <span aria-hidden="true" className="size-2 rounded-full bg-text/20" />
              {view === "sprints" ? tr("متبقية", "Left") : tr("الخطة", "Plan")}
            </span>
          </span>
        </div>
        {view === "sprints" ? (
          <ol aria-label={tr("آخر السبرنتات", "The last sprints")} className="flex h-48 items-end gap-2">
            {sprints.list.map((s) => {
              const all = s.done + s.left;
              return (
                <li key={`${s.project_id}-${s.sprint_id}`} className="flex h-full min-w-0 flex-1 flex-col items-center justify-end gap-1.5" title={`${s.name}: ${s.done} / ${all}`}>
                  <span className="text-[11px] font-medium text-muted tabular-nums">{num(s.done)}</span>
                  <span className="flex w-full max-w-10 flex-col overflow-hidden rounded-md" style={{ height: `${Math.max(6, (all / sprints.tallest) * 100)}%` }}>
                    <span className="bg-text/15" style={{ flexGrow: s.left }} />
                    <span className="bg-success" style={{ flexGrow: s.done }} />
                  </span>
                  <span dir="auto" className="w-full truncate text-center text-[10px] text-faint">
                    {s.name}
                  </span>
                  <span className="sr-only">{tr(`منجزة ${num(s.done)} من ${num(all)}`, `${s.done} of ${all} done`)}</span>
                </li>
              );
            })}
          </ol>
        ) : (
          <ul className="flex flex-col gap-3.5">
            {o.projects.map((p) => (
              <li key={p.id}>
                <Link href={`/projects/${p.id}`} className="flex flex-col gap-1.5 rounded-lg px-1 py-0.5 hover:bg-text/5">
                  <span className="flex items-center justify-between gap-2 text-xs">
                    <bdi className="truncate font-medium">{name(p)}</bdi>
                    <span className="shrink-0 text-muted tabular-nums">
                      {pct(p.ratio)} / {pct(p.planned_ratio)}
                    </span>
                  </span>
                  <ProgressBar value={p.ratio} planned={p.planned_ratio} label={tr(`إنجاز ${name(p)}`, `${name(p)} progress`)} />
                </Link>
              </li>
            ))}
          </ul>
        )}
      </div>
      {views.length > 1 && (
        <div role="group" aria-label={tr("ما يعرضه الإطار", "What the frame shows")} className="flex items-center gap-1.5">
          {views.map((v) => (
            <button key={v.key} type="button" aria-pressed={view === v.key} aria-label={v.label} onClick={() => setView(v.key)} className="flex h-8 items-center px-1">
              <span aria-hidden="true" className={cn("block h-2 rounded-full transition-all", view === v.key ? "w-6 bg-accent" : "w-2 bg-text/25")} />
            </button>
          ))}
        </div>
      )}
    </figure>
  );
}

/** The reference's questions: each project that needs a decision opens to its numbers and the way to its board. */
function Decisions({ t }: { t: ReturnType<typeof totals> }) {
  const { tr, lang, num, pct, day } = useFmt();
  const { items, pager, top } = usePaged(t.attention, { size: 5, param: null, label: tr("صفحات المشاريع التي تحتاج إلى قرار", "Pages of projects that need a decision") });
  const name = (p: { name: string; name_en?: string }) => (lang === "en" && p.name_en ? p.name_en : p.name);
  return (
    <section aria-labelledby="attention-title" className="mx-auto flex w-full max-w-2xl flex-col gap-10">
      <Opener id="attention-title" pill={tr("قراراتك", "Your decisions")} title={tr("مشاريع تحتاج إلى قرار", "Projects that need a decision")} line={tr("متأخرة عن خطتها، أو تجاوزت موعد انتهائها.", "Behind their plan, or past their end day.")} />
      {t.attention.length === 0 ? (
        <p className="cb-faq px-5 py-4 text-center text-sm text-muted">{tr("كل المشاريع في موعدها وعلى خطتها.", "Every project is on time and on plan.")}</p>
      ) : (
        <>
          <ul ref={top} className="flex flex-col gap-3">
            {items.map((p, i) => (
              <li key={p.id}>
                <details className="cb-faq group" open={i === 0}>
                  <summary className="flex cursor-pointer list-none items-center justify-between gap-3 px-5 py-4 text-sm font-semibold [&::-webkit-details-marker]:hidden">
                    <span className="flex min-w-0 flex-wrap items-center gap-2">
                      <bdi>{name(p)}</bdi>
                      <span className={cn("text-xs font-medium", p.overdue ? "text-danger" : "text-accent-ink")}>
                        {p.overdue ? tr(`تجاوز موعده ${day(p.end)}`, `Past its end, ${day(p.end)}`) : tr("متأخر عن الخطة", "Behind the plan")}
                      </span>
                    </span>
                    <Plus size={17} aria-hidden="true" className="shrink-0 group-open:hidden" />
                    <Minus size={17} aria-hidden="true" className="hidden shrink-0 group-open:block" />
                  </summary>
                  <div className="flex flex-col gap-3 border-t border-text/10 px-5 pt-3 pb-4 text-sm text-muted">
                    <ProgressBar value={p.ratio} planned={p.planned_ratio} label={tr(`إنجاز ${name(p)}`, `${name(p)} progress`)} />
                    <p>
                      {tr(
                        `أُنجز ${pct(p.ratio)} والخطة تقول ${pct(p.planned_ratio)}. مهام متأخرة ${num(p.late)} · متوقفة ${num(p.blocked)} · منجزة ${num(p.done)} من ${num(p.total)}.`,
                        `${pct(p.ratio)} done where the plan says ${pct(p.planned_ratio)}. ${p.late} late · ${p.blocked} blocked · ${p.done} of ${p.total} done.`,
                      )}
                    </p>
                    <Link href={`/projects/${p.id}`} className="inline-flex items-center gap-1.5 self-start font-medium text-text hover:underline">
                      {tr(`افتح ${name(p)}`, `Open ${name(p)}`)}
                      <ArrowLeft size={14} aria-hidden="true" className="ltr:rotate-180" />
                    </Link>
                  </div>
                </details>
              </li>
            ))}
          </ul>
          {pager}
        </>
      )}
    </section>
  );
}

/** The reference's three plans, the middle one raised: the three teams at the top, by work done or by late tasks. */
function Teams({ o }: { o: Overview }) {
  const { tr, lang, num, pct } = useFmt();
  const [by, setBy] = useState<"done" | "late">("done");
  const top = rankTeams(o.teams, by).slice(0, 3);
  const first = top[0];
  const name = (x: { name: string; name_en?: string }) => (lang === "en" && x.name_en ? x.name_en : x.name);
  return (
    <section aria-labelledby="teams-title" className="flex flex-col gap-10">
      <Opener id="teams-title" pill={tr("الفرق", "Teams")} title={tr("مستوى الفرق", "Team levels")} line={tr("الأولى في الوسط: بالإنجاز، أو بالتأخر.", "The first in the middle: by work done, or by late tasks.")} />
      {o.teams.length === 0 ? (
        <p className="text-center text-sm text-muted">{tr("لا توجد مهام لفرق بعد.", "No team tasks yet.")}</p>
      ) : (
        <>
          <div role="group" aria-label={tr("رتّب الفرق", "Order the teams")} className="cb-seg mx-auto">
            <button type="button" aria-pressed={by === "done"} onClick={() => setBy("done")}>
              {tr("الأعلى إنجازاً", "Most done")}
            </button>
            <button type="button" aria-pressed={by === "late"} onClick={() => setBy("late")}>
              {tr("الأكثر تأخراً", "Most late")}
            </button>
          </div>
          <ul className="flex flex-wrap items-start justify-center gap-4">
            {podium(top).map((team) => {
              const raised = team === first;
              return (
                <li key={team.team_id} className={cn("w-full md:w-[calc((100%-2rem)/3)]", raised && "order-first md:order-none")}>
                  <Link href={`/teams/${team.team_id}`} className={cn("cb-card cb-plan flex flex-col gap-4 p-5", raised && "cb-plan-raised")}>
                    <span className="flex items-center justify-between gap-2">
                      <bdi className="text-sm font-medium">{name(team)}</bdi>
                      {raised && <span className="cb-pill py-0.5 text-[10px]">{by === "done" ? tr("الأعلى", "Top") : tr("يحتاج نظرة", "Needs a look")}</span>}
                    </span>
                    <span className="flex flex-col">
                      <span className="text-4xl font-semibold tabular-nums">{pct(team.ratio)}</span>
                      <span className="text-xs text-muted">{tr(`من مهامه منجزة · ${arN(team.members, W.person)}`, `of its tasks done · ${enN(team.members, W.person)}`)}</span>
                    </span>
                    <span className={cn("cb-btn justify-center", raised ? "cb-btn-solid" : "cb-btn-ghost")}>{tr("افتح الفريق", "Open the team")}</span>
                    <span className="text-center text-[10px] tracking-wide text-faint uppercase">{tr("ما لديه الآن", "What it has now")}</span>
                    <ul className="flex flex-col gap-2 text-xs">
                      <Tick ok>{tr(`مفتوحة ${num(team.open)}`, `${team.open} open`)}</Tick>
                      <Tick ok>{tr(`منجزة ${num(team.done)}`, `${team.done} done`)}</Tick>
                      <Tick ok={team.late === 0}>{tr(`متأخرة ${num(team.late)}`, `${team.late} late`)}</Tick>
                    </ul>
                  </Link>
                </li>
              );
            })}
          </ul>
          {o.teams.length > 3 && (
            <Link href="/teams" className="mx-auto text-sm text-muted hover:text-text">
              {tr(`كل الفرق (${num(o.teams.length)})`, `All teams (${o.teams.length})`)}
            </Link>
          )}
        </>
      )}
    </section>
  );
}

/** The reference's big quote: the latest announcement, its writer's picture, and three of the company's numbers. */
function News({ announcements, people, staff, teams, ratio }: { announcements: Announcement[]; people: Map<number, User>; staff: number; teams: number; ratio: number }) {
  const { tr, lang, num, pct, day } = useFmt();
  const [lead, ...rest] = announcements;
  const author = lead && people.get(lead.author_id);
  return (
    <section aria-labelledby="news-title" className="flex flex-col gap-10">
      <Opener id="news-title" pill={tr("الإعلانات", "Announcements")} title={tr("آخر الإعلانات", "Latest announcements")} line={tr("ما قيل للشركة أخيراً، ومن رآه.", "What the company was told last, and who saw it.")} />
      {!lead ? (
        <p className="text-center text-sm text-muted">{tr("لا إعلانات بعد.", "No announcements yet.")}</p>
      ) : (
        <>
          <Link href={`/announcements/${lead.id}`} className="cb-card grid gap-6 p-5 sm:grid-cols-[11rem_minmax(0,1fr)] sm:p-6">
            <span className="cb-portrait relative flex aspect-square items-center justify-center overflow-hidden rounded-xl">
              {author && <Avatar user={author} size="xxl" className="size-24 text-3xl" />}
              {author && (
                <span className="absolute inset-x-2 bottom-2 rounded-lg bg-bg/70 px-2 py-1 text-start text-[11px] leading-tight">
                  <bdi className="block font-semibold">{lang === "en" && author.name_en ? author.name_en : author.name}</bdi>
                  <span className="text-muted">{day(lead.created_at)}</span>
                </span>
              )}
            </span>
            <span className="flex min-w-0 flex-col gap-5">
              <span className="flex flex-col gap-2">
                <bdi className="text-lg leading-relaxed font-semibold">«{lead.title}»</bdi>
                <span dir="auto" className="line-clamp-3 text-sm leading-relaxed text-muted">
                  {lead.body}
                </span>
              </span>
              <span className="grid grid-cols-3 gap-3">
                <Stat value={`${num(lead.seen_count)}/${num(lead.audience_count)}`} label={tr("رأوا الإعلان", "Have seen it")} />
                <Stat value={num(staff)} label={tr("في الشركة", "In the company")} />
                <Stat value={pct(ratio)} label={tr(`إنجاز ${arN(teams, G.team)}`, `Done, ${enN(teams, W.team)}`)} />
              </span>
            </span>
          </Link>
          {rest.length > 0 && (
            <ul className="grid gap-4 sm:grid-cols-2">
              {rest.slice(0, 2).map((a) => (
                <li key={a.id}>
                  <Link href={`/announcements/${a.id}`} className="cb-card flex h-full flex-col gap-2 p-4 text-sm">
                    <bdi className="font-semibold">{a.title}</bdi>
                    <span className="text-xs text-muted">{tr(`شاهده ${num(a.seen_count)} من ${num(a.audience_count)}`, `seen by ${a.seen_count} of ${a.audience_count}`)}</span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
          <Link href="/announcements" className="mx-auto text-sm text-muted hover:text-text">
            {tr("كل الإعلانات", "All announcements")}
          </Link>
        </>
      )}
    </section>
  );
}

function Stat({ value, label }: { value: string; label: string }) {
  return (
    <span className="flex flex-col gap-0.5">
      <span className="text-2xl font-semibold tabular-nums">{value}</span>
      <span className="text-[11px] text-muted">{label}</span>
    </span>
  );
}

/** The reference's small quotes: a card for each person, their open, done and late tasks. The whole card opens them. */
function Staff({ o, people }: { o: Overview; people: Map<number, User> }) {
  const { tr, lang, num } = useFmt();
  const { items, pager, top } = usePaged(o.people, { size: 6, param: null, label: tr("صفحات ملخص الموظفين", "Staff summary pages") });
  return (
    <section aria-labelledby="staff-title" className="flex flex-col gap-6">
      <h2 id="staff-title" className="text-center text-lg font-semibold">
        {tr("ملخص الموظفين", "Staff summary")}
      </h2>
      <ul ref={top} className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {items.map((r) => {
          const u = people.get(r.user_id);
          return (
            <li key={r.user_id}>
              <Link href={`/performance/${r.user_id}`} className="cb-card flex h-full flex-col gap-3 p-4">
                <span className="text-xs leading-relaxed text-muted">
                  {tr(`مفتوحة ${num(r.open)} · قيد المراجعة ${num(r.in_review)} · منجزة ${num(r.done)}`, `${r.open} open · ${r.in_review} in review · ${r.done} done`)}
                  {r.late > 0 && <span className="text-danger">{tr(` · متأخرة ${num(r.late)}`, ` · ${r.late} late`)}</span>}
                </span>
                <span className="mt-auto flex items-center gap-2.5">
                  {u && <Avatar user={u} size="sm" className="size-8" />}
                  <span className="flex min-w-0 flex-col">
                    <bdi className="truncate text-sm font-semibold">{u ? (lang === "en" && u.name_en ? u.name_en : u.name) : "-"}</bdi>
                    {u?.title && (
                      <bdi className="truncate text-[11px] text-muted">{u.title}</bdi>
                    )}
                  </span>
                </span>
              </Link>
            </li>
          );
        })}
      </ul>
      {pager}
    </section>
  );
}
