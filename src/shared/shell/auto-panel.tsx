import { SkipForward } from "lucide-react";
import { useEffect, useId, useState } from "react";
import { type AutoLook, type AutoMode, autoLooks, type AutoUnit, MOST, planned, saveAuto, taking, useAuto } from "@/shared/lib/auto-look";
import { arN, enN, G } from "@/shared/lib/count-words";
import { type Fmt, useFmt } from "@/shared/lib/i18n";
import { LOOKS, useLook } from "@/shared/lib/look";
import { Input, Select } from "@/shared/ui";
import { turnNow } from "./auto-look";
import { LookPicture } from "./look-picture";

const WAYS: { mode: AutoMode; ar: string; en: string; says: [ar: string, en: string] }[] = [
  { mode: "off", ar: "بيدي", en: "By hand", says: ["يبقى الثيم حتى أغيّره.", "A theme stays until I change it."] },
  { mode: "mine", ar: "من اختياري", en: "My choice", says: ["أختار الثيمات والمدة.", "I choose the themes and the time."] },
  { mode: "all", ar: "تلقائي بالكامل", en: "Fully automatic", says: ["كل ثلاث ساعات: فاتح نهاراً وداكن مساءً.", "Every three hours: light by day, dark in the evening."] },
];
const UNITS: { unit: AutoUnit; ar: string; en: string; ms: number }[] = [
  { unit: "minute", ar: "دقيقة", en: "minutes", ms: 60_000 },
  { unit: "hour", ar: "ساعة", en: "hours", ms: 3_600_000 },
  { unit: "day", ar: "يوم", en: "days", ms: 86_400_000 },
];

/** The part of the themes' list where they change by themselves (shared/lib/auto-look.ts). */
export function AutoPanel({ member }: { member: boolean }) {
  const { tr } = useFmt();
  const auto = useAuto(), look = useLook();
  const id = useId();
  const save = (change: Partial<AutoLook>) => saveAuto(planned({ ...auto, ...change }, look, member));
  const turns = taking(auto, member);
  const choose = (mode: AutoMode) => {
    // One for this hour at once: what a plan holds is for the next part of the day.
    if (mode === "all") turnNow(member, { ...auto, mode, next: null });
    // The first time, the one in use is the first of those that take turns.
    else save({ mode, ...(mode === "mine" && !turns.length ? { looks: [...auto.looks, look] } : {}) });
  };
  return (
    <section aria-labelledby={`${id}-title`} className="auto-look">
      <h3 id={`${id}-title`}>{tr("تغيير الثيم تلقائياً", "Change the theme automatically")}</h3>
      <div role="radiogroup" aria-labelledby={`${id}-title`} className="auto-ways">
        {WAYS.map((w) => (
          <label key={w.mode}>
            <input type="radio" name={`${id}-way`} checked={auto.mode === w.mode} onChange={() => choose(w.mode)} aria-describedby={`${id}-${w.mode}`} className="sr-only" />
            <b>{tr(w.ar, w.en)}</b>
            <span id={`${id}-${w.mode}`}>{tr(...w.says)}</span>
          </label>
        ))}
      </div>
      {auto.mode !== "off" && (
        <div className="auto-row">
          {auto.mode === "mine" && <Every key={`${auto.every}-${auto.unit}`} auto={auto} onChange={save} />}
          {auto.next ? <Next auto={auto} member={member} /> : <p>{tr("اختر ثيمين أو أكثر لتتبادل.", "Choose two themes or more to take turns.")}</p>}
        </div>
      )}
      {auto.mode === "mine" && (
        <div role="group" aria-label={tr("الثيمات التي تتبادل", "The themes that take turns")} className="auto-turns">
          {autoLooks(member).map((l) => {
            const at = turns.indexOf(l.key);
            return (
              <label key={l.key}>
                <input type="checkbox" checked={at >= 0} onChange={(e) => save({ looks: e.target.checked ? [...auto.looks, l.key] : auto.looks.filter((k) => k !== l.key) })} className="sr-only" />
                <span className="auto-picture">
                  <LookPicture look={l} />
                </span>
                {tr(l.ar, l.en)}
                {at >= 0 && (
                  <span className="auto-turn num" aria-hidden="true">
                    {at + 1}
                  </span>
                )}
              </label>
            );
          })}
        </div>
      )}
    </section>
  );
}

