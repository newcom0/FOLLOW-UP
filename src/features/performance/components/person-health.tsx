import { ArrowLeft, ArrowRight, Ban, CircleCheck, Clock, ShieldCheck, Star, Triangle } from "lucide-react";
import { useState } from "react";
import { SCORE_WORDS, type Rating } from "@/features/ratings";
import type { User } from "@/shared/api/types";
import { useFmt } from "@/shared/lib/i18n";
import { cn } from "@/shared/lib/utils";
import { LinkedText } from "@/shared/ui";
import { healthMetrics, linePoints, scallopPath, stepPeriod, type HealthKey, type HealthMetric } from "../person-health";
import type { Period, PersonPerf, Review } from "../types";

const ICONS: Record<HealthKey, typeof Star> = { completion: CircleCheck, on_time: Clock, not_late: ShieldCheck, blocked: Ban, rating: Star };
const BADGE = scallopPath(160, 160, 146, 8);
const BADGE_LINE = scallopPath(160, 160, 134, 7.4);

/**
 * How this person is doing, at a look (Yasser, 22 December 2026: a health app from Dribbble, Whoop, "I want this when I
 * look at a person's performance, made to suit our site"). The reference's parts with our own numbers: the big soft
 * badge with one number and the line round it; the round buttons under it, which choose the number; the period between
 * two arrows; the pale chart card that steps through the ratings; and the half dial with the last periodic review.
 * Nothing is invented: a part with nothing to count says so.
 */
export function PersonHealth({
  perf,
  before,
  period,
  onPeriod,
  today,
  reviews,
  ratings,
  rating,
  people,
}: {
  perf: PersonPerf;
  /** The same person over the period just before, or null while it isn't known. */
  before: PersonPerf | null;
  period: Period;
  onPeriod: (p: Period) => void;
  today: string;
  /** The final periodic reviews, oldest first. */
  reviews: Review[];
  /** The quick ratings this viewer may read, or null when they may not. */
  ratings: Rating[] | null;
  rating?: { average: number | null; delta: number | null };
  people: Map<number, User>;
}) {
  const { tr, num, day } = useFmt();
  const metrics = healthMetrics(perf, before, rating);
  const [key, setKey] = useState<HealthKey>("completion");
  const at = Math.max(0, metrics.findIndex((m) => m.key === key));
  const m = metrics[at];
  const next = stepPeriod(period, 1, today);

  const NAME: Record<HealthKey, string> = {
    completion: tr("الإنجاز", "Completion"),
    on_time: tr("في الموعد", "On time"),
    not_late: tr("بلا تأخير", "Not late"),
    blocked: tr("متوقفة الآن", "Blocked now"),
    rating: tr("التقييم من 5", "Rating of 5"),
  };
  // What the number is made of: one figure on each side of it.
  const open = perf.assigned - perf.done;
  const SIDES: Record<HealthKey, [string, string][]> = {
    completion: [[num(perf.done), tr("منجزة", "done")], [num(perf.assigned), tr("مسندة", "assigned")]],
    on_time: [[num(perf.done), tr("منجزة", "done")], [num(perf.late), tr("متأخرة", "late")]],
    not_late: [[num(perf.late), tr("متأخرة", "late")], [num(perf.assigned), tr("مسندة", "assigned")]],
    blocked: [[num(perf.blocked), tr("متوقفة", "blocked")], [num(open), tr("مفتوحة", "open")]],
    rating: [[num(ratings?.length ?? 0), tr("تقييم", "ratings")], [ratings?.length ? num(Math.max(...ratings.map((r) => r.score))) : "-", tr("الأعلى", "highest")]],
  };
  const show = (x: HealthMetric) => (x.value === null ? "-" : x.unit === "percent" ? `${num(x.value)}%` : x.unit === "stars" ? x.value.toFixed(1) : num(x.value));
  const good = m.delta === null || m.delta === 0 ? null : m.delta > 0 === m.upIsGood;
  const change =
    m.key === "blocked"
      ? tr("عدد المهام المتوقفة في هذه اللحظة", "Tasks stopped at this moment")
      : m.value === null
        ? tr("لا شيء يُحسب في هذه الفترة", "Nothing to count in this period")
        : m.delta === null
          ? tr("لا فترة سابقة للمقارنة", "No earlier period to compare")
          : m.delta === 0
            ? tr("كما كان في الفترة السابقة", "Same as the period before")
            : m.unit === "stars"
              ? tr(`${m.delta > 0 ? "أعلى" : "أقل"} بـ ${Math.abs(m.delta).toFixed(1)} مما قبل 90 يوماً`, `${Math.abs(m.delta).toFixed(1)} ${m.delta > 0 ? "higher" : "lower"} than before 90 days ago`)
              : tr(`${m.delta > 0 ? "أعلى" : "أقل"} بـ ${num(Math.abs(m.delta))} نقطة من الفترة السابقة`, `${Math.abs(m.delta)} points ${m.delta > 0 ? "higher" : "lower"} than the period before`);

  return (
    <section aria-label={tr("كيف يسير العمل", "How the work is going")} className="ph">
      <div className="ph-main">
        {/* The period, between its two days: one step back or forward by the same number of days. */}
        <div className="ph-period">
          <span className="num">{day(period.from)}</span>
          <i aria-hidden="true" />
          <button type="button" className="ph-round" aria-label={tr("الفترة السابقة", "The period before")} onClick={() => onPeriod(stepPeriod(period, -1, today)!)}>
            <ArrowRight size={17} aria-hidden="true" className="ltr:rotate-180" />
          </button>
          <button type="button" className="ph-round" aria-label={tr("الفترة التالية", "The next period")} disabled={!next} onClick={() => next && onPeriod(next)}>
            <ArrowLeft size={17} aria-hidden="true" className="ltr:rotate-180" />
          </button>
          <i aria-hidden="true" />
          <span className="num">{day(period.to)}</span>
        </div>

        <div className="ph-badge" role="img" aria-label={`${NAME[m.key]}: ${show(m)}. ${change}`}>
          <svg viewBox="0 0 320 320" aria-hidden="true">
            {/* It turns by one petal at a time, so it moves and keeps its shape. */}
            <path d={BADGE} className="ph-flower" style={{ transform: `rotate(${at * 30}deg)` }} />
            <path d={BADGE_LINE} pathLength={100} className="ph-track" />
            <path d={BADGE_LINE} pathLength={100} className={cn("ph-line", m.key === "blocked" && "is-bad")} style={{ strokeDashoffset: 100 - Math.min(1, m.fill) * 100, opacity: m.fill > 0 ? 1 : 0 }} />
          </svg>
          <div className="ph-face" aria-hidden="true">
            <Triangle size={13} fill="currentColor" className={cn("ph-tip", good === null && "is-none", good === false && "is-bad", m.delta !== null && m.delta < 0 && "rotate-180")} />
            <div className="ph-row">
              <span className="ph-side">
                <b className="num">{SIDES[m.key][0][0]}</b>
                {SIDES[m.key][0][1]}
              </span>
              <b key={`${m.key}-${m.value}`} className="ph-number num" dir="ltr">
                {show(m)}
              </b>
              <span className="ph-side">
                <b className="num">{SIDES[m.key][1][0]}</b>
                {SIDES[m.key][1][1]}
              </span>
            </div>
            <span className="ph-name">{NAME[m.key]}</span>
            <span className="ph-change">{change}</span>
          </div>
        </div>

        <div role="group" aria-label={tr("ماذا يعرض الرقم", "What the number shows")} className="ph-picks">
          {metrics.map((x) => {
            const Icon = ICONS[x.key];
            return (
              <button key={x.key} type="button" aria-pressed={x.key === m.key} onClick={() => setKey(x.key)} className="ph-pick">
                <span className="ph-pick-ball">
                  <Icon size={19} aria-hidden="true" />
                </span>
                <span>{NAME[x.key]}</span>
              </button>
            );
          })}
        </div>
      </div>

      <RatingLine ratings={ratings} people={people} />
      <ReviewDial reviews={reviews} />
    </section>
  );
}

