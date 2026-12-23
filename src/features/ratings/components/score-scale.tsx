import { Star } from "lucide-react";
import { useId, useState } from "react";
import { useFmt } from "@/shared/lib/i18n";
import { cn } from "@/shared/lib/utils";
import { SCORE_WORDS, SCORES } from "../rules";

const STAR = "fill-(--star,#f2b01e) text-(--star,#f2b01e)";

/**
 * A score as five stars (the client, 30 November 2026: "make the rating stars, not numbers"), the first `value` of them
 * gold. `value` may be a decimal average: 4.3 fills four stars and a third of the fifth. Screen readers get the words
 * from the element around it.
 */
export function ScoreBars({ value, large, className }: { value: number; large?: boolean; className?: string }) {
  const size = large ? 20 : 14;
  return (
    <span aria-hidden="true" className={cn("inline-flex items-center", large ? "gap-0.5" : "gap-px", className)}>
      {SCORES.map((s, i) => {
        const fill = Math.max(0, Math.min(1, value - i));
        return (
          <span key={s} className="relative inline-flex" style={{ width: size, height: size }}>
            <Star size={size} className="text-line-strong" strokeWidth={1.5} />
            {fill > 0 && (
              // The gold part, cut to how much of this star is earned (from the start side, in either language).
              <span className="absolute inset-y-0 start-0 overflow-hidden" style={{ width: `${fill * 100}%` }}>
                <Star size={size} className={STAR} strokeWidth={1.5} />
              </span>
            )}
          </span>
        );
      })}
    </span>
  );
}

/** One rating's score: its stars and the word ("★★★★☆ جيد جداً"). */
export function ScoreMark({ score, className }: { score: number; className?: string }) {
  const { tr } = useFmt();
  const w = SCORE_WORDS[score];
  return (
    <span className={cn("inline-flex items-center gap-2", className)}>
      <ScoreBars value={score} large />
      <span className="text-sm font-medium">{w ? tr(w.ar, w.en) : "-"}</span>
      <span className="sr-only">{tr(`(${score} من 5 نجوم)`, `(${score} of 5 stars)`)}</span>
    </span>
  );
}

/**
 * Picking stars: five stars in a row, the browser's own radios behind them (Tab comes in, the arrow keys move, and a
 * screen reader hears "جيد جداً، 4 من 5"). Pointing at a star lights the ones up to it; the chosen ones stay gold, with
 * the word beside them. `label` names what is rated (a factor: "الجودة").
 */
export function StarPicker({ label, value, onChange, invalid }: { label: string; value: number | null; onChange: (score: number) => void; invalid?: boolean }) {
  const { tr } = useFmt();
  const name = useId();
  const [hover, setHover] = useState<number | null>(null);
  const shown = hover ?? value;
  const w = shown ? SCORE_WORDS[shown] : undefined;
  return (
    <fieldset className="flex flex-wrap items-center gap-x-3 gap-y-1">
      <legend className="sr-only">{label}</legend>
      <div className={cn("flex items-center rounded-lg", invalid && "outline-2 outline-danger")} onPointerLeave={() => setHover(null)}>
        {SCORES.map((s) => {
          const lit = shown !== null && s <= shown;
          const sw = SCORE_WORDS[s];
          return (
            <label key={s} className="relative cursor-pointer p-0.5 has-[:focus-visible]:rounded-md has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-accent" onPointerEnter={() => setHover(s)}>
              <input
                type="radio"
                name={name}
                value={s}
                checked={value === s}
                onChange={() => onChange(s)}
                aria-label={tr(`${sw.ar}، ${s} من 5`, `${sw.en}, ${s} of 5`)}
                className="absolute inset-0 z-10 size-full cursor-pointer appearance-none opacity-0"
              />
              <Star size={26} strokeWidth={1.5} aria-hidden="true" className={cn("transition-[color,fill,transform]", lit ? STAR : "text-line-strong", hover === s && "scale-110")} />
            </label>
          );
        })}
      </div>
      <span className={cn("min-w-16 text-[13px] font-medium", value === null && hover === null && "text-faint")}>{w ? tr(w.ar, w.en) : tr("اختر النجوم", "Choose the stars")}</span>
    </fieldset>
  );
}
