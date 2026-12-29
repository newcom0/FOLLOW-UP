import { Printer, Save, Send } from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { presetPeriods } from "@/features/performance";
import { ApiError } from "@/shared/api";
import type { User } from "@/shared/api/types";
import { arN, G } from "@/shared/lib/count-words";
import { useDraft } from "@/shared/lib/draft";
import { useFmt } from "@/shared/lib/i18n";
import { useUser } from "@/shared/lib/session";
import { useLoad } from "@/shared/lib/use-load";
import { cn, today as todayIso } from "@/shared/lib/utils";
import { Button, ErrorBox, errorText, Field, Input, LoadingBlock, PeoplePicker, printPart, ProgressBar, Select, Skeleton, Textarea, useToast } from "@/shared/ui";
import { monitoringApi } from "../api";
import { againstPlan, draftSummary, periodProblem } from "../report";
import { NOTE_LIMITS as L } from "../rules";
import type { MonitorNote, ReportFacts, ReportPeriod } from "../types";

type Preset = "week" | "d30" | "d90" | "year" | "custom";
/** A date is typed in three pieces: the numbers are counted this long after the last one. */
const TYPING_MS = 700;

/**
 * The report builder for one team, person or project (the Nodes design: chosen on the map). The numbers are counted at
 * once and again when the period changes; the text is written from them until she changes it herself. Then she adds her
 * words and saves it, prints it, or sends it to the CEO and to anyone else. What she wrote stays until it is saved, also
 * when the window closes or the numbers can't be counted. Give it a `key` for each thing it is about.
 */