/** The ratings one after another on a fine grid, with a round mark on the chosen one; the arrows walk through them. */
function RatingLine({ ratings, people }: { ratings: Rating[] | null; people: Map<number, User> }) {
  const { tr, lang, num, day } = useFmt();
  const list = [...(ratings ?? [])].sort((a, b) => a.created_at.localeCompare(b.created_at));
  const [picked, setPicked] = useState<number | null>(null);
  const found = list.findIndex((r) => r.id === picked);
  const i = found >= 0 ? found : list.length - 1;
  const r = list[i];
  const W = 640;
  const H = 180;
  const pts = linePoints(list.map((x) => x.score), 5, W, H, 26);
  const rater = r && people.get(r.rater_id);
  const word = r && SCORE_WORDS[Math.max(1, Math.min(5, Math.round(r.score))) as keyof typeof SCORE_WORDS];

  return (
    <div className="ph-paper ph-line-card">
      <h2 className="font-semibold">{tr("التقييمات السريعة عبر الزمن", "Quick ratings over time")}</h2>
      {!r ? (
        <p className="ph-none">{ratings ? tr("لا تقييمات سريعة بعد. أول تقييم يبدأ هذا الخط.", "No quick ratings yet. The first one starts this line.") : tr("لا يمكنك رؤية تقييمات هذا الشخص السريعة.", "You can't see this person's quick ratings.")}</p>
      ) : (
        <>
          <p className="flex items-baseline gap-2">
            <b className="ph-big num">{num(r.score)}</b>
            <span className="text-sm">
              {tr("من 5", "of 5")} · {tr(word!.ar, word!.en)}
            </span>
          </p>
          <svg viewBox={`0 0 ${W} ${H}`} className="ph-chart" role="img" aria-label={tr(`${list.length} تقييمات، من ${day(list[0].created_at.slice(0, 10))} إلى ${day(list[list.length - 1].created_at.slice(0, 10))}`, `${list.length} ratings, ${day(list[0].created_at.slice(0, 10))} to ${day(list[list.length - 1].created_at.slice(0, 10))}`)}>
            {Array.from({ length: 21 }, (_, k) => (
              <line key={`v${k}`} x1={k * 32} x2={k * 32} y1={10} y2={H - 10} className="ph-grid is-fine" />
            ))}
            {[1, 2, 3, 4, 5].map((v) => {
              const y = linePoints([v], 5, W, H, 26)[0].y;
              return <line key={v} x1={0} x2={W} y1={y} y2={y} className="ph-grid" />;
            })}
            {pts.length > 1 && <polyline points={pts.map((p) => `${p.x},${p.y}`).join(" ")} className="ph-trace" />}
            {pts.map((p, k) => (
              <circle key={list[k].id} cx={p.x} cy={p.y} r={k === i ? 15 : 4} className={cn("ph-dot", k === i && "is-on")} />
            ))}
            <Star x={pts[i].x - 8} y={pts[i].y - 8} width={16} height={16} className="ph-dot-star" />
          </svg>
          <div className="flex items-center justify-between gap-3">
            <button type="button" className="ph-round is-ink" aria-label={tr("التقييم السابق", "The rating before")} disabled={i === 0} onClick={() => setPicked(list[i - 1].id)}>
              <ArrowRight size={17} aria-hidden="true" className="ltr:rotate-180" />
            </button>
            <p aria-live="polite" className="min-w-0 text-center text-[13px]">
              <b className="block">{day(r.created_at.slice(0, 10))}</b>
              {rater && <span className="ph-soft">{lang === "en" && rater.name_en ? rater.name_en : rater.name}</span>}
            </p>
            <button type="button" className="ph-round is-ink" aria-label={tr("التقييم التالي", "The next rating")} disabled={i === list.length - 1} onClick={() => setPicked(list[i + 1].id)}>
              <ArrowLeft size={17} aria-hidden="true" className="ltr:rotate-180" />
            </button>
          </div>
          <p dir="auto" className="ph-reason">
            {r.reason ? <LinkedText text={r.reason} linkClassName="text-inherit decoration-current/50 hover:decoration-current" /> : <span className="ph-soft">{tr("بلا سبب مكتوب", "No reason written")}</span>}
          </p>
        </>
      )}
    </div>
  );
}

