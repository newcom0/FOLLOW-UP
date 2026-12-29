import { Timer } from "lucide-react";
import type { User } from "@/shared/api/types";
import { useMinuteClock } from "@/shared/lib/clock";
import { arCountWords, type Lang } from "@/shared/lib/format";
import { useFmt } from "@/shared/lib/i18n";
import { cn } from "@/shared/lib/utils";
import { columnAge, movedAt } from "../rules";
import type { Task } from "../types";

const MINUTES = { one: "دقيقة واحدة", two: "دقيقتين", few: "دقائق", many: "دقيقة" };
const HOURS = { one: "ساعة واحدة", two: "ساعتين", few: "ساعات", many: "ساعة" };
const DAYS = { one: "يوم واحد", two: "يومين", few: "أيام", many: "يوماً" };

/**
 * How long, in words: "3 أيام و4 ساعات" / "3 d 4 h". Hours are dropped from a week on, and minutes from an hour on, so
 * the line stays short on a card. Under a minute: "أقل من دقيقة" / "under a minute".
 */
export function ageText({ days, hours, minutes }: { days: number; hours: number; minutes: number }, lang: Lang) {
  const ar = lang === "ar";
  if (days >= 7) return ar ? arCountWords(days, DAYS) : `${days} d`;
  if (days > 0) {
    if (ar) return hours ? `${arCountWords(days, DAYS)} و${arCountWords(hours, HOURS)}` : arCountWords(days, DAYS);
    return hours ? `${days} d ${hours} h` : `${days} d`;
  }
  if (hours > 0) return ar ? arCountWords(hours, HOURS) : `${hours} h`;
  if (minutes > 0) return ar ? arCountWords(minutes, MINUTES) : `${minutes} min`;
  return ar ? "أقل من دقيقة" : "under a minute";
}

/**
 * How long the task has been in the column it is in now, and who put it there (Yasser, 16 December 2026: "a time that
 * shows how much it stays in the column … also let it show who moved the task"). It counts on by itself every minute.
 * Hovering the time shows the exact moment it arrived.
 */
export function ColumnTime({ task, mover, className, short }: { task: Pick<Task, "moved_at" | "created_at">; mover?: User; className?: string; /** Only how long, in one small word: "9 days". The rest is said to who can't see it, and with the mouse on it. */ short?: boolean }) {
  const { tr, lang, dateTime } = useFmt();
  const now = useMinuteClock();
  const since = movedAt(task);
  if (!since || !now) return null;
  const long = columnAge(since, new Date(now));
  // The hours don't matter any more once it is days.
  const age = ageText(short && long.days ? { ...long, hours: 0 } : long, lang);
  const who = mover ? (lang === "en" && mover.name_en ? mover.name_en : mover.name) : undefined;
  if (short)
    return (
      <time dateTime={since} title={`${tr(`في هذا العمود منذ ${dateTime(since)}`, `In this column since ${dateTime(since)}`)}${who ? tr(`، نقلها ${who}`, `, moved by ${who}`) : ""}`} className={cn("num inline-flex shrink-0 items-center gap-1 text-[11px] text-faint", className)}>
        <Timer size={11} aria-hidden="true" className="shrink-0" />
        <span>
          <span className="sr-only">{tr("في هذا العمود منذ ", "In this column for ")}</span>
          {age}
          {who && <span className="sr-only">{tr(`، نقلها ${who}`, `, moved by ${who}`)}</span>}
        </span>
      </time>
    );

  return (
    <p className={cn("flex min-w-0 items-start gap-1 text-[11px] leading-snug text-muted", className)}>
      <Timer size={12} aria-hidden="true" className="mt-px shrink-0" />
      {/* Wraps instead of cutting: on a narrow card the mover's name goes to the next line, never behind "…". */}
      <span className="flex min-w-0 flex-wrap gap-x-1">
        <time dateTime={since} title={dateTime(since)} className="num">
          {tr(`في هذا العمود منذ ${age}`, `In this column for ${age}`)}
        </time>
        {who && <span className="text-faint">{tr(`· بواسطة ${who}`, `· by ${who}`)}</span>}
      </span>
    </p>
  );
}
