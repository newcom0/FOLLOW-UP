import { Cake, Plus, Star, UsersRound } from "lucide-react";
import Link from "next/link";
import { useRef } from "react";
import { ScoreBars, type Rating } from "@/features/ratings";
import type { User } from "@/shared/api/types";
import { arN, enN, G, W } from "@/shared/lib/count-words";
import { useFmt } from "@/shared/lib/i18n";
import { cn } from "@/shared/lib/utils";
import { Avatar, Button, PrintButton, usePaged } from "@/shared/ui";
import { healthMetrics } from "../person-health";
import type { Period, PersonDetail, PersonPerf, Review } from "../types";
import { PeriodPicker } from "./period-picker";

/** A task that needs a look: late, or stopped and why. */
export interface TroubledTask {
  id: number;
  title: string;
  /** "3 days late", "Blocked: waits for the client". */
  why: string;
  href: string;
}

/**
 * One person in a narrow window (the Nodes map): who they are, their work in the chosen period in plain words, the tasks
 * that need a look, and the last thing said about them. The full lists (ratings, reviews) are a press away.
 */
export function PersonSummary({
  person,
  job,
  teamHref,
  detail,
  before,
  period,
  onPeriod,
  today,
  troubled,
  ratings,
  people,
  ratingsHref,
  reviewsHref,
  onRate,
  onReview,
}: {
  person: User;
  /** Their job in words, or the menu that changes it. */
  job: React.ReactNode;
  teamHref?: string;
  /** null: this viewer may not see their numbers. */
  detail: PersonDetail | null;
  /** The period just before, to compare with. */
  before: PersonPerf | null;
  period: Period;
  onPeriod: (p: Period) => void;
  today: string;
  troubled: TroubledTask[];
  /** Newest first; null: this viewer may not read them. */
  ratings: Rating[] | null;
  people: Map<number, User>;
  ratingsHref: string;
  reviewsHref: string;
  onRate?: () => void;
  onReview?: () => void;
}) {
  const { tr, lang, day } = useFmt();
  const paper = useRef<HTMLDivElement>(null);
  return (
    <div ref={paper} className="flex flex-col gap-5 text-sm">
      {/* The window has their name; the paper needs it too. */}
      <h2 className="hidden text-xl font-semibold print:block">{lang === "en" && person.name_en ? person.name_en : person.name}</h2>
      <div className="flex items-center gap-3">
        <Avatar user={person} size="xl" />
        <div className="flex min-w-0 flex-col gap-1">
          {person.title && (
            <span className="font-medium">
              <bdi>{person.title}</bdi>
            </span>
          )}
          <span className="text-muted">{job}</span>
          <span className="flex flex-wrap gap-x-3 gap-y-1 text-xs text-muted">
            {teamHref && (
              <Link href={teamHref} className="inline-flex items-center gap-1 underline-offset-4 hover:text-text hover:underline">
                <UsersRound size={13} aria-hidden="true" />
                {tr("افتح الفريق", "Open the team")}
              </Link>
            )}
            {person.birthday && (
              <span className="inline-flex items-center gap-1">
                <Cake size={13} aria-hidden="true" />
                {tr(`عيد الميلاد ${day(`2000-${person.birthday}`)}`, `Birthday ${day(`2000-${person.birthday}`)}`)}
              </span>
            )}
          </span>
        </div>
      </div>

      {(onRate || onReview) && (
        <div className="flex flex-wrap gap-2 print:hidden">
          {onRate && (
            <Button pill onClick={onRate}>
              <Star size={15} aria-hidden="true" />
              {tr("قيّم", "Rate")}
            </Button>
          )}
          {onReview && (
            <Button pill variant="secondary" onClick={onReview}>
              <Plus size={15} aria-hidden="true" />
              {tr("تقييم دوري جديد", "New periodic review")}
            </Button>
          )}
        </div>
      )}

      {detail ? (
        <>
          <Numbers perf={detail.perf} before={before} period={period} onPeriod={onPeriod} today={today} />
          <Troubled tasks={troubled} />
        </>
      ) : (
        <p className="border-t border-line pt-4 text-muted">{tr("أرقام عمله تظهر للمسؤول المباشر والإدارة فقط.", "Their work numbers show to their direct manager and the management only.")}</p>
      )}
      {ratings && <LastRatings ratings={ratings} people={people} href={ratingsHref} />}
      {detail && <LastReview reviews={detail.reviews} href={reviewsHref} />}
      {detail && (
        <div className="border-t border-line pt-4 print:hidden">
          <PrintButton target={() => paper.current} label={tr("اطبع أو PDF", "Print or PDF")} className="h-8 text-[13px] font-medium text-text" />
        </div>
      )}
    </div>
  );
}

function Part({ title, action, children }: { title: string; action?: React.ReactNode; children: React.ReactNode }) {
  return (
    <section aria-label={title} className="flex flex-col gap-3 border-t border-line pt-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="font-semibold">{title}</h3>
        {action}
      </div>
      {children}
    </section>
  );
}

const more = "text-[13px] font-medium underline underline-offset-4";