export function ReportWriter({ about, users, onSaved }: { about: { type: "team" | "person" | "project"; id: number }; users: User[]; onSaved: (note: MonitorNote) => void }) {
  const fmt = useFmt();
  const { tr, num, day, dateTime, lang } = fmt;
  const user = useUser();
  const toast = useToast();
  const today = todayIso();
  const presets: Record<Exclude<Preset, "custom">, ReportPeriod> = { week: { from: todayIso(-6), to: today }, ...presetPeriods(today) };
  // `title` and `text`: her own words, once she changed them (null: written from the numbers). Counting again keeps them.
  const empty = { period: presets.week, own: false, title: null as string | null, text: null as string | null, comments: "", toCeo: true, others: false, shareIds: [] as number[] };
  const [draft, setDraft] = useDraft(`report/${about.type}/${about.id}`, empty);
  const { period, own, title, text, comments, toCeo, others, shareIds } = draft;
  const write = useCallback((some: Partial<typeof draft>) => setDraft((old) => ({ ...old, ...some })), [setDraft]);
  const load = useLoad(() => monitoringApi.reportFacts(about, period), [about.type, about.id, period.from, period.to]);
  // The days as they stand in the two fields: they are the report's period once they are right.
  const [typed, setTyped] = useState(period);
  const [wrongDays, setWrongDays] = useState<ReturnType<typeof periodProblem>>(null);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState<"save" | "send" | null>(null);
  const paper = useRef<HTMLElement>(null);

  const typing = typed.from !== period.from || typed.to !== period.to;
  const settle = useCallback(() => {
    const wrong = periodProblem(typed);
    setWrongDays(wrong);
    if (!wrong) write({ period: typed });
  }, [typed, write]);
  useEffect(() => {
    if (!typing) return;
    const wait = setTimeout(settle, TYPING_MS);
    return () => clearTimeout(wait);
  }, [typing, settle]);
  const type = (some: Partial<ReportPeriod>) => {
    setTyped({ ...typed, ...some });
    setWrongDays(null);
  };

  // The last numbers that were counted: they stay, dimmed, while others are asked for or can't be counted.
  const [facts, setFacts] = useState(load.data);
  if (load.data && load.data !== facts) setFacts(load.data);
  const failed = load.state.status === "error";
  const cause = load.state.status === "error" ? load.state.error : null;
  if (failed && !facts) return <ErrorBox error={cause} onRetry={load.reload} />;
  if (!facts)
    return (
      <LoadingBlock className="flex flex-col gap-3">
        <Skeleton className="h-9 w-40" />
        <Skeleton className="h-48" />
      </LoadingBlock>
    );
  const badPeriod = cause instanceof ApiError ? cause.errors?.period : undefined;
  const daysError = wrongDays === "day" ? tr("اكتب يومي البداية والنهاية.", "Enter the first and the last day.") : wrongDays === "order" ? tr("بداية الفترة بعد نهايتها.", "The period starts after it ends.") : (badPeriod ?? errors.period);
  const name = (lang === "en" && facts.about.label_en) || facts.about.label || "";
  const days = `${day(facts.period.from)} – ${day(facts.period.to)}`;
  const heading = title ?? tr(`تقرير ${name}: ${days}`, `Report on ${name}: ${days}`);
  const summary = text ?? draftSummary(facts, fmt);
  const body = comments.trim() ? `${summary.trim()}\n\n${tr("ملاحظاتي وتوصياتي:", "My comments and recommendations:")}\n${comments.trim()}` : summary.trim();
  // The numbers did not come, for a reason that is not the days: said in their place.
  const noNumbers = failed && !daysError;
  // The numbers on screen are not those of the days that are chosen.
  const stale = facts.period.from !== typed.from || facts.period.to !== typed.to;
  const current: Preset = own ? "custom" : ((Object.keys(presets) as (keyof typeof presets)[]).find((k) => presets[k].from === period.from && presets[k].to === period.to) ?? "custom");
  const recipients = shareIds.length > 0 && others ? shareIds : [];

  const save = async (send: boolean) => {
    const problems: Record<string, string> = {};
    if (!heading.trim()) problems.title = tr("اكتب عنواناً.", "Enter a title.");
    if (!summary.trim()) problems.summary = tr("اكتب نص التقرير.", "Write the report's text.");
    if (body.length > L.body) problems.comments = tr("التقرير أطول من المسموح: اختصر قليلاً.", "The report is too long: shorten it a little.");
    setErrors(problems);
    if (Object.keys(problems).length) return;
    setBusy(send ? "send" : "save");
    try {
      const note = await monitoringApi.create({ kind: "report", title: heading.trim(), body, about, period: facts.period, send: send && toCeo, ...(send && recipients.length ? { share_ids: recipients } : {}) });
      const to = [send && toCeo ? tr("المدير التنفيذي", "the CEO") : "", send && recipients.length ? tr(arN(recipients.length, G.otherPerson), `${num(recipients.length)} other people`) : ""].filter(Boolean);
      toast(to.length ? tr(`حُفظ التقرير وأُرسل إلى ${to.join(" و")}.`, `The report was saved and sent to ${to.join(" and ")}.`) : tr("حُفظ التقرير.", "The report was saved."));
      setDraft(empty);
      onSaved(note);
    } catch (e) {
      if (e instanceof ApiError && e.errors) setErrors({ ...e.errors, ...(e.errors.body ? { summary: e.errors.body } : {}) });
      else toast(errorText(e, tr), "danger");
      setBusy(null);
    }
  };

  return (
    <article ref={paper} aria-label={tr("التقرير", "The report")} className="win-paper flex flex-col gap-5">
      <h2 dir="auto" className="hidden text-xl font-semibold print:block">
        {heading}
      </h2>
      <div className="flex flex-wrap items-center gap-2 print:hidden">
        <Select
          aria-label={tr("الفترة", "Period")}
          value={current}
          onChange={(e) => {
            const k = e.target.value as Preset;
            if (k === "custom") return write({ own: true });
            write({ own: false, period: presets[k] });
            setTyped(presets[k]);
            setWrongDays(null);
          }}
          className="h-9 w-auto"
        >
          <option value="week">{tr("آخر 7 أيام", "Last 7 days")}</option>
          <option value="d30">{tr("آخر 30 يوماً", "Last 30 days")}</option>
          <option value="d90">{tr("آخر 90 يوماً", "Last 90 days")}</option>
          <option value="year">{tr("هذه السنة", "This year")}</option>
          <option value="custom">{tr("فترة أخرى…", "Other period…")}</option>
        </Select>
        {current === "custom" && (
          <>
            <Input type="date" aria-label={tr("من", "From")} aria-describedby="rw-days" value={typed.from} invalid={!!daysError} onChange={(e) => type({ from: e.target.value })} onBlur={settle} className="h-9 w-auto" />
            <Input type="date" aria-label={tr("إلى", "To")} aria-describedby="rw-days" value={typed.to} invalid={!!daysError} onChange={(e) => type({ to: e.target.value })} onBlur={settle} className="h-9 w-auto" />
          </>
        )}
        <p id="rw-days" role="status" className="w-full text-[13px] text-danger empty:hidden">
          {daysError}
        </p>
      </div>

      {noNumbers && <ErrorBox error={cause} onRetry={load.reload} />}
      <div className={cn("flex flex-col gap-5 transition-opacity", stale && "opacity-50", noNumbers && "hidden")} aria-busy={stale}>
        <Numbers facts={facts} />
        {facts.rows.length > 0 && (
          <section aria-label={facts.about.type === "person" ? tr("حسب المشروع", "By project") : tr("حسب الشخص", "By person")} className="flex flex-col">
            <h3 className="pb-1 text-xs font-medium text-muted">{facts.about.type === "person" ? tr("حسب المشروع", "By project") : tr("حسب الشخص", "By person")}</h3>
            <ul className="flex flex-col divide-y divide-line">
              {facts.rows.map((r) => {
                const label = (lang === "en" && r.label_en) || r.label;
                return (
                  <li key={`${r.type}-${r.id}`}>
                    <Link href={r.type === "person" ? `/performance/${r.id}` : `/projects/${r.id}`} className="-mx-2 flex flex-col gap-1.5 rounded-lg px-2 py-2.5 hover:bg-chip">
                      <span className="flex items-baseline gap-2 text-sm">
                        <span dir="auto" className="min-w-0 flex-1 truncate font-medium">
                          {label}
                        </span>
                        {r.late + r.blocked > 0 && (
                          <span className="shrink-0 text-xs text-danger">
                            {[r.late && tr(`${r.late} متأخرة`, `${r.late} late`), r.blocked && tr(`${r.blocked} متوقفة`, `${r.blocked} blocked`)].filter(Boolean).join(tr("، ", ", "))}
                          </span>
                        )}
                        <span className="num shrink-0 text-xs text-muted">
                          {num(r.done)}/{num(r.assigned)}
                        </span>
                      </span>
                      <ProgressBar value={r.completion} label={tr(`إنجاز ${label}`, `${label}'s completion`)} />
                    </Link>
                  </li>
                );
              })}
            </ul>
          </section>
        )}
      </div>

      <div className="flex flex-col gap-4 border-t border-line pt-4 print:hidden">
        <Field label={tr("عنوان التقرير", "Report title")} htmlFor="rw-title" error={errors.title}>
          <Input id="rw-title" dir="auto" maxLength={L.title} value={heading} invalid={!!errors.title} onChange={(e) => write({ title: e.target.value })} />
        </Field>
        <Field label={tr("نص التقرير", "The report")} hint={tr("كُتب من الأرقام، عدّله كما تشاء.", "Written from the numbers; change it as you like.")} htmlFor="rw-text" error={errors.summary}>
          <Textarea id="rw-text" dir="auto" rows={8} maxLength={L.body} value={summary} invalid={!!errors.summary} onChange={(e) => write({ text: e.target.value })} />
        </Field>
        <Field label={tr("ملاحظاتي وتوصياتي", "My comments and recommendations")} hint={tr("اختياري.", "Optional.")} htmlFor="rw-comments" error={errors.comments}>
          <Textarea id="rw-comments" dir="auto" rows={3} maxLength={L.body} value={comments} invalid={!!errors.comments} onChange={(e) => write({ comments: e.target.value })} />
        </Field>
        <fieldset className="flex flex-col gap-2.5">
          <legend className="mb-2 text-sm font-medium">{tr("أرسله إلى", "Send it to")}</legend>
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" checked={toCeo} onChange={(e) => write({ toCeo: e.target.checked })} className="size-4 accent-[var(--accent)]" />
            {tr("المدير التنفيذي", "The CEO")}
          </label>
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" checked={others} onChange={(e) => write({ others: e.target.checked })} className="size-4 accent-[var(--accent)]" />
            {tr("أشخاص آخرون", "Other people")}
          </label>
          {others && <PeoplePicker people={users.filter((u) => u.active && u.id !== user.id && u.role !== "ceo")} value={shareIds} onChange={(ids) => write({ shareIds: ids })} error={errors.share_ids} legend={{ ar: "إلى", en: "To" }} />}
        </fieldset>
      </div>
      {/* What prints: her words as plain text. */}
      <p dir="auto" className="hidden text-sm leading-relaxed whitespace-pre-line print:block">
        {body}
      </p>

      <footer className="flex flex-col gap-3 border-t border-line pt-4 print:hidden">
        <div className="flex flex-wrap gap-2">
          <Button onClick={() => save(true)} disabled={!!busy || stale || (!toCeo && !recipients.length)}>
            <Send size={15} aria-hidden="true" className="rtl:-scale-x-100" />
            {busy === "send" ? tr("جارٍ الإرسال…", "Sending…") : tr("احفظ وأرسل", "Save and send")}
          </Button>
          <Button variant="secondary" onClick={() => save(false)} disabled={!!busy || stale}>
            <Save size={15} aria-hidden="true" />
            {busy === "save" ? tr("جارٍ الحفظ…", "Saving…") : tr("احفظ فقط", "Only save")}
          </Button>
          <Button variant="ghost" onClick={() => printPart(paper.current)} title={tr("اختر «حفظ بصيغة PDF» في نافذة الطباعة لتنزيله.", 'Choose "Save as PDF" in the print window to download it.')}>
            <Printer size={15} aria-hidden="true" />
            {tr("اطبع أو PDF", "Print or PDF")}
          </Button>
        </div>
        <p className="text-xs text-muted">{tr(`حُسبت الأرقام ${dateTime(facts.counted_at)}`, `Counted ${dateTime(facts.counted_at)}`)}</p>
      </footer>
    </article>
  );
}

