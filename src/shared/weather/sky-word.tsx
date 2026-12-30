"use client";
// What the sky over Baghdad is like now, in words, and whose numbers they are: shown where the theme is chosen, while it
// is worn (shared/shell/look-list.tsx). The weather service asks for its name beside what is made from its numbers.
import { useSyncExternalStore } from "react";
import { useFmt } from "@/shared/lib/i18n";
import { now, useBaghdadSky, type Weather } from "./weather";

/** The one word that says most about it. */
export function wordFor({ thunder, rain, fog, dust, clouds }: Weather): readonly [ar: string, en: string] {
  if (thunder) return ["عاصفة رعدية", "Thunderstorm"];
  if (rain > 0.5) return ["مطر غزير", "Heavy rain"];
  if (rain > 0) return ["مطر", "Rain"];
  if (fog > 0.5) return ["ضباب", "Fog"];
  if (dust > 0.35) return ["غبار", "Dust"];
  if (clouds > 0.8) return ["غائم", "Cloudy"];
  if (clouds > 0.35) return ["غائم جزئياً", "Partly cloudy"];
  return ["صحو", "Clear"];
}
const each = (cb: () => void) => {
  const id = setInterval(cb, 60_000);
  return () => clearInterval(id);
};
const minute = () => Math.floor(Date.now() / 60_000);

export function SkyWord() {
  const { tr } = useFmt();
  useBaghdadSky();
  const at = useSyncExternalStore(each, minute, () => 0);
  if (!at) return null;
  const { weather, real } = now(at * 60_000);
  return (
    <p className="sky-word">
      {real ? (
        <>
          <b>
            {tr("بغداد الآن", "Baghdad now")}: {tr(...wordFor(weather))}
            {tr("، ", ", ")}
            <bdi>{Math.round(weather.heat)}°</bdi>
          </b>
          <a href="https://www.met.no/en" target="_blank" rel="noreferrer" dir="ltr">
            Data from MET Norway
          </a>
        </>
      ) : (
        tr("الطقس الحقيقي غير متاح الآن، فالسماء كما تكون عادةً في هذا الفصل.", "The real weather can't be reached now, so the sky is as it usually is in this season.")
      )}
    </p>
  );
}
