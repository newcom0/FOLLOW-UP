// Arabic first, English second, written side by side like the web app: tr("المشاريع", "Projects"), so a screen can
// never miss a translation. The language is the person's choice (saved), Arabic when they never chose.
//
// Direction: the app draws right-to-left itself (the root view's `direction`, see shared/shell/root-view.tsx) instead
// of asking the phone (I18nManager), so switching language is instant, needs no restart, and works the same in Expo Go
// whatever language the phone itself is in.
import { useMemo } from "react";
import { saved } from "./store";

export type Lang = "ar" | "en";
export type Tr = (ar: string, en: string) => string;

const lang = saved<Lang>("p3.lang", "ar");
export const getLang = lang.get;
export const setLang = (l: Lang) => lang.set(l);
export const useLang = lang.use;

const MONTHS_AR = ["كانون الثاني", "شباط", "آذار", "نيسان", "أيار", "حزيران", "تموز", "آب", "أيلول", "تشرين الأول", "تشرين الثاني", "كانون الأول"];
const MONTHS_EN = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

export interface Fmt {
  lang: Lang;
  rtl: boolean;
  tr: Tr;
  /** Digits stay Latin (1 2 3), as on the web, until the client decides. */
  num: (n: number) => string;
  /** 0.64 -> "64%" */
  pct: (ratio: number) => string;
  /** "2026-11-20" -> "20 تشرين الثاني" / "20 Nov" */
  day: (iso: string) => string;
}

export function makeFmt(l: Lang): Fmt {
  const tr: Tr = (ar, en) => (l === "ar" ? ar : en);
  return {
    lang: l,
    rtl: l === "ar",
    tr,
    num: (n) => String(n),
    pct: (r) => `${Math.round(r * 100)}%`,
    day: (iso) => {
      const [, m, d] = iso.slice(0, 10).split("-").map(Number);
      return `${d} ${(l === "ar" ? MONTHS_AR : MONTHS_EN)[m - 1]}`;
    },
  };
}

/** Everything a screen needs to show text, numbers and dates in the chosen language. */
export function useFmt(): Fmt {
  const l = useLang();
  return useMemo(() => makeFmt(l), [l]);
}

/** The value in the chosen language: the English one when there is one and English is on. */
export const pickName = (l: Lang, ar: string, en?: string) => (l === "en" && en ? en : ar);