const PLAN = {
  ahead: { ar: "متقدم على الخطة", en: "Ahead of plan" },
  on: { ar: "وفق الخطة", en: "On plan" },
  behind: { ar: "متأخر عن الخطة", en: "Behind plan" },
} as const;

/** What was done against the plan (the mark on the bar), then the other numbers, a line each. */
function Numbers({ facts: f }: { facts: ReportFacts }) {
  const { tr, num, pct } = useFmt();
  const plan = againstPlan(f);
  const lines: { k: string; v: string; bad?: boolean }[] = [
    { k: tr("المتبقية", "Left"), v: num(f.left) },
    ...(f.on_time === null ? [] : [{ k: tr("المنجزة في موعدها", "Finished on time"), v: pct(f.on_time) }]),
    { k: tr("المتأخرة", "Late"), v: num(f.late), bad: f.late > 0 },
    { k: tr("المتوقفة الآن", "Blocked now"), v: num(f.blocked), bad: f.blocked > 0 },
    { k: tr("الأخطاء المفتوحة", "Open bugs"), v: num(f.bugs_open) },
    { k: tr("أُبلغ عنها وأُغلقت في الفترة", "Reported and closed in the period"), v: `${num(f.bugs_reported)} / ${num(f.bugs_closed)}` },
  ];
  return (
    <section aria-label={tr("الأرقام", "The numbers")} className="flex flex-col gap-3">
      <div className="flex flex-col gap-2">
        <p className="flex flex-wrap items-baseline justify-between gap-x-3">
          <span className="text-sm">{tr(`أُنجزت ${num(f.done)} من ${num(f.assigned)}`, `${num(f.done)} of ${num(f.assigned)} tasks done`)}</span>
          <b className="num text-2xl font-semibold">{pct(f.completion)}</b>
        </p>
        <ProgressBar value={f.completion} planned={f.planned ?? undefined} label={tr("الإنجاز مقابل الخطة", "Progress against the plan")} className="h-2" />
        {plan && f.planned !== null && (
          <p className="text-xs text-muted">
            <b className={cn("font-medium", plan === "behind" ? "text-danger" : "text-text")}>{tr(PLAN[plan].ar, PLAN[plan].en)}</b>
            {tr(`، والمتوقع بحسب مواعيد المشاريع ${pct(f.planned)}`, `; the projects' dates expect ${pct(f.planned)}`)}
          </p>
        )}
      </div>
      <dl className="flex flex-col divide-y divide-line text-sm">
        {lines.map((l) => (
          <div key={l.k} className="flex justify-between gap-3 py-1.5">
            <dt className="text-muted">{l.k}</dt>
            <dd className={cn("num font-medium", l.bad && "text-danger")}>{l.v}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}
