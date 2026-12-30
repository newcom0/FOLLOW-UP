import { useFmt } from "@/shared/lib/i18n";
import type { DayCount } from "../day";

/** Seven days side by side, each a bar on one line, with its letter under it; the dashes are the average of the days. */
export function WeekBars({ days, lit, name }: { days: DayCount[]; lit: string; name: (count: number) => string }) {
  const { lang, day } = useFmt();
  const most = Math.max(1, ...days.map((d) => d.count));
  const average = days.reduce((n, d) => n + d.count, 0) / days.length;
  const letter = new Intl.DateTimeFormat(lang === "ar" ? "ar-IQ" : "en-GB", { weekday: "narrow" });
  return (
    <ul className="gl-week" style={{ "--average": average / most } as React.CSSProperties}>
      {days.map((d) => (
        <li key={d.date} data-lit={d.date === lit || undefined}>
          <span className="sr-only">
            {day(d.date)}: {name(d.count)}
          </span>
          <span aria-hidden="true" className="gl-week-bar" title={`${day(d.date)}: ${name(d.count)}`}>
            <i style={{ blockSize: `${(d.count / most) * 100}%` }} />
          </span>
          <span aria-hidden="true">{letter.format(new Date(`${d.date}T00:00:00`))}</span>
        </li>
      ))}
    </ul>
  );
}
