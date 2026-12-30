import { arN, W } from "@/shared/lib/count-words";
import { ArrowDown, ArrowUp, Lock, Minus, Pencil, Plus, Trash2 } from "lucide-react";
import Link from "next/link";
import { useEffect, useState } from "react";
import { authApi } from "@/features/auth";
import { ApiError } from "@/shared/api";
import type { User } from "@/shared/api/types";
import { useFmt } from "@/shared/lib/i18n";
import { useQueryParam } from "@/shared/lib/query-param";
import { useUser } from "@/shared/lib/session";
import { useLoad } from "@/shared/lib/use-load";
import { cn } from "@/shared/lib/utils";
import { Avatar, Button, Dialog, errorText, ErrorBox, LinkedText, PersonName, Pill, Select, Skeleton, usePaged, useToast, WindowFoot } from "@/shared/ui";
import { ratingsApi } from "../api";
import { canChangeRating, editTimeLeft, factorsOf, REASON_TYPES, REASON_WORDS, reasonWords, SCORE_WORDS, scoreStep, summarize, trendOf } from "../rules";
import type { Rating, ReasonType, Subject } from "../types";
import { RatingDialog, type RatingTarget } from "./rating-dialog";
import { ScoreBars, ScoreMark } from "./score-scale";

/** The average as a number with its bars and word: "4.3 ▂▃▅▆ جيد جداً". */
export function AverageBlock({ average, count }: { average: number | null; count: number }) {
  const { tr } = useFmt();
  if (average === null) return <p className="text-sm text-muted">{tr("لا تقييمات بعد.", "No ratings yet.")}</p>;
  const w = SCORE_WORDS[scoreStep(average)];
  return (
    <div className="flex flex-col gap-1">
      <span className="flex items-end gap-2.5">
        <span className="num text-4xl leading-none font-semibold tracking-tight">{average.toFixed(1)}</span>
        <ScoreBars value={average} large className="mb-1" />
      </span>
      <span className="text-sm">
        <b className="font-semibold">{tr(w.ar, w.en)}</b>
        <span className="text-muted">{tr(` · من 5، ${arN(count, W.rating)}`, ` · of 5, ${count} rating${count === 1 ? "" : "s"}`)}</span>
      </span>
    </div>
  );
}

/** The trend: the last 90 days against everything before, with an arrow. */
function Trend({ recent, before, delta }: { recent: number | null; before: number | null; delta: number | null }) {
  const { tr } = useFmt();
  const Icon = delta === null || delta === 0 ? Minus : delta > 0 ? ArrowUp : ArrowDown;
  return (
    <div className="flex flex-col gap-1.5">
      <span className="text-[13px] text-muted">{tr("الاتجاه", "Trend")}</span>
      {delta === null ? (
        <span className="text-sm text-muted">{tr("لا يكفي للمقارنة بعد: تحتاج تقييمات من الفترتين.", "Not enough to compare yet: it needs ratings from both periods.")}</span>
      ) : (
      <span className={cn("flex items-center gap-1.5 text-lg font-semibold", delta !== null && delta > 0 && "text-success", delta !== null && delta < 0 && "text-danger")}>
        <Icon size={18} aria-hidden="true" />
        <span className="num">{`${delta > 0 ? "+" : ""}${delta.toFixed(1)}`}</span>
      </span>
      )}
      <span className="text-xs text-muted">
        {tr(`آخر 90 يوماً: ${recent === null ? "-" : recent.toFixed(1)} · قبلها: ${before === null ? "-" : before.toFixed(1)}`, `Last 90 days: ${recent === null ? "-" : recent.toFixed(1)} · before: ${before === null ? "-" : before.toFixed(1)}`)}
      </span>
    </div>
  );
}

/**
 * A team's or a person's quick ratings: the average and its trend, how many of each kind of reason (each opens the list
 * of that kind), and the list itself, newest first, with the private ones only for those who may see them. Its writer
 * changes or removes one for 24 hours (the CEO any time). The "Rate" button shows for those who may rate.
 */