/** The last periodic review on a half dial with fine marks, and how it moved from the one before. */
function ReviewDial({ reviews }: { reviews: Review[] }) {
  const { tr, num, day } = useFmt();
  const last = reviews.at(-1);
  const prev = reviews.at(-2);
  const value = last ? last.total / 100 : 0;
  const move = last && prev ? last.total - prev.total : null;
  const MARKS = 41;
  return (
    <div className="ph-paper ph-dial-card">
      <h2 className="font-semibold">{tr("آخر تقييم دوري", "Last periodic review")}</h2>
      <div className="ph-dial" role="img" aria-label={last ? tr(`${last.total} من 100`, `${last.total} of 100`) : tr("لا تقييم معتمد بعد", "No final review yet")}>
        <svg viewBox="0 0 300 160" aria-hidden="true" className="rtl:-scale-x-100">
          {Array.from({ length: MARKS }, (_, k) => {
            const a = Math.PI * (1 - k / (MARKS - 1));
            const on = !!last && k / (MARKS - 1) <= value + 1e-9;
            const r1 = k % 10 === 0 ? 112 : 119;
            return <line key={k} x1={150 + Math.cos(a) * r1} y1={150 - Math.sin(a) * r1} x2={150 + Math.cos(a) * 134} y2={150 - Math.sin(a) * 134} className={cn("ph-mark", on && "is-on")} />;
          })}
        </svg>
        <p>
          <b className="ph-big num">{last ? num(last.total) : "-"}</b>
          <span className="ph-soft text-xs">{tr("من 100", "of 100")}</span>
        </p>
      </div>
      <p className="ph-soft text-center text-[13px]">
        {!last
          ? tr("يظهر هنا التقييم الذي يعتمده المسؤول المباشر.", "The review the direct manager approves shows here.")
          : move === null
            ? `${day(last.period.from)} – ${day(last.period.to)}`
            : move === 0
              ? tr("كما في التقييم السابق", "Same as the review before")
              : tr(`${move > 0 ? "أعلى" : "أقل"} بـ ${num(Math.abs(move))} من التقييم السابق`, `${Math.abs(move)} ${move > 0 ? "higher" : "lower"} than the review before`)}
      </p>
    </div>
  );
}
