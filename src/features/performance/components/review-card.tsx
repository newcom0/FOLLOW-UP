import type { User } from "@/shared/api/types";
import { useFmt } from "@/shared/lib/i18n";
import { Button, LinkedText, Pill } from "@/shared/ui";
import type { Review } from "../types";

/** One periodic review: its period, who wrote it, the total and each criterion's score, the notes, and (a draft of mine) going on with it. */
export function ReviewCard({ review: r, reviewer, mine, onContinue, inWindow }: { review: Review; reviewer?: User; mine: boolean; onContinue: () => void; /** On the Nodes map: words instead of coloured labels, the scores one under the other. */ inWindow?: boolean }) {
  const { tr, lang, day } = useFmt();
  const by = reviewer ? (lang === "en" && reviewer.name_en ? reviewer.name_en : reviewer.name) : "-";
  return (
    <article className="flex flex-col gap-2 rounded-xl border border-line bg-card p-4 text-sm">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="flex flex-wrap items-center gap-2">
          <b>
            {day(r.period.from)} – {day(r.period.to)}
          </b>
          {inWindow ? r.state !== "final" && <span className="text-muted">{tr("مسودة", "Draft")}</span> : r.state === "final" ? <Pill tone="done">{tr("معتمد", "Final")}</Pill> : <Pill tone="review">{tr("مسودة", "Draft")}</Pill>}
        </span>
        <span className="text-muted">
          {tr(`من ${by}`, `by ${by}`)} · <b className="num text-text">{r.total}/100</b>
        </span>
      </div>
      <ul className={inWindow ? "flex flex-col gap-1" : "flex flex-wrap gap-1.5"}>
        {r.criteria.map((c) =>
          inWindow ? (
            <li key={c.id} className="flex justify-between gap-3">
              <span className="min-w-0 text-muted">{lang === "en" ? c.name_en : c.name}</span>
              <b className="num font-medium">{r.scores[c.id] ?? 0}</b>
            </li>
          ) : (
            <li key={c.id} className="min-w-0 max-w-full">
              <Pill tone="new" end={`: ${r.scores[c.id] ?? 0}`}>
                {lang === "en" ? c.name_en : c.name}
              </Pill>
            </li>
          ),
        )}
      </ul>
      {r.note && (
        <p dir="auto" className="whitespace-pre-wrap text-muted">
          <LinkedText text={r.note} />
        </p>
      )}
      {r.state === "draft" && mine && (
        <Button variant="secondary" pill className="self-start" onClick={onContinue}>
          {tr("أكمل المسودة", "Continue the draft")}
        </Button>
      )}
    </article>
  );
}
