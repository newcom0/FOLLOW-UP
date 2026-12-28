// The phone's engine writes "9:00" where the browser writes "09:00" when a page asks for an hour of two digits
// (`hour: "2-digit"`). A list of times would not stand in line, so the nought is put back.
const Real = Intl.DateTimeFormat;
const works = /\b0\d:/.test(new Real("ar-IQ-u-nu-latn", { hour: "2-digit", minute: "2-digit", timeZone: "UTC" }).format(new Date(9 * 3600e3)));
if (!works) {
  const full = (text: string) => text.replace(/(^|[^\d:])(\d)(?=:\d\d)/, "$10$2");
  const Clock = function (this: unknown, locale?: string | string[], options?: Intl.DateTimeFormatOptions) {
    const f = new Real(locale, options);
    if (options?.hour === "2-digit") {
      const say = f.format.bind(f);
      Object.defineProperty(f, "format", { value: (at?: Date | number) => full(say(at)), configurable: true });
    }
    return f;
  } as unknown as typeof Intl.DateTimeFormat;
  Object.defineProperty(Clock, "prototype", { value: Real.prototype });
  Clock.supportedLocalesOf = Real.supportedLocalesOf.bind(Real);
  Object.assign(Intl, { DateTimeFormat: Clock });
  const time = Date.prototype.toLocaleTimeString;
  Date.prototype.toLocaleTimeString = function (this: Date, locale?: Intl.LocalesArgument, options?: Intl.DateTimeFormatOptions) {
    const said = time.call(this, locale as string, options);
    return options?.hour === "2-digit" ? full(said) : said;
  } as typeof time;
}