/** What the system counted, as sentences and not as boxes of numbers. */
function Numbers({ perf, before, period, onPeriod, today }: { perf: PersonPerf; before: PersonPerf | null; period: Period; onPeriod: (p: Period) => void; today: string }) {
  const { tr, pct } = useFmt();
  const metrics = healthMetrics(perf, before);
  const moved = (key: "completion" | "on_time") => {
    const m = metrics.find((x) => x.key === key);
    if (!m || m.value === null || m.delta === null) return null;
    return m.delta === 0 ? tr("كما في الفترة السابقة", "Same as the period before") : tr(`كان ${m.value - m.delta}% في الفترة السابقة`, `It was ${m.value - m.delta}% in the period before`);
  };
  const rows: { label: string; value: string; note?: string | null; bad?: boolean }[] = perf.assigned
    ? [
        { label: tr("المنجز", "Done"), value: tr(`${perf.done} من ${arN(perf.assigned, G.task)} (${pct(perf.completion)})`, `${perf.done} of ${enN(perf.assigned, W.task)} (${pct(perf.completion)})`), note: moved("completion") },
        // Nothing finished that had a due day: nothing to say.
        ...(perf.on_time === null ? [] : [{ label: tr("في موعده", "On time"), value: tr(`${pct(perf.on_time)} مما أُنجز`, `${pct(perf.on_time)} of what was done`), note: moved("on_time") }]),
        { label: tr("تجاوز الموعد", "Past due"), value: perf.late ? tr(arN(perf.late, W.task), enN(perf.late, W.task)) : tr("لا شيء", "Nothing"), bad: perf.late > 0 },
        { label: tr("متوقف الآن", "Blocked now"), value: perf.blocked ? tr(arN(perf.blocked, W.task), enN(perf.blocked, W.task)) : tr("لا شيء", "Nothing"), bad: perf.blocked > 0 },
      ]
    : [];
  return (
    <Part title={tr("العمل", "Work")} action={<PeriodPicker value={period} onChange={onPeriod} today={today} />}>
      {rows.length === 0 ? (
        <p className="text-muted">{tr("لا مهام في هذه الفترة.", "No tasks in this period.")}</p>
      ) : (
        <dl className="grid grid-cols-[6.5rem_minmax(0,1fr)] gap-x-3 gap-y-2.5">
          {rows.map((r) => (
            <div key={r.label} className="contents">
              <dt className="text-muted">{r.label}</dt>
              <dd className="flex flex-col">
                <span className={cn("font-semibold", r.bad && "text-danger")}>{r.value}</span>
                {r.note && <span className="text-xs text-muted">{r.note}</span>}
              </dd>
            </div>
          ))}
        </dl>
      )}
    </Part>
  );
}

function Troubled({ tasks }: { tasks: TroubledTask[] }) {
  const { tr } = useFmt();
  const { items, pager, top } = usePaged(tasks, { label: tr("صفحات المهام", "Task pages"), param: null, size: 5 });
  if (!tasks.length) return null;
  return (
    <Part title={tr("يحتاج إلى انتباه", "Needs a look")}>
      <ul ref={top} className="flex flex-col">
        {items.map((t) => (
          <li key={t.id}>
            <Link href={t.href} className="-mx-2 flex flex-col rounded-xl px-2 py-2 hover:bg-chip">
              <span className="font-medium">
                <bdi>{t.title}</bdi>
              </span>
              <span className="text-[13px] text-danger">
                <bdi>{t.why}</bdi>
              </span>
            </Link>
          </li>
        ))}
      </ul>
      {pager}
    </Part>
  );
}

function LastRatings({ ratings, people, href }: { ratings: Rating[]; people: Map<number, User>; href: string }) {
  const { tr, lang, ago } = useFmt();
  return (
    <Part
      title={tr("آخر التقييمات", "Last ratings")}
      action={
        ratings.length > 0 && (
          <Link href={href} className={more}>
            {tr(`كل التقييمات (${ratings.length})`, `All ratings (${ratings.length})`)}
          </Link>
        )
      }
    >
      {ratings.length === 0 ? (
        <p className="text-muted">{tr("لا تقييمات بعد.", "No ratings yet.")}</p>
      ) : (
        <ul className="flex flex-col gap-3.5">
          {ratings.slice(0, 2).map((r) => {
            const by = people.get(r.rater_id);
            return (
              <li key={r.id} className="flex flex-col gap-1">
                <span className="flex flex-wrap items-center gap-x-2 text-xs text-muted">
                  <ScoreBars value={r.score} />
                  <span className="sr-only">{tr(`${r.score} من 5`, `${r.score} of 5`)}</span>
                  {by && <span>{lang === "en" && by.name_en ? by.name_en : by.name}</span>}
                  <span>{ago(r.created_at)}</span>
                </span>
                <p dir="auto" className="line-clamp-2 leading-relaxed">
                  {r.reason}
                </p>
              </li>
            );
          })}
        </ul>
      )}
    </Part>
  );
}

function LastReview({ reviews, href }: { reviews: Review[]; href: string }) {
  const { tr, day } = useFmt();
  const last = reviews.filter((r) => r.state === "final").sort((a, b) => b.period.to.localeCompare(a.period.to))[0];
  return (
    <Part
      title={tr("آخر تقييم دوري", "Last periodic review")}
      action={
        reviews.length > 0 && (
          <Link href={href} className={more}>
            {tr("اقرأ التفاصيل", "Read it")}
          </Link>
        )
      }
    >
      {last ? (
        <p>
          <b className="num">{tr(`${last.total} من 100`, `${last.total} of 100`)}</b>
          <span className="text-muted">
            {" "}
            · {day(last.period.from)} – {day(last.period.to)}
          </span>
        </p>
      ) : (
        <p className="text-muted">{tr("لم يُعتمد أي تقييم دوري بعد.", "No periodic review is final yet.")}</p>
      )}
    </Part>
  );
}