export function RatingsPanel({
  target,
  title,
  rateLabel,
  onItems,
  inWindow,
}: {
  target: RatingTarget;
  title: string;
  rateLabel: string;
  /** Hands the list up each time it loads (the person's page draws them too). */
  onItems?: (items: Rating[]) => void;
  /** Inside a window of the Nodes map, which has its title: the button, the average and the list, one under the other. */
  inWindow?: boolean;
}) {
  const { tr, num } = useFmt();
  const me = useUser();
  const toast = useToast();
  const subject: Subject = target.subject;
  const load = useLoad(() => Promise.all([ratingsApi.ratings(subject), authApi.users()]), [subject.type, subject.id]);
  const loaded = load.data?.[0].items;
  useEffect(() => {
    if (loaded) onItems?.(loaded);
  }, [loaded, onItems]);
  const [type, setType] = useQueryParam<ReasonType | "">("type", "", ["", ...REASON_TYPES]);
  const [dialog, setDialog] = useState<{ editing?: Rating } | null>(null);
  const [removing, setRemoving] = useState<Rating | null>(null);
  const [busy, setBusy] = useState(false);
  // The list in pages of 20, after the kind-of-reason filter. Its own address key: the page around it (a team, a person)
  // may page another list. Called before the "loading" returns, so the hook runs on every render.
  const all = load.data?.[0].items ?? [];
  const { items: shown, pager, top } = usePaged(type ? all.filter((r) => r.reason_type === type) : all, { label: tr("صفحات التقييمات", "Rating pages"), param: "ratings-page", size: 20, resetOn: type });

  if (load.state.status === "loading" && !load.data) return <Skeleton className="h-64" />;
  if (load.state.status === "error") {
    // Not allowed to read them: the section isn't there for this person.
    if (load.state.error instanceof ApiError && load.state.error.status === 403) return null;
    return <ErrorBox error={load.state.error} onRetry={load.reload} />;
  }
  if (!load.data) return null;
  const [{ items, can_rate }, users] = load.data;
  const people = new Map(users.map((u) => [u.id, u]));
  const now = new Date();
  const s = summarize(items, now);
  const kinds = REASON_TYPES.filter((t) => s.by_type[t] > 0);

  const remove = async () => {
    if (!removing) return;
    setBusy(true);
    try {
      await ratingsApi.deleteRating(removing.id);
      toast(tr("حُذف التقييم.", "The rating was removed."));
      setRemoving(null);
      load.reload();
    } catch (e) {
      toast(errorText(e, tr), "danger");
    } finally {
      setBusy(false);
    }
  };

  const rate = (
    <Button pill onClick={() => setDialog({})}>
      <Plus size={16} aria-hidden="true" />
      {rateLabel}
    </Button>
  );

  return (
    <section id="ratings" aria-labelledby="ratings-title" className="flex scroll-mt-24 flex-col gap-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 id="ratings-title" className={cn("flex items-center gap-2 text-lg font-semibold", inWindow && "sr-only")}>
          {title}
          <span className="num rounded-md bg-chip px-1.5 text-xs font-medium text-muted">{num(items.length)}</span>
        </h2>
        {can_rate && !inWindow && rate}
      </div>
      {can_rate && inWindow && <WindowFoot>{rate}</WindowFoot>}

      {items.length > 0 && inWindow && (
        <div className="flex flex-col gap-2">
          <AverageBlock average={s.average} count={s.count} />
          {s.recent.average !== null && s.before.average !== null && (
            <p className="text-sm text-muted">{tr(`في آخر 90 يوماً ${s.recent.average.toFixed(1)}، وقبلها ${s.before.average.toFixed(1)}.`, `${s.recent.average.toFixed(1)} in the last 90 days, ${s.before.average.toFixed(1)} before.`)}</p>
          )}
          {kinds.length > 1 && (
            <Select aria-label={tr("نوع السبب", "Kind of reason")} value={type} onChange={(e) => setType(e.target.value as ReasonType | "")} className="h-10 w-auto self-start">
              <option value="">{tr("كل الأسباب", "All reasons")}</option>
              {kinds.map((t) => (
                <option key={t} value={t}>
                  {tr(`${REASON_WORDS[t].ar} (${s.by_type[t]})`, `${REASON_WORDS[t].en} (${s.by_type[t]})`)}
                </option>
              ))}
            </Select>
          )}
        </div>
      )}
      {items.length > 0 && !inWindow && (
        <div className="grid gap-px overflow-hidden rounded-xl border border-line bg-line md:grid-cols-[1fr_1fr_1.4fr]">
          <div className="bg-card p-4">
            <AverageBlock average={s.average} count={s.count} />
          </div>
          <div className="bg-card p-4">
            <Trend recent={s.recent.average} before={s.before.average} delta={trendOf(s)} />
          </div>
          <div className="bg-card p-4">
            <p className="mb-2 text-[13px] text-muted">{tr("حسب نوع السبب", "By kind of reason")}</p>
            <ul aria-label={tr("عدد التقييمات حسب نوع السبب", "Ratings by kind of reason")} className="flex flex-col gap-1">
              {kinds.map((t) => {
                const w = REASON_WORDS[t];
                const on = type === t;
                return (
                  <li key={t}>
                    {/* Each line filters the list below to that kind (pressed again: all of them). */}
                    <button
                      type="button"
                      aria-pressed={on}
                      onClick={() => setType(on ? "" : t)}
                      className={cn("grid w-full grid-cols-[minmax(0,11.5rem)_1fr_1.5rem] items-center gap-2 rounded-md px-1.5 py-1 text-start text-[13px] hover:bg-card-2", on && "bg-accent-soft text-accent-ink")}
                    >
                      <span className="truncate">{tr(w.ar, w.en)}</span>
                      <span aria-hidden="true" className="flex h-1.5 overflow-hidden rounded-full bg-chip">
                        <span className="h-full shrink-0 rounded-full bg-accent" style={{ width: `${(s.by_type[t] / Math.max(1, s.count)) * 100}%` }} />
                      </span>
                      <span className="num text-end font-semibold">{s.by_type[t]}</span>
                    </button>
                  </li>
                );
              })}
            </ul>
          </div>
        </div>
      )}

      {type && !inWindow && (
        <p className="flex items-center gap-2 text-sm">
          {tr(`تظهر تقييمات «${reasonWords(type).ar}» فقط.`, `Showing "${reasonWords(type).en}" only.`)}
          <button type="button" onClick={() => setType("")} className="font-medium text-accent underline underline-offset-4">
            {tr("اعرض الكل", "Show all")}
          </button>
        </p>
      )}

      {items.length === 0 ? (
        <div className="rounded-xl border border-dashed border-line-strong px-6 py-8 text-center text-sm text-muted">
          {can_rate ? tr("لا تقييمات بعد. أول تقييم يبدأ السجل.", "No ratings yet. The first one starts the history.") : tr("لا تقييمات بعد.", "No ratings yet.")}
        </div>
      ) : (
        <ol ref={top} aria-label={tr("التقييمات، الأحدث أولاً", "Ratings, newest first")} className="flex flex-col divide-y divide-line overflow-hidden rounded-xl border border-line bg-card">
          {shown.map((r) => (
            <RatingLine key={r.id} inWindow={inWindow} rating={r} rater={people.get(r.rater_id)} editor={r.edited_by ? people.get(r.edited_by) : undefined} mine={canChangeRating(me, r, now)} now={now} onEdit={() => setDialog({ editing: r })} onRemove={() => setRemoving(r)} />
          ))}
        </ol>
      )}
      {pager}

      {dialog && <RatingDialog target={target} editing={dialog.editing} onClose={() => setDialog(null)} onSaved={load.reload} />}
      <Dialog
        open={!!removing}
        onClose={() => setRemoving(null)}
        title={tr("حذف التقييم", "Remove the rating")}
        footer={
          <>
            <Button variant="secondary" onClick={() => setRemoving(null)}>
              {tr("إلغاء", "Cancel")}
            </Button>
            <Button onClick={remove} disabled={busy} className="bg-danger text-white hover:bg-danger/90">
              {tr("احذفه", "Remove it")}
            </Button>
          </>
        }
      >
        <p className="text-sm">{tr("يُحذف التقييم ويُكتب حذفه في سجل العمليات. لا يمكن التراجع.", "The rating is removed and the removal is written in the audit log. This can't be undone.")}</p>
      </Dialog>
    </section>
  );
}