/** "Every 30 minutes". A number that can't be one waits in its box and changes nothing. */
function Every({ auto, onChange }: { auto: AutoLook; onChange: (change: Partial<AutoLook>) => void }) {
  const { tr } = useFmt();
  const id = useId();
  const [text, setText] = useState(String(auto.every));
  const n = Number(text), good = Number.isInteger(n) && n >= 1 && n <= MOST;
  const keep = () => (good ? n !== auto.every && onChange({ every: n }) : setText(String(auto.every)));
  return (
    <div className="auto-every">
      <label htmlFor={`${id}-n`}>{tr("يتغيّر كل", "Changes every")}</label>
      <Input id={`${id}-n`} type="number" inputMode="numeric" min={1} max={MOST} value={text} invalid={!good} onChange={(e) => setText(e.target.value)} onBlur={keep} onKeyDown={(e) => e.key === "Enter" && keep()} className="w-20 text-center" />
      <Select aria-label={tr("دقائق أو ساعات أو أيام", "Minutes, hours or days")} value={auto.unit} onChange={(e) => onChange({ unit: e.target.value as AutoUnit, ...(good ? { every: n } : {}) })} className="w-32">
        {UNITS.map((u) => (
          <option key={u.unit} value={u.unit}>
            {tr(u.ar, u.en)}
          </option>
        ))}
      </Select>
    </div>
  );
}

/** "in 12 minutes"; later than an hour, the clock says it. */
function when(at: number, now: number, { tr, lang, dateTime }: Fmt) {
  const secs = Math.ceil((at - now) / 1000), mins = Math.ceil(secs / 60);
  if (secs <= 0) return tr("حين تفرغ مما بيدك", "when you finish what you are doing");
  if (secs < 60) return tr(`بعد ${secs} ثانية`, `in ${secs} s`);
  if (mins < 60) return tr(`بعد ${arN(mins, G.minute)}`, `in ${enN(mins, G.minute)}`);
  const on = new Date(at);
  if (on.toDateString() !== new Date(now).toDateString()) return dateTime(on.toISOString());
  return tr("الساعة ", "at ") + new Intl.DateTimeFormat(lang === "ar" ? "ar-IQ-u-nu-latn" : "en-GB", { hour: "2-digit", minute: "2-digit" }).format(on);
}

/** What comes, in a ring that empties until then. */
function Next({ auto, member }: { auto: AutoLook; member: boolean }) {
  const fmt = useFmt(), { tr } = fmt;
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const tick = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(tick);
  }, []);
  const next = LOOKS.find((l) => l.key === auto.next)!;
  const all = auto.mode === "all" ? 3 * 3_600_000 : auto.every * UNITS.find((u) => u.unit === auto.unit)!.ms;
  const left = Math.min(1, Math.max(0, (auto.at - now) / all));
  return (
    <div className="auto-next">
      <span className="auto-ring" aria-hidden="true">
        <span className="auto-picture">
          <LookPicture look={next} />
        </span>
        <svg viewBox="0 0 56 56">
          <circle cx="28" cy="28" r="26" />
          <circle cx="28" cy="28" r="26" pathLength="1" style={{ strokeDashoffset: 1 - left }} />
        </svg>
      </span>
      <p>
        <span>{tr("التالي", "Next")}</span>
        <b>{tr(next.ar, next.en)}</b>
        <span className="num">{when(auto.at, now, fmt)}</span>
      </p>
      <button type="button" onClick={() => turnNow(member)}>
        <SkipForward size={16} aria-hidden="true" className="rtl:-scale-x-100" />
        {tr("غيّره الآن", "Change now")}
      </button>
    </div>
  );
}
