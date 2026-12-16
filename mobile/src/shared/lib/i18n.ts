// Arabic first, English second, written side by side like the website: tr("المشاريع", "Projects"). The language and
// the formats (numbers, dates, "3 days ago") are the website's own (src/shared/lib/i18n.ts and format.ts), saved the
// same way, so both speak alike.
//
// Direction: the app draws right-to-left itself (the root view's `direction`, see shared/shell/root-view.tsx) instead
// of asking the phone (I18nManager), so switching language is instant, needs no restart, and works the same in Expo Go
// whatever language the phone itself is in.
import { useMemo } from "react";
import { useFmt as useWebFmt, type Fmt as WebFmt, type Lang } from "@/shared/lib/i18n";

export { setLang, type Lang, type Tr } from "@/shared/lib/i18n";
export { currentLocale as getLang } from "@/shared/lib/boot";

export interface Fmt extends WebFmt {
  /** Arabic: the screen runs right to left. */
  rtl: boolean;
}

/** Everything a screen needs to show text, numbers and dates in the chosen language. */
export function useFmt(): Fmt {
  const fmt = useWebFmt();
  return useMemo(() => ({ ...fmt, rtl: fmt.lang === "ar" }), [fmt]);
}

/** The value in the chosen language: the English one when there is one and English is on. */
export const pickName = (l: Lang, ar: string, en?: string | null) => (l === "en" && en ? en : ar);