/** One rating: the score, the kind, the reason, who and when, what it is about, and its own buttons. */
function RatingLine({ rating: r, rater, editor, mine, now, onEdit, onRemove, inWindow }: { inWindow?: boolean; rating: Rating; rater?: User; editor?: User; mine: boolean; now: Date; onEdit: () => void; onRemove: () => void }) {
  const { tr, lang, ago, dateTime, day } = useFmt();
  const w = reasonWords(r.reason_type);
  const left = editTimeLeft(r, now);
  const until = new Date(now.getTime() + left).toISOString();
  const nameOf = (u?: User) => (u ? (lang === "en" && u.name_en ? u.name_en : u.name) : "-");
  return (
    <li className={cn("flex flex-col gap-2.5 p-4 sm:flex-row sm:gap-5", r.private && "bg-card-2")}>
      <div className="flex shrink-0 flex-wrap items-center gap-3 sm:w-52 sm:flex-col sm:items-start sm:gap-1.5">
        <ScoreMark score={r.score} />
        {(r.factors?.length ?? 0) > 1 ? (
          // Several factors: each with its own stars.
          <ul aria-label={tr("العوامل", "Factors")} className="flex flex-col gap-1">
            {factorsOf(r).map((f) => {
              const fw = reasonWords(f.type);
              return (
                <li key={f.type} className="flex items-center gap-2 text-xs">
                  <span className="min-w-16 text-muted">{tr(fw.ar, fw.en)}</span>
                  <ScoreBars value={f.score} />
                  <span className="sr-only">{tr(`${f.score} من 5`, `${f.score} of 5`)}</span>
                </li>
              );
            })}
          </ul>
        ) : inWindow ? (
          // On the map red is only for work that is late: the kind is a plain word.
          <span className="text-[13px] text-muted">{tr(w.ar, w.en)}</span>
        ) : (
          <Pill tone={w.tone}>{tr(w.ar, w.en)}</Pill>
        )}
      </div>
      <div className="flex min-w-0 flex-1 flex-col gap-2">
        {r.reason && (
          <p dir="auto" className="text-sm leading-relaxed whitespace-pre-wrap">
            <LinkedText text={r.reason} />
          </p>
        )}
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted">
          <span className="flex items-center gap-1.5">
            {rater && <Avatar user={rater} size="sm" />}
            {rater ? <PersonName person={rater} className="font-medium text-text" /> : "-"}
          </span>
          <time dateTime={r.created_at} title={dateTime(r.created_at)}>
            {ago(r.created_at, now)}
          </time>
          {r.project_id && (
            <Link href={`/projects/${r.project_id}`} className="hover:text-text hover:underline">
              {tr("عن: ", "About: ")}
              <span dir="auto">{(lang === "en" && r.project_name_en) || r.project_name}</span>
            </Link>
          )}
          {r.period && (
            <span>
              {tr("الفترة: ", "Period: ")}
              {day(r.period.from)} – {day(r.period.to)}
            </span>
          )}
          {r.private && (
            <span className="inline-flex items-center gap-1 font-medium text-text">
              <Lock size={12} aria-hidden="true" />
              {tr("خاص: المدير التنفيذي وكاتبه فقط", "Private: the CEO and its writer only")}
            </span>
          )}
          {r.edited_at && <span>{editor ? tr(`عدّله ${nameOf(editor)}`, `changed by ${nameOf(editor)}`) : tr("عُدّل", "changed")}</span>}
        </div>
      </div>
      {mine && (
        <div className="flex shrink-0 items-start gap-1 sm:flex-col sm:items-end">
          <Button variant="ghost" size="sm" onClick={onEdit} aria-label={tr("عدّل هذا التقييم", "Change this rating")}>
            <Pencil size={14} aria-hidden="true" />
            {tr("تعديل", "Change")}
          </Button>
          <Button variant="ghost" size="sm" onClick={onRemove} aria-label={tr("احذف هذا التقييم", "Remove this rating")}>
            <Trash2 size={14} aria-hidden="true" />
            {tr("حذف", "Remove")}
          </Button>
          {left > 0 && <span className="text-[11px] text-faint">{tr(`حتى ${dateTime(until)}`, `until ${dateTime(until)}`)}</span>}
        </div>
      )}
    </li>
  );
}
