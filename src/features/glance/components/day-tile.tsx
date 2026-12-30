import type { User } from "@/shared/api/types";
import { useFmt } from "@/shared/lib/i18n";
import { greetingFor, useNow } from "@/shared/ui";
import { Rolling } from "@/shared/ui/animate";
import { monthGone } from "../day";
import { Ring } from "./tile";

/** The day itself: its date as large as a wall calendar's, a hello, how much is done, and how far the month is. */
export function DayTile({ user, line, done, doneName }: { user: User; line: string; done?: number; doneName: string }) {
  const { tr, lang, num, pct } = useFmt();
  const now = useNow();
  const as = (o: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat(lang === "ar" ? "ar-IQ-u-nu-latn" : "en-GB", o).format(now);
  const hello = greetingFor(now.getHours());
  const first = (lang === "en" && user.name_en ? user.name_en : user.name).split(" ")[0];
  return (
    <section aria-labelledby="glance-day" className="gl-tile gl-day" style={{ "--wide": 5 } as React.CSSProperties}>
      <div className="gl-day-top">
        <div className="gl-day-words">
          <h1 id="glance-day" className="gl-date">
            <span className="sr-only">{tr("لوحة التحكم: ", "Dashboard: ")}</span>
            <span className="gl-month">{as({ month: lang === "ar" ? "long" : "short" })}</span> <span className="gl-day-number">{num(now.getDate())}</span>
          </h1>
          <p className="gl-hello">
            {tr(hello.ar, hello.en)}
            {tr("، ", ", ")}
            <bdi>{first}</bdi>.
          </p>
          <p className="gl-line">{line}</p>
        </div>
        {done !== undefined && (
          <Ring value={done} size={104} label={`${doneName}: ${pct(done)}`}>
            <span aria-hidden="true" className="gl-ring-words">
              <b dir="ltr">
                <Rolling>{pct(done)}</Rolling>
              </b>
              {doneName}
            </span>
          </Ring>
        )}
      </div>
      <div className="gl-day-foot">
        <span>{as({ month: "long", year: "numeric" })}</span>
        <span aria-hidden="true" className="gl-month-line">
          <i style={{ inlineSize: pct(monthGone(now)) }} />
        </span>
      </div>
    </section>
  );
}
